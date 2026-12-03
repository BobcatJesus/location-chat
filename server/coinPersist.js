// coinPersist.js — Server-authoritative coins
// (`sq-persistence-coins-quests-badges-pocket-v1`).
//
// Coins used to live only in the browser's localStorage
// (src/village/CoinWallet.js: "Stored in localStorage for now;
// server sync comes later"), so a server restart, a second
// device, or the Unreal client each saw a different balance —
// and every price in the game was enforced client-side only.
// These helpers save the balance to Postgres per player (keyed
// by their account id / email), so a restart restores it and it
// follows the account across devices, browsers, and clients.
//
// Tables:
//   player_coins (player_id TEXT PK, coins INT, last_checkin
//     DATE, visited_places JSONB, updated_at) — the balance,
//     the last daily-bonus date, and the places already paid
//     a first-visit bonus for.
//   player_coin_ledger (player_id, idem_key, amount, reason,
//     created_at, PK(player_id, idem_key)) — one row per
//     logical coin movement. A re-sent event replays the SAME
//     idempotency key, and the key is already in the ledger, so
//     it can never pay (or charge) twice. The ledger is the
//     exactly-once guarantee; the balance is a cache of it.
//
// No side effects on import: the pool is passed in by the
// caller (server/socket.js). With no pool (local dev without
// Postgres) every helper is a no-op and coins behave exactly
// as before — localStorage only, never a crash. The socket
// layer keeps an in-memory mirror and still enforces
// idempotency in-process (its own key set) when there is no
// pool.
//
// Migration / seeding: a player who already has coins in 2D
// localStorage does NOT start at zero. On first contact the
// client sends its local balance with get_coins; seedCoins
// writes it ONLY when the player has no row yet (INSERT ...
// ON CONFLICT DO NOTHING). A later get_coins claim never
// overwrites the server balance. The daily +10 is applied
// server-side on load (last_checkin), so it pays once per
// day per player, not once per client.
//
// DEC 19 RESET NOTE: the deliberate pre-showcase reset clears
// persisted ROOM state only — player_coins and
// player_coin_ledger are per-player state (like mail and the
// bag flag) and are EXCLUDED from that reset by default.

// sq-persistence-coins-quests-badges-pocket-v1 — marker for the v1 landing check.
export const COINS_PERSIST_MARKER = 'sq-persistence-coins-quests-badges-pocket-v1';

export const PLAYER_COINS_TABLE = 'player_coins';
export const PLAYER_COIN_LEDGER_TABLE = 'player_coin_ledger';

