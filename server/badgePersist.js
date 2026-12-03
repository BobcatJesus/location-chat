// badgePersist.js — Server-authoritative badges
// (`sq-persistence-coins-quests-badges-pocket-v1`).
//
// Badges used to live in memory (userBadges in
// server/socket.js) plus each client's localStorage, re-sent
// on every connect (badges_sync) with an add-only union — so
// a server restart wiped the server's copy, and a stale
// second device could resurrect a badge the player no longer
// had (the same resurrection edge the home-storage merge
// warns about). These helpers save the badge record to
// Postgres per player, so a restart restores it and it
// follows the account.
//
// Table: player_badges (player_id TEXT PK, data JSONB,
// updated_at). `data` is an envelope:
//   { badges: { [questId]: completedAt | null }, seeded: bool,
//     removed: [questId] }
// `seeded` is the migration flag: false until the player's
// pre-kit local record has been adopted once. Before seeding,
// a badges_sync claim is adopted (validated against the known
// quest list by the caller). AFTER seeding, the server is the
// authority: a badges_sync claim for a badge the server does
// not hold is IGNORED — a stale client can never resurrect a
// removed badge. `removed` is the sticky removal list: ids on
// it are never adopted from a claim again, even before
// seeding. The only way a badge appears after seeding is the
// server awarding it (quest completion, group-quest
// contribution, hungry-cat feed, present find) or the
// backfill from persisted quest progress.
//
// No side effects on import: the pool is passed in by the
// caller (server/socket.js). With no pool every helper is a
// no-op and badges behave exactly as before — in-memory +
// client re-sync, never a crash.
//
// DEC 19 RESET NOTE: the deliberate pre-showcase reset clears
// persisted ROOM state only — player_badges is per-player
// state (like mail and coins) and is EXCLUDED from that reset
// by default.

// sq-persistence-coins-quests-badges-pocket-v1 — marker for the v1 landing check.
export const BADGE_PERSIST_MARKER = 'sq-persistence-coins-quests-badges-pocket-v1';

export const PLAYER_BADGES_TABLE = 'player_badges';

export const PLAYER_BADGES_TABLE_SQL = `
    CREATE TABLE IF NOT EXISTS player_badges (
      player_id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

/** Normalise a stored badge envelope. Tolerates the legacy
 *  shape (data IS the badges map, no envelope) — that reads
 *  as already-seeded, since a row only exists after an adopt.
 *  Never throws; a bad row repairs to "no badges, unseeded". */
export function normalizeBadgeEnvelope(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { badges: {}, seeded: false, removed: [] };
  }
  const removed = Array.isArray(raw.removed)
    ? raw.removed.filter((id) => typeof id === 'string' && id)
    : [];
  if (raw.badges && typeof raw.badges === 'object' && !Array.isArray(raw.badges)) {
    const badges = {};
    for (const [id, at] of Object.entries(raw.badges)) {
      if (typeof id !== 'string' || !id) continue;
      if (removed.includes(id)) continue;
      const ts = Number(at);
      badges[id] = Number.isFinite(ts) && ts > 0 ? ts : null;
    }
    return { badges, seeded: Boolean(raw.seeded), removed };
  }
  // Legacy bare map.
  const badges = {};
  for (const [id, at] of Object.entries(raw)) {
    if (typeof id !== 'string' || !id) continue;
    if (removed.includes(id)) continue;
    const ts = Number(at);
    badges[id] = Number.isFinite(ts) && ts > 0 ? ts : null;
  }
  return { badges, seeded: true, removed };
}

/** Merge one timestamp into a badges map (earliest real time
 *  wins; a real time beats an unknown one). */
function mergeBadgeInto(badges, id, at) {
  if (typeof id !== 'string' || !id) return;
  const ts = Number(at);
  const next = Number.isFinite(ts) && ts > 0 ? ts : null;
  if (!(id in badges)) badges[id] = next;
  else if (badges[id] == null && next != null) badges[id] = next;
  else if (badges[id] != null && next != null && next < badges[id]) badges[id] = next;
}

/**
 * Pure authority rule for a badges_sync claim (unit-testable,
 * no DB): given the stored envelope, whether it was seeded,
 * and the client's claimed map, return the envelope that
 * stands afterwards.
 *   - Unseeded: adopt the claim (the first-join migration),
 *     mark seeded. The caller validates ids first.
 *   - Seeded: the claim changes NOTHING. Only `backfilled`
 *     (badges the server itself derived from persisted quest
 *     progress) may add entries — earliest timestamp wins.
 * A stale client resurrecting a removed badge is impossible
 * in the seeded branch: its claim is simply not read.
 */
export function applyBadgesSync(stored, claim, backfilled = {}) {
  const env = normalizeBadgeEnvelope(stored);
  const removed = new Set(env.removed || []);
  if (!env.seeded) {
    const badges = {};
    for (const [id, at] of Object.entries(claim || {})) {
      if (removed.has(id)) continue;
      mergeBadgeInto(badges, id, at);
    }
    for (const [id, at] of Object.entries(backfilled || {})) {
      if (removed.has(id)) continue;
      mergeBadgeInto(badges, id, at);
    }
    return { badges, seeded: true, removed: [...removed] };
  }
  const badges = { ...env.badges };
  for (const [id, at] of Object.entries(backfilled || {})) {
    if (removed.has(id)) continue;
    mergeBadgeInto(badges, id, at);
  }
  return { badges, seeded: true, removed: [...removed] };
}

/**
 * Load one player's badge envelope. Returns the normalised
 * envelope, or { badges: {}, seeded: false } when there is no
 * pool, no row, or the row cannot be read.
 */
export async function loadBadges(pool, playerId) {
  if (!pool) return { badges: {}, seeded: false, removed: [] };
  const safePlayer = String(playerId || '');
  if (!safePlayer) return { badges: {}, seeded: false, removed: [] };
  let rows;
  try {
    ({ rows } = await pool.query(
      'SELECT data FROM player_badges WHERE player_id = $1',
      [safePlayer]
    ));
  } catch (e) {
    console.error('loadBadges failed:', e && e.message);
    return { badges: {}, seeded: false, removed: [] };
  }
  const raw = rows && rows[0] ? rows[0].data : null;
  if (!raw || typeof raw !== 'object') return { badges: {}, seeded: false, removed: [] };
  return normalizeBadgeEnvelope(raw);
}

/**
 * Save one player's badge envelope. Upsert. No-op (returns
 * false) without a pool or player. Throws on a DB error —
 * the caller catches and warns. Returns true when written.
 */
export async function saveBadges(pool, playerId, envelope) {
  if (!pool) return false;
  const safePlayer = String(playerId || '');
  if (!safePlayer) return false;
  const env = normalizeBadgeEnvelope(envelope);
  await pool.query(
    `INSERT INTO player_badges (player_id, data, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (player_id)
     DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
    [safePlayer, JSON.stringify(env)]
  );
  return true;
}
