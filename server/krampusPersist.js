// krampusPersist.js — Krampus Doll persistence (Krampus Doll v1,
// `sq-krampus-doll-v1`).
//
// One row per player holding their Krampus doll status
// ('carried' | 'owned'), so a server restart never un-buys the
// doll and a player can never re-find or re-buy it on another
// device. Mirrors strikePersist.js / hatPersist.js: the pool is
// passed in by the caller (server/socket.js). With no pool (local
// dev without Postgres) every helper is a no-op and the doll
// behaves in-memory only for the session — the socket.js
// krampusPlayers cache still enforces ownership while the server
// is up, exactly like notes without a pool. No side effects on
// import.
//
// DEC 19 RESET NOTE: the deliberate pre-showcase reset (a later
// piece) clears persisted ROOM state only. Krampus ownership is
// per-player purchase state, not room state — like mail and
// strikes, it is EXCLUDED from that reset by default. A player
// who bought the doll keeps it.

import { parseKrampusStatus } from '../src/village/krampusState.js';

// sq-krampus-doll-v1 — marker for the v1 landing check.
export const KRAMPUS_PERSIST_MARKER = 'sq-krampus-doll-v1';

export const KRAMPUS_DOLL_TABLE = 'krampus_doll_state';

export const KRAMPUS_DOLL_TABLE_SQL = `
    CREATE TABLE IF NOT EXISTS krampus_doll_state (
      player_id TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

/**
 * Save one player's doll status. No-op (returns false) without a
 * pool or a player. Throws on a DB error, same as saveHatState —
 * the caller catches and warns. Returns true when the row was
 * written.
 */
export async function saveKrampusStatus(pool, playerId, status) {
  if (!pool) return false;
  const safePlayer = String(playerId || '');
  if (!safePlayer) return false;
  const safeStatus = parseKrampusStatus(status);
  if (safeStatus === 'hidden') return clearKrampusStatus(pool, safePlayer);
  await pool.query(
    `INSERT INTO krampus_doll_state (player_id, status, updated_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (player_id)
     DO UPDATE SET status = EXCLUDED.status, updated_at = NOW()`,
    [safePlayer, safeStatus]
  );
  return true;
}

/**
 * Load one player's doll status. Returns 'carried' | 'owned', or
 * null when there is no pool, no player, or no row (no row means
 * 'hidden' — the doll is in the toy section for them to find).
 * A stored row with a bad status reads as null, same as no row.
 */
export async function loadKrampusStatus(pool, playerId) {
  if (!pool) return null;
  const safePlayer = String(playerId || '');
  if (!safePlayer) return null;
  let rows;
  try {
    ({ rows } = await pool.query(
      'SELECT status FROM krampus_doll_state WHERE player_id = $1',
      [safePlayer]
    ));
  } catch (e) {
    console.error('loadKrampusStatus failed:', e && e.message);
    return null;
  }
  const raw = rows && rows[0] ? rows[0].status : null;
  if (!raw || typeof raw !== 'string') return null;
  const status = parseKrampusStatus(raw);
  return status === 'hidden' ? null : status;
}

/**
 * Forget one player's doll status (the drop: a carried doll goes
 * back to the toy section, which is the default 'hidden' — no
 * row). Returns how many rows were removed. Returns 0 without a
 * pool or a player.
 */
export async function clearKrampusStatus(pool, playerId) {
  if (!pool) return 0;
  const safePlayer = String(playerId || '');
  if (!safePlayer) return 0;
  const res = await pool.query(
    'DELETE FROM krampus_doll_state WHERE player_id = $1',
    [safePlayer]
  );
  return Number(res?.rowCount) || 0;
}
