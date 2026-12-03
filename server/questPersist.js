// questPersist.js — Server-side quest progress
// (`sq-persistence-coins-quests-badges-pocket-v1`).
//
// Quest progress used to live only in memory (questState in
// server/socket.js) plus each client's localStorage, so a
// server restart wiped every in-progress count — only
// completions since the restart could be recovered (for
// badges). These helpers save per-player progress to Postgres,
// so a restart restores counts and completions, and a quest
// can never pay its reward twice (the completed flag is the
// guard, and the coin ledger key `quest:<questId>` is the
// second one).
//
// Table: quest_progress (player_id, quest_id, count,
// completed, completed_at, extra JSONB, updated_at,
// PK(player_id, quest_id)). `extra` holds the quest's
// non-count state: the chain step index and the distinct
// values (beers for Barfly, rooms for Wanderer), so a
// distinct-count quest resumes exactly where it left off.
//
// No side effects on import: the pool is passed in by the
// caller (server/socket.js). With no pool every helper is a
// no-op and quests behave exactly as before — in-memory only,
// never a crash.
//
// Migration / seeding: there is no bulk re-upload to trust —
// quest progress only ever grows through the server's own
// quest_progress events while the player is online. The one
// exception is the first join after this kit lands: a player
// mid-quest in 2D localStorage sends their saved record once
// (quest_sync), and seedQuestProgress writes ONLY the quests
// the server has no row for. A later sync never lowers a
// count, never un-completes a quest, and never overwrites a
// server row. After seeding, the server is the authority: it
// increments counts itself and the client takes the higher
// of local / server on every quest_state.
//
// DEC 19 RESET NOTE: the deliberate pre-showcase reset clears
// persisted ROOM state only — quest_progress is per-player
// state (like mail and coins) and is EXCLUDED from that reset
// by default.

// sq-persistence-coins-quests-badges-pocket-v1 — marker for the v1 landing check.
export const QUEST_PERSIST_MARKER = 'sq-persistence-coins-quests-badges-pocket-v1';

export const QUEST_PROGRESS_TABLE = 'quest_progress';

export const QUEST_PROGRESS_TABLE_SQL = `
    CREATE TABLE IF NOT EXISTS quest_progress (
      player_id TEXT NOT NULL,
      quest_id TEXT NOT NULL,
      count INT NOT NULL DEFAULT 0,
      completed BOOLEAN NOT NULL DEFAULT FALSE,
      completed_at BIGINT,
      extra JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (player_id, quest_id)
    )
  `;

/** Normalise one stored quest entry into the shape the socket
 *  layer keeps in memory. Never throws; a bad entry repairs
 *  to an untouched quest. */
export function normalizeQuestEntry(raw) {
  if (!raw || typeof raw !== 'object') {
    return { count: 0, completed: false, completedAt: null, extra: {} };
  }
  const count = Math.max(0, Math.floor(Number(raw.count) || 0));
  const completed = Boolean(raw.completed);
  const at = Number(raw.completed_at ?? raw.completedAt);
  const extra = raw.extra && typeof raw.extra === 'object' && !Array.isArray(raw.extra)
    ? raw.extra
    : {};
  return {
    count: completed ? count : count,
    completed,
    completedAt: Number.isFinite(at) && at > 0 ? at : null,
    extra,
  };
}

/** Merge rule for one quest (pure): the server row wins on
 *  completion (a completed quest never un-completes), and the
 *  count is the higher of the two. Distinct lists inside
 *  `extra` union by value. Used when a client's quest_sync
 *  claim meets a stored row the seed must not overwrite. */
