// inventoryPersist.js — Server-side pocket / bag contents
// (`sq-persistence-coins-quests-badges-pocket-v1`).
//
// Only the hasBag FLAG was persisted before (player_bags,
// `sq-bag-persist-v1`); the pocket ITEMS lived in
// localStorage only, so a restart, a cleared browser, or a
// second device lost them — and an Unreal player would start
// with an empty pocket. These helpers save the whole pocket
// to Postgres per player, so contents survive a restart and
// follow the account across devices and clients.
//
// Table: player_inventory (player_id TEXT PK, data JSONB,
// updated_at). `data` is:
//   { items: [stored items], hasBag: bool, rev: int }
// `rev` is a per-player revision, bumped by the client on
// every local pocket mutation and echoed back by the server
// on every accepted sync. It is the stale-device guard:
// the server accepts an inventory_sync only when the
// client's rev is >= the stored rev (last-writer-wins on a
// tie, by arrival); a stale device whose rev is behind gets
// the stored state back instead of overwriting it. The
// client applies a server state only when its rev is >= the
// client's own rev, so an in-flight ack can never clobber a
// newer local mutation.
//
// Items are sanitised on the way in (sanitizeInventoryItems):
// known types only, a string id each, at most 20 items, and
// only whitelisted fields survive — a bad client cannot store
// arbitrary blobs in another player's row, and a corrupt row
// repairs to an empty pocket instead of crashing the join.
// The hasBag flag is OR-merged with player_bags (once a bag,
// always a bag) by the caller, exactly like get_bag.
//
// No side effects on import: the pool is passed in by the
// caller (server/socket.js). With no pool every helper is a
// no-op and the pocket behaves exactly as before —
// localStorage only, never a crash.
//
// DEC 19 RESET NOTE: the deliberate pre-showcase reset clears
// persisted ROOM state only — player_inventory is per-player
// state (like mail and coins) and is EXCLUDED from that reset
// by default.

// sq-persistence-coins-quests-badges-pocket-v1 — marker for the v1 landing check.
export const INVENTORY_PERSIST_MARKER = 'sq-persistence-coins-quests-badges-pocket-v1';

export const PLAYER_INVENTORY_TABLE = 'player_inventory';

