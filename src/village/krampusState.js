// krampusState.js — Krampus Doll (Krampus Doll v1, `sq-krampus-doll-v1`; v1.1 spot fix, `sq-krampus-doll-v1.1`; v1.2 register fix, `sq-krampus-doll-v1.2`).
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
// v1.1 (`sq-krampus-doll-v1.1`) — the hiding spot MOVED. v1 hid
// the doll at (437,545), 15px behind the north edge of the third
// (easternmost) Children's shelf. That spot is OUTSIDE the room:
// the B&N room boundary is the real building footprint (OSM way
// 207778027, the River Oaks retail building, projected into the
// 1600x900 floor by RoomLayout._projectSceneRoomShape). That
// polygon's southwest edge is the diagonal (370,389) -> (489,419)
// -> (615,475) -> (691,528), and the whole Children's-shelf area
// (y 560-700) lies southwest of it — outside the room. The v1
// spot sat 134px outside the polygon with NO walkable tile
// within the 140px search range, so the doll could never be
// found. The user confirmed it live: the Children's shelves are
// outside the room barrier. (The radius-fallback ellipse cuts
// the same southwest corner, so the v1 spot was unreachable in
// practice there too — the shelves themselves are outside it.)
//
// The v1.1 spot is (530,405): the open floor just northeast of
// the shelf row — the closest walkable ground to the Children's
// shelves. Proven reachable against BOTH boundaries the room can
// have (see tests/krampusDoll.test.js, 'hiding spot reachability
// (v1.1 regression)'): inside the real footprint with a 30px
// margin, inside the radius-fallback ellipse with a 136px
// margin, in no solid zone, and the player can stand right at
// it (distance 0, well within the 140px search range). 168px
// from the third shelf's rect. Still very hard to find: the spot
// is invisible, 3 precise clicks inside a 50px zone in a big
// open floor — the player has to know to look just past the
// shelves, not at them.
// The toy-section bounds were widened north (yMin 530 -> 380)
// and east (xMax 500 -> 560) to cover the new spot while still
// covering all three Children's shelves; the Story Corner centre
// (370,830) and the Check Out centre (150,647) stay outside it.
// The spot is inside the 1600x900 floor bounds, and 361px from
// the Check Out counter — the find and the buy stay separate
// trips, as v1 required.
export const KRAMPUS_TOY_SECTION = { xMin: 240, yMin: 380, xMax: 560, yMax: 720 };
export const KRAMPUS_HIDE_SPOT = { x: 530, y: 405 };
// Register: the 'Check Out' counter on floor 1 of the bookstore
// layout (60,620), 180x55, solid, interact: true. Its centre is
// (150,647); the player stands east or south of it (the counter
// is solid) within 110px to buy. The system finds the counter
// from the layout zones at runtime (findRegisterZone) and falls
// back to this rect when the zones are not available.
export const KRAMPUS_REGISTER_RECT = { x: 60, y: 620, w: 180, h: 55 };
export const KRAMPUS_REGISTER_LABEL = 'Check Out';

// v1.2 (`sq-krampus-doll-v1.2`) — the register interaction point.
// The Check Out counter itself is OUTSIDE the room: the counter
// centre (150,647) is 284px outside the real footprint and 273px
// outside the radius-fallback ellipse, and the closest standable
// point to the counter is 277px away under the real footprint
// (199px under the fallback) — far past the 110px buy range. So
// after finding the doll, the player could carry it but never get
// close enough to buy it. The counter does NOT move (that would
// change the store layout) and the buy range is NOT widened (that
// would let the player buy from across the room and weaken the
// "bring it to the register" mechanic). Instead the purchase is
// allowed from this point: the walkable spot nearest the counter,
// inside the room boundary under BOTH footprints. The player
// walks to the register area (toward the visible counter) until
// the buy prompt appears, then presses E (or clicks the point /
// the counter) to buy.
//
// The point is (420,380): walkable under both boundaries with
// margin to spare (21px inside the real footprint, 24px inside
// the fallback ellipse, clear of every solid — the nearest solid,
// the Quiet Carrels, is 75px away), 300px from the counter rect
// (the closest walkable ground to the register under both
// boundaries, within 5px of the best point the grid scan finds),
// and 112.8px from the v1.1 hiding spot (530,405) — just OUTSIDE
// the 110px buy range, so standing at the hiding spot cannot buy
// and the find and the buy stay separate trips, as v1.1 required.
// The point is a pure client-side buy target: the server's
// krampus_buy handler checks room membership + the carried->
// owned transition only, so no server change is needed.
export const KRAMPUS_REGISTER_POINT = { x: 420, y: 380 };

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

/** Distance from a point to the register interaction point. */
export function distanceToRegisterPoint(px, py, point = KRAMPUS_REGISTER_POINT) {
  if (!point) return Infinity;
  return Math.hypot(px - point.x, py - point.y);
}

/** Is the player close enough to the register interaction point to buy? */
export function isNearRegisterPoint(px, py, point = KRAMPUS_REGISTER_POINT, range = KRAMPUS_BUY_RANGE) {
  return distanceToRegisterPoint(px, py, point) <= range;
}

/**
 * Is the player close enough to the register to buy — the Check
 * Out counter rect OR the interaction point? The point is the
 * reachable one (the counter is outside the room boundary), so in
 * practice the point is what the player stands at; the rect is
 * kept so the buy still works if the layout or boundary ever
 * moves the counter back inside the room.
 */
export function isNearRegisterAny(px, py, rect, point = KRAMPUS_REGISTER_POINT, range = KRAMPUS_BUY_RANGE) {
  return isNearRegister(px, py, rect, range) || isNearRegisterPoint(px, py, point, range);
}

/** Is this click on (or just next to) the register? */
export function isClickOnRegister(wx, wy, rect, pad = KRAMPUS_REGISTER_CLICK_PAD) {
  if (!rect) return false;
  return wx >= rect.x - pad && wx <= rect.x + (rect.w || 0) + pad
    && wy >= rect.y - pad && wy <= rect.y + (rect.h || 0) + pad;
}

/** Is this click on (or just next to) the register interaction point? */
export function isClickOnRegisterPoint(wx, wy, point = KRAMPUS_REGISTER_POINT, pad = KRAMPUS_REGISTER_CLICK_PAD) {
  if (!point) return false;
  return Math.hypot(wx - point.x, wy - point.y) <= pad;
}

/**
 * Is this click on the register — the counter rect (+pad) OR the
 * interaction point (+pad)? Clicking the visible counter buys it
 * when the player is near the point; clicking the point itself
 * (the floor spot the player stands on to buy) buys it too.
 */
export function isClickOnRegisterAny(wx, wy, rect, point = KRAMPUS_REGISTER_POINT, pad = KRAMPUS_REGISTER_CLICK_PAD) {
  return isClickOnRegister(wx, wy, rect, pad) || isClickOnRegisterPoint(wx, wy, point, pad);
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
