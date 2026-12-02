// krampusState.js — Krampus Doll (Krampus Doll v1, `sq-krampus-doll-v1`; v1.1 spot fix, `sq-krampus-doll-v1.1`; v1.2 register fix, `sq-krampus-doll-v1.2`; Barnes & Noble Barrier Extension v1, `sq-barnes-noble-barrier-v1`).
//
// Pure logic, no Phaser and no Node APIs, so BOTH sides import it:
//   - server/socket.js (canonical ownership rule: one doll per
//     player, carried -> owned, never re-findable once owned)
//   - src/village/KrampusDollSystem.js (click counting + instant
//     feedback + the coin spend + pocket reconcile)
//
// The loop: ONE Krampus doll hides in the toy section of Barnes &
// Noble (the Children's shelves, floor 1) — find it by clicking
// at the hiding spot 3 times (hidden-search, hat/puzzle/present
// pattern — scene-level pointerdown + distance checks, never
// per-object pointerdown), it is revealed (a 😈 at the spot,
// briefly) + a toast. Finding it pays NOTHING. The doll goes into
// your pocket as CARRIED — you own it only after you buy it at
// the Check Out counter for 50 coins. The register refuses when
// you have fewer than 50 coins (you keep carrying the doll and
// can come back). After purchase the doll is OWNED — a collectible
// in your pocket. There is one doll per player: once bought, it is
// gone for you. No re-find, no re-buy. Dropping the CARRIED doll
// sends it back to the toy section (findable again); the OWNED
// doll cannot be dropped.
//
// The server is canonical for ownership (server/socket.js
// `krampus_find` / `krampus_buy` / `krampus_drop` / `get_krampus`,
// persisted to Postgres `krampus_doll_state` — a restart never
// un-buys the doll and a player can never re-find or re-buy it on
// another device). Coins are paid client-side on the buy click
// (the bar drink pattern): the client checks the balance, spends
// 50, then asks the server — a refusal refunds the 50. A reload
// between the spend and the server's answer is reconciled by the
// pending marker below (krampusPending): on the next state load,
// a marker with a server 'owned' means the purchase landed (keep
// the spend), a marker with a server 'carried' or 'hidden' means
// it did not (refund the 50).
//
// NO celebration hook: the find is a plain hidden find, not a
// badge or a quest — the celebration kit never fires for it.

export const KRAMPUS_ID = 'krampus-doll';
export const KRAMPUS_MARKER = 'sq-krampus-doll-v1';
// The price, not a reward: the player PAYS 50 coins at the
// register to own the doll. Finding it pays nothing.
export const KRAMPUS_PRICE_COINS = 50;
// Barnes & Noble at River Oaks (2030 W. Gray St) — the bookstore
// room, same id as the pin entry and the landing button.
export const KRAMPUS_ROOM_ID = 'osm-2180297848';
export const KRAMPUS_SEARCH_CLICKS = 3; // clicks at the hiding spot to find it (hat/puzzle/present pattern)
export const KRAMPUS_SEARCH_RANGE = 140; // px the player must stand from the hiding spot
export const KRAMPUS_HIDE_RADIUS = 50; // click zone around the hiding spot
export const KRAMPUS_PENDING_TIMEOUT_MS = 5000; // a find/buy waits 5s for the server (decor pattern)
export const KRAMPUS_REVEAL_MS = 6000; // how long the found 😈 stays visible at the spot
export const KRAMPUS_BUY_RANGE = 110; // px the player must stand from the register (the bread-shop counter pattern)
export const KRAMPUS_REGISTER_CLICK_PAD = 30; // px the register click zone extends past the counter rect