export const PLAYER_INVENTORY_TABLE_SQL = `
    CREATE TABLE IF NOT EXISTS player_inventory (
      player_id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

export const MAX_INVENTORY_ITEMS = 20;

/** Item types the server will store. Mirrors ITEM_TYPES in
 *  src/village/items.js — a type not on this list is dropped,
 *  never stored. (Kept as a literal list here on purpose: the
 *  server must not import the client inventory module, whose
 *  CoinWallet import touches localStorage at call time.) */
export const KNOWN_ITEM_TYPES = new Set([
  'trash',
  'flyer',
  'note',
  'diary',
  'food',
  'cigarettes',
  'puzzle-piece',
  'decoration',
  'santa-hat',
  'mailbox-key',
  'wrapping-paper',
  'note-paper',
  'krampus-doll',
]);

const ITEM_FIELD_WHITELIST = [
  'id', 'type', 'label', 'blurb', 'text', 'title', 'pieceId',
  'decorKind', 'breadKind', 'trashFood', 'usesLeft',
  'sheetsLeft', 'krampusStatus', 'createdAt',
];

/** Sanitise one stored item. Returns the cleaned item, or
 *  null when the item is not storable (unknown type, no id).
 *  Numbers are clamped to sane ranges; strings are capped so
 *  a hostile payload cannot bloat the row. */
export function sanitizeInventoryItem(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (!KNOWN_ITEM_TYPES.has(raw.type)) return null;
  const id = String(raw.id || '').trim().slice(0, 120);
  if (!id) return null;
  const out = { id, type: raw.type };
  for (const field of ITEM_FIELD_WHITELIST) {
    if (field === 'id' || field === 'type') continue;
    const value = raw[field];
    if (value === undefined || value === null) continue;
    if (typeof value === 'string') out[field] = value.slice(0, 500);
    else if (typeof value === 'number' && Number.isFinite(value)) {
      out[field] = field === 'pieceId' || field === 'usesLeft' || field === 'sheetsLeft'
        ? Math.max(0, Math.floor(value))
        : value;
    } else if (typeof value === 'boolean') out[field] = value;
  }
  return out;
}

/** Sanitise a whole pocket list: drop bad items, cap the
 *  count, de-duplicate by id (first copy wins). */
export function sanitizeInventoryItems(items) {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of items) {
    const clean = sanitizeInventoryItem(raw);
    if (!clean || seen.has(clean.id)) continue;
    seen.add(clean.id);
    out.push(clean);
    if (out.length >= MAX_INVENTORY_ITEMS) break;
  }
  return out;
}

/** Normalise a stored inventory envelope. Never throws; a
 *  bad envelope repairs to an empty pocket with rev 0. */
export function normalizeInventoryState(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { items: [], hasBag: false, rev: 0 };
  }
  const rev = Math.max(0, Math.floor(Number(raw.rev) || 0));
  return {
    items: sanitizeInventoryItems(raw.items),
    hasBag: Boolean(raw.hasBag),
    rev,
  };
}

/**
 * Pure sync rule (unit-testable, no DB): given the stored
 * envelope (or null when the player has no row) and the
 * client's claimed envelope, return { state, accepted }.
 *   - No stored row: seed from the claim (rev at least 1 —
 *     a rev-0 claim seeds as rev 1, so the row exists).
 *   - Claim rev >= stored rev: accept — the claim becomes
 *     the stored state (last-writer-wins; the hasBag flag is
 *     OR-merged, once a bag, always a bag).
 *   - Claim rev < stored rev: reject — the stored state
 *     stands and is returned, so a stale device overwrites
 *     nothing and learns the current pocket instead.
 */
export function applyInventorySync(stored, claim) {
  const c = normalizeInventoryState(claim);
  if (!stored) {
    return {
      state: { items: c.items, hasBag: c.hasBag, rev: Math.max(1, c.rev) },
      accepted: true,
    };
  }
  const s = normalizeInventoryState(stored);
  if (c.rev < s.rev) return { state: s, accepted: false };
  return {
    state: { items: c.items, hasBag: Boolean(s.hasBag || c.hasBag), rev: Math.max(c.rev, s.rev) },
    accepted: true,
  };
}

/**
 * Load one player's inventory envelope. Returns the
 * normalised state, or null when there is no pool, no row,
 * or the row cannot be read — the caller seeds from the
 * client's claim in all of those cases.
 */
export async function loadInventory(pool, playerId) {
  if (!pool) return null;
  const safePlayer = String(playerId || '');
  if (!safePlayer) return null;
  let rows;
  try {
    ({ rows } = await pool.query(
      'SELECT data FROM player_inventory WHERE player_id = $1',
      [safePlayer]
    ));
  } catch (e) {
    console.error('loadInventory failed:', e && e.message);
    return null;
  }
  const raw = rows && rows[0] ? rows[0].data : null;
  if (!raw || typeof raw !== 'object') return null;
  return normalizeInventoryState(raw);
}

/**
 * Save one player's inventory envelope. Upsert. No-op
 * (returns false) without a pool or player. Throws on a DB
 * error — the caller catches and warns. Returns true when
 * the row was written.
 */
export async function saveInventory(pool, playerId, state) {
  if (!pool) return false;
  const safePlayer = String(playerId || '');
  if (!safePlayer) return false;
  const s = normalizeInventoryState(state);
  await pool.query(
    `INSERT INTO player_inventory (player_id, data, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (player_id)
     DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
    [safePlayer, JSON.stringify(s)]
  );
  return true;
}