export const PLAYER_COINS_TABLE_SQL = `
    CREATE TABLE IF NOT EXISTS player_coins (
      player_id TEXT PRIMARY KEY,
      coins INT NOT NULL DEFAULT 0,
      last_checkin DATE,
      visited_places JSONB NOT NULL DEFAULT '[]'::jsonb,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

export const PLAYER_COIN_LEDGER_TABLE_SQL = `
    CREATE TABLE IF NOT EXISTS player_coin_ledger (
      player_id TEXT NOT NULL,
      idem_key TEXT NOT NULL,
      amount INT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (player_id, idem_key)
    )
  `;

export const DAILY_BONUS_COINS = 10;
export const NEW_PLACE_BONUS_COINS = 5;
export const MAX_COINS = 100000;
export const MAX_COIN_DELTA = 10000;

/** Clamp a balance / seed claim into the sane range. A negative
 *  claim or an absurd one (a tampered client) never lands. */
export function clampCoins(n) {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(MAX_COINS, v));
}

/** Today's date the way the client computes it (UTC ISO date —
 *  CoinWallet.todayString). The daily bonus keys off this, so
 *  the server and the client agree on what "today" means. */
export function todayStringUTC(now = new Date()) {
  try {
    return new Date(now).toISOString().slice(0, 10);
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/** Normalise a loaded coins row (or a null row) into the shape
 *  the socket layer keeps in memory. Never throws; a bad row
 *  repairs to an empty wallet. */
export function normalizeCoinState(raw) {
  if (!raw || typeof raw !== 'object') {
    return { coins: 0, lastCheckin: null, visitedPlaces: [] };
  }
  const visited = Array.isArray(raw.visited_places)
    ? raw.visited_places.filter((p) => typeof p === 'string')
    : Array.isArray(raw.visitedPlaces)
      ? raw.visitedPlaces.filter((p) => typeof p === 'string')
      : [];
  const last = raw.last_checkin || raw.lastCheckin || null;
  return {
    coins: clampCoins(raw.coins),
    lastCheckin: typeof last === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(last) ? last : null,
    visitedPlaces: [...new Set(visited)].slice(0, 1000),
  };
}

/** Pure daily-bonus step: given the loaded state and today,
 *  return the state with the +10 applied, or null when today
 *  already paid. The caller persists the result and records
 *  the ledger row under `daily:<today>` — the ledger, not this
 *  function, is what makes a re-sent day pay once. */
export function applyDailyBonusPure(state, today) {
  const s = normalizeCoinState(state);
  const day = typeof today === 'string' ? today : todayStringUTC();
  if (s.lastCheckin === day) return null;
  return {
    coins: clampCoins(s.coins + DAILY_BONUS_COINS),
    lastCheckin: day,
    visitedPlaces: s.visitedPlaces,
    bonus: DAILY_BONUS_COINS,
  };
}

/** Pure new-place step: return the state with the +5 applied,
 *  or null when this place already paid. The caller records
 *  the ledger row under `place:<placeId>`. */
export function applyPlaceVisitPure(state, placeId) {
  const s = normalizeCoinState(state);
  const place = String(placeId || '').trim();
  if (!place) return null;
  if (s.visitedPlaces.includes(place)) return null;
  return {
    coins: clampCoins(s.coins + NEW_PLACE_BONUS_COINS),
    lastCheckin: s.lastCheckin,
    visitedPlaces: [...s.visitedPlaces, place],
    bonus: NEW_PLACE_BONUS_COINS,
  };
}

/**
 * Load one player's coins row. Returns the normalised state,
 * or null when there is no pool, no row, or the row cannot be
 * read — the caller starts with an empty wallet (and seeds
 * from the client's claim) in all of those cases.
 */
export async function loadCoins(pool, playerId) {
  if (!pool) return null;
  const safePlayer = String(playerId || '');
  if (!safePlayer) return null;
  let rows;
  try {
    ({ rows } = await pool.query(
      'SELECT coins, last_checkin, visited_places FROM player_coins WHERE player_id = $1',
      [safePlayer]
    ));
  } catch (e) {
    console.error('loadCoins failed:', e && e.message);
    return null;
  }
  const row = rows && rows[0] ? rows[0] : null;
  if (!row) return null;
  return normalizeCoinState(row);
}

/**
 * Save one player's coins row. Upsert. No-op (returns false)
 * without a pool or player. Throws on a DB error — the caller
 * catches and warns. Returns true when the row was written.
 */
export async function saveCoins(pool, playerId, state) {
  if (!pool) return false;
  const safePlayer = String(playerId || '');
  if (!safePlayer) return false;
  const s = normalizeCoinState(state);
  await pool.query(
    `INSERT INTO player_coins (player_id, coins, last_checkin, visited_places, updated_at)
     VALUES ($1, $2, $3, $4::jsonb, NOW())
     ON CONFLICT (player_id)
     DO UPDATE SET coins = EXCLUDED.coins, last_checkin = EXCLUDED.last_checkin,
       visited_places = EXCLUDED.visited_places, updated_at = NOW()`,
    [safePlayer, s.coins, s.lastCheckin, JSON.stringify(s.visitedPlaces)]
  );
  return true;
}

/**
 * Seed a player's balance from their 2D localStorage claim —
 * ONCE. INSERT ... ON CONFLICT DO NOTHING: when the player
 * already has a row (seeded before, or earned since), the
 * claim is ignored and the existing balance stands. A
 * later claim never overwrites the server balance, and a
 * zero/negative claim never creates a row. Returns the state
 * that now stands (the seeded claim, or the existing row), or
 * null when nothing was seeded and no row exists.
 */
export async function seedCoins(pool, playerId, claimedCoins, lastCheckin = null) {
  if (!pool) return null;
  const safePlayer = String(playerId || '');
  if (!safePlayer) return null;
  const claimed = clampCoins(claimedCoins);
  if (claimed <= 0) return loadCoins(pool, safePlayer);
  const day = typeof lastCheckin === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(lastCheckin)
    ? lastCheckin
    : null;
  try {
    await pool.query(
      `INSERT INTO player_coins (player_id, coins, last_checkin, visited_places, updated_at)
       VALUES ($1, $2, $3, '[]'::jsonb, NOW())
       ON CONFLICT (player_id) DO NOTHING`,
      [safePlayer, claimed, day]
    );
  } catch (e) {
    console.error('seedCoins failed:', e && e.message);
    return null;
  }
  return loadCoins(pool, safePlayer);
}

/**
 * Record one ledger entry. Returns true when the entry is NEW
 * (the caller should apply the amount), false when the key
 * was already recorded (a re-sent event — the caller must NOT
 * apply the amount again) or there is no pool. Throws on a DB
 * error other than a key conflict — the caller catches.
 */
export async function recordLedgerEntry(pool, playerId, idemKey, amount, reason = '') {
  if (!pool) return true;
  const safePlayer = String(playerId || '');
  const key = String(idemKey || '').trim();
  if (!safePlayer || !key) return false;
  const delta = Math.trunc(Number(amount) || 0);
  if (delta === 0 || Math.abs(delta) > MAX_COIN_DELTA) return false;
  const { rows } = await pool.query(
    `INSERT INTO player_coin_ledger (player_id, idem_key, amount, reason)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (player_id, idem_key) DO NOTHING
     RETURNING idem_key`,
    [safePlayer, key, delta, String(reason || '').slice(0, 120)]
  );
  return Boolean(rows && rows[0]);
}

/**
 * Load the idempotency keys already recorded for a player
 * (so a restart cannot re-pay an event the pre-restart
 * server already paid). Returns a Set, empty without a pool
 * or on error.
 */
export async function loadLedgerKeys(pool, playerId) {
  if (!pool) return new Set();
  const safePlayer = String(playerId || '');
  if (!safePlayer) return new Set();
  try {
    const { rows } = await pool.query(
      'SELECT idem_key FROM player_coin_ledger WHERE player_id = $1',
      [safePlayer]
    );
    return new Set((rows || []).map((r) => r.idem_key).filter(Boolean));
  } catch (e) {
    console.error('loadLedgerKeys failed:', e && e.message);
    return new Set();
  }
}