// Toy section: the Children's area on floor 1 of the bookstore
// layout (layouts/bookstore.js) — three Children's shelves at
// (270,560), (340,560), (410,560), each 55x140, plus the Story
// Corner table at (260,790).
//
// Barrier Extension (`sq-barnes-noble-barrier-v1`) — the hiding
// spot is BACK where v1 designed it: (437,545), 15px north of
// the third (easternmost) Children's shelf, right among the
// shelves. v1's spot was unreachable only because the room
// boundary (the real building footprint, OSM way 207778027)
// cut off the whole shelf area; v1.1 moved the spot to the open
// floor at (530,405) and v1.2 added a register interaction point
// at (420,380) as workarounds. The barrier extension (see
// bnBarrier.js) bulges the boundary southwest to include the
// shelves and the Check Out counter, so both workarounds are
// gone: the spot is (437,545) again and the register is the real
// counter. The spot is a visible landmark now — the player
// stands at the shelf row (the closest walkable tile is
// (435,540), 5px away) and clicks the shelf. Still very hard to
// find: invisible, 3 precise clicks inside a 50px zone — but
// findable, because the shelves are right there to look at.
// The toy-section bounds are the v1 bounds again: they cover
// all three Children's shelves; the Story Corner centre
// (370,830) and the Check Out centre (150,647) stay outside it.
// The spot is 210.8px from the Check Out counter — the find and
// the buy stay separate trips, as v1 required.
export const KRAMPUS_TOY_SECTION = { xMin: 240, yMin: 530, xMax: 500, yMax: 720 };
export const KRAMPUS_HIDE_SPOT = { x: 437, y: 545 };
// Register: the 'Check Out' counter on floor 1 of the bookstore
// layout (60,620), 180x55, solid, interact: true. Its centre is
// (150,647); the player stands east or south of it (the counter
// is solid) within 110px to buy. The system finds the counter
// from the layout zones at runtime (findRegisterZone) and falls
// back to this rect when the zones are not available.
//
// Barrier Extension (`sq-barnes-noble-barrier-v1`) — the counter
// is INSIDE the room now (the extended boundary covers the whole
// counter column), so the buy is at the counter itself: stand at
// a walkable tile within 110px (e.g. (300,730), south of the
// shelves, 81px from the counter) and press E, or click the
// counter. The v1.2 register interaction point (420,380) is
// REMOVED — it was only ever a workaround for the counter being
// outside the room, and it is no longer needed.
export const KRAMPUS_REGISTER_RECT = { x: 60, y: 620, w: 180, h: 55 };
export const KRAMPUS_REGISTER_LABEL = 'Check Out';

// Per-player doll status. 'hidden' is the default (no row / no
// entry): the doll is in the toy section for that player to find.
export const KRAMPUS_STATUSES = ['hidden', 'carried', 'owned'];

/** Is `value` a Krampus doll status? */
export function isKrampusStatus(value) {
  return value === 'hidden' || value === 'carried' || value === 'owned';
}

/** Validate a status string from the wire / a row — 'hidden' when invalid. */
export function parseKrampusStatus(value) {
  return isKrampusStatus(value) ? value : 'hidden';
}

/**
 * Is this the Barnes & Noble room? The doll hides ONLY here —
 * other bookshops share the bookstore layout (forceBookstoreLayout
 * via shop=books) but are NOT Barnes & Noble, so the doll is never
 * findable there. The room id is the pin/landing id; the name
 * check covers the River Oaks preview and any future entry path
 * that hands the room a different id.
 */
export function isBarnesAndNobleRoom(roomId, roomName) {
  if (String(roomId || '') === KRAMPUS_ROOM_ID) return true;
  const name = String(roomName || '').toLowerCase();
  return name.includes('barnes') || name.includes('noble');
}

/**
 * Find the register (the 'Check Out' counter) in a layout's
 * interact zones — the same scan the bread shop uses for its
 * Register counter. Returns the zone rect {x, y, w, h}, or the
 * canonical register rect when the zones are missing or the
 * counter is not in them (so the buy still works if the layout
 * moves it). Returns null only when zones are present and the
 * counter is genuinely absent (a room that is not this bookstore).
 */
export function findRegisterZone(zones) {
  if (!Array.isArray(zones) || zones.length === 0) return { ...KRAMPUS_REGISTER_RECT };
  for (const z of zones) {
    if (!z || z.type !== 'counter') continue;
    if (!/check out/i.test(String(z.label || ''))) continue;
    return { x: Number(z.x) || 0, y: Number(z.y) || 0, w: Number(z.w) || 0, h: Number(z.h) || 0 };
  }
  return null;
}

/** Distance from a point to the nearest point of a rect (0 inside it). */
export function distanceToRect(px, py, rect) {
  if (!rect) return Infinity;
  const cx = Math.max(rect.x, Math.min(px, rect.x + (rect.w || 0)));
  const cy = Math.max(rect.y, Math.min(py, rect.y + (rect.h || 0)));
  return Math.hypot(px - cx, py - cy);
}

/** Is the player close enough to the register to buy? */
export function isNearRegister(px, py, rect, range = KRAMPUS_BUY_RANGE) {
  return distanceToRect(px, py, rect) <= range;
}

/** Is this click on (or just next to) the register? */
export function isClickOnRegister(wx, wy, rect, pad = KRAMPUS_REGISTER_CLICK_PAD) {
  if (!rect) return false;
  return wx >= rect.x - pad && wx <= rect.x + (rect.w || 0) + pad
    && wy >= rect.y - pad && wy <= rect.y + (rect.h || 0) + pad;
}