export function mergeQuestEntries(stored, claimed) {
  const s = normalizeQuestEntry(stored);
  const c = normalizeQuestEntry(claimed);
  const extra = { ...(s.extra || {}) };
  for (const [key, value] of Object.entries(c.extra || {})) {
    if (Array.isArray(value)) {
      const base = Array.isArray(extra[key]) ? extra[key] : [];
      extra[key] = [...new Set([...base, ...value])];
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      extra[key] = Math.max(Number(extra[key]) || 0, value);
    } else if (extra[key] === undefined) {
      extra[key] = value;
    }
  }
  // The count for a distinct quest is the size of its distinct
  // list when one is present — keep the merged count consistent.
  let count = Math.max(s.count, c.count);
  for (const value of Object.values(extra)) {
    if (Array.isArray(value)) count = Math.max(count, value.length);
  }
  const completed = Boolean(s.completed || c.completed);
  const at = s.completedAt || c.completedAt || null;
  return { count, completed, completedAt: completed ? at : null, extra };
}

/**
 * Load ALL of one player's quest progress. Returns a map
 * { [questId]: entry }, empty without a pool, a player, or
 * rows — the caller starts with no progress in all of those
 * cases, exactly as today.
 */
export async function loadQuestProgress(pool, playerId) {
  if (!pool) return {};
  const safePlayer = String(playerId || '');
  if (!safePlayer) return {};
  let rows;
  try {
    ({ rows } = await pool.query(
      'SELECT quest_id, count, completed, completed_at, extra FROM quest_progress WHERE player_id = $1',
      [safePlayer]
    ));
  } catch (e) {
    console.error('loadQuestProgress failed:', e && e.message);
    return {};
  }
  const out = {};
  for (const row of rows || []) {
    if (!row || typeof row.quest_id !== 'string') continue;
    out[row.quest_id] = normalizeQuestEntry(row);
  }
  return out;
}

/**
 * Save one player's progress on one quest. Upsert. No-op
 * (returns false) without a pool or player. Throws on a DB
 * error — the caller catches and warns. Returns true when
 * the row was written.
 */
export async function saveQuestProgress(pool, playerId, questId, entry) {
  if (!pool) return false;
  const safePlayer = String(playerId || '');
  const qid = String(questId || '').trim();
  if (!safePlayer || !qid) return false;
  const e = normalizeQuestEntry(entry);
  await pool.query(
    `INSERT INTO quest_progress (player_id, quest_id, count, completed, completed_at, extra, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, NOW())
     ON CONFLICT (player_id, quest_id)
     DO UPDATE SET count = EXCLUDED.count, completed = EXCLUDED.completed,
       completed_at = EXCLUDED.completed_at, extra = EXCLUDED.extra, updated_at = NOW()`,
    [safePlayer, qid, e.count, e.completed, e.completedAt, JSON.stringify(e.extra || {})]
  );
  return true;
}

/**
 * Seed quests the server has never seen, from a client's
 * saved record — ONCE per quest. Rows that already exist
 * are left untouched (the merge rule above is NOT applied
 * on write: a seed must never move a stored count). Returns
 * the list of quest ids actually seeded. Entries for unknown
 * quest ids are the caller's to filter (only QUEST_DEFS ids
 * may seed — group/repeatable badges travel via badges_sync,
 * not here).
 */
export async function seedQuestProgress(pool, playerId, claimed) {
  if (!pool) return [];
  const safePlayer = String(playerId || '');
  if (!safePlayer || !claimed || typeof claimed !== 'object') return [];
  const seeded = [];
  for (const [questId, entry] of Object.entries(claimed)) {
    const qid = String(questId || '').trim();
    if (!qid) continue;
    const e = normalizeQuestEntry(entry);
    // A zero-count, uncompleted claim seeds nothing — there
    // is no progress to preserve, and an empty row would only
    // confuse the "has the server seen this quest" check.
    if (e.count <= 0 && !e.completed) continue;
    try {
      const { rows } = await pool.query(
        `INSERT INTO quest_progress (player_id, quest_id, count, completed, completed_at, extra, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, NOW())
         ON CONFLICT (player_id, quest_id) DO NOTHING
         RETURNING quest_id`,
        [safePlayer, qid, e.count, e.completed, e.completedAt, JSON.stringify(e.extra || {})]
      );
      if (rows && rows[0]) seeded.push(qid);
    } catch (err) {
      console.error('seedQuestProgress failed:', err && err.message);
    }
  }
  return seeded;
}