/** Is this point inside the toy section (the Children's area)? */
export function isInToySection(x, y) {
  const s = KRAMPUS_TOY_SECTION;
  return x >= s.xMin && x <= s.xMax && y >= s.yMin && y <= s.yMax;
}

// --- per-player status state (server in-memory cache + wire) -----
// The state is a plain map: userId -> 'carried' | 'owned'.
// Absent means 'hidden'. The client only ever holds its own
// entry; the server holds one entry per player who has found or
// bought the doll.

export function createKrampusState() {
  return {};
}

/** This player's status — 'hidden' when the map has no entry. */
export function getKrampusStatus(state, userId) {
  if (!state || !userId) return 'hidden';
  return parseKrampusStatus(state[String(userId)]);
}

/**
 * The player found the doll: hidden -> carried. Returns { ok } or
 * { ok: false, reason } — 'already-carried' / 'already-owned'.
 */
export function markKrampusCarried(state, userId) {
  if (!state) return { ok: false, reason: 'bad-state' };
  const uid = String(userId || '');
  if (!uid) return { ok: false, reason: 'bad-user' };
  const current = getKrampusStatus(state, uid);
  if (current === 'carried') return { ok: false, reason: 'already-carrying' };
  if (current === 'owned') return { ok: false, reason: 'already-owned' };
  state[uid] = 'carried';
  return { ok: true };
}

/**
 * The player bought the doll: carried -> owned. Returns { ok } or
 * { ok: false, reason } — 'not-carrying' / 'already-owned'.
 */
export function markKrampusOwned(state, userId) {
  if (!state) return { ok: false, reason: 'bad-state' };
  const uid = String(userId || '');
  if (!uid) return { ok: false, reason: 'bad-user' };
  const current = getKrampusStatus(state, uid);
  if (current === 'owned') return { ok: false, reason: 'already-owned' };
  if (current !== 'carried') return { ok: false, reason: 'not-carrying' };
  state[uid] = 'owned';
  return { ok: true };
}

/**
 * The player dropped the CARRIED doll: carried -> hidden (the doll
 * goes back to the toy section, findable again). Returns { ok } or
 * { ok: false, reason } — 'already-owned' (an owned doll can never
 * be dropped) / 'already-hidden'.
 */
export function markKrampusHidden(state, userId) {
  if (!state) return { ok: false, reason: 'bad-state' };
  const uid = String(userId || '');
  if (!uid) return { ok: false, reason: 'bad-user' };
  const current = getKrampusStatus(state, uid);
  if (current === 'owned') return { ok: false, reason: 'already-owned' };
  if (current === 'hidden') return { ok: false, reason: 'already-hidden' };
  delete state[uid];
  return { ok: true };
}

/** Plain JSON copy of the map, safe to send over the socket. */
export function serializeKrampusState(state) {
  const out = {};
  for (const [u, s] of Object.entries(state || {})) {
    if (!u || !isKrampusStatus(s)) continue;
    out[u] = s;
    if (Object.keys(out).length >= 200) break;
  }
  return out;
}

/** Validate an incoming state map (never trust the wire). */
export function parseKrampusState(raw) {
  const s = createKrampusState();
  if (!raw || typeof raw !== 'object') return s;
  for (const [u, v] of Object.entries(raw)) {
    if (!u || !isKrampusStatus(v)) continue;
    s[u] = v;
    if (Object.keys(s).length >= 200) break;
  }
  return s;
}

// --- pending-purchase marker (the reload-mid-purchase reconcile) --
// Coins are spent at the buy click, before the server answers.
// The marker records that a spend is unconfirmed, per profile
// owner (the present's paid-dates pattern). On the next state
// load: a marker with a server 'owned' means the purchase landed
// (keep the spend); a marker with a server 'carried' or 'hidden'
// means it did not (refund the 50). The marker is cleared on
// confirm, on refund, and on drop. Mirrors presentState.js
// (loadPaidPresentDates / savePaidPresentDates) — localStorage is
// per-browser, so the reconcile covers a reload on the same
// browser; the server is authoritative for ownership either way,
// so a second device can never re-buy what is already owned.
export const KRAMPUS_PENDING_KEY = 'sidequest-krampus-pending';

export function loadKrampusPending() {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return {};
    const raw = localStorage.getItem(KRAMPUS_PENDING_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveKrampusPending(pending) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return;
    localStorage.setItem(KRAMPUS_PENDING_KEY, JSON.stringify(pending || {}));
  } catch {}
}
