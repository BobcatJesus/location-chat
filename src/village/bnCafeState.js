// bnCafeState.js — Barnes & Noble Cafe (Barnes & Noble Cafe v1, `sq-barnes-noble-cafe-v1`).
//
// A cafe inside Barnes & Noble (the bookstore room, osm-2180297848):
// a coffee counter where you buy coffee, hot cocoa, or iced coffee
// for 2 coins each — the same drinks and price as the Agora bar
// (coffee = BAR_DRINK_COST; cocoa / iced coffee = TEMP_DRINK_PRICE,
// also 2). A plain shop purchase (a coin sink, like the Agora
// coffee) — not a quest, so no quest reward, no badge, and no
// celebration hook.
//
// Pure logic, no Phaser and no Node APIs, so it is testable in
// vitest and importable from anywhere: the counter rect + the
// interaction point (where the player stands to order), the menu,
// and the distance helpers. The system (BnCafeSystem.js) owns the
// transaction (wallet check + spend + the `buy_drink` emit, the
// bar-drink pattern); the scene only presents the drink
// (animation + temperature effect + notice, onBnDrinkBought).
//
// PLACEMENT — the Krampus lesson, applied. The B&N room boundary
// is the real building footprint (OSM way 207778027, projected
// into the 1600x900 floor), and the v1 Krampus hiding spot and the
// Check Out counter were both placed OUTSIDE it and were
// unreachable — two fix kits to repair. The cafe counter is
// placed INSIDE it, proven by grid scan against BOTH boundaries
// the room can have (the real footprint + the radius-fallback
// ellipse; see tests/bnCafe.test.js, 'cafe counter placement'):
//   counter (990,400,170,55), interaction point (1075,495) —
//   the open floor east of the escalators, next to the Group Work
//   tables (which read as cafe seating). The point is 40px south
//   of the counter's south edge, walkable under both boundaries
//   with 100+px of margin, clear of every solid, and not on an
//   escalator. 665px from the Krampus register point and 552px
//   from the hiding spot, so the cafe never fights the doll.
// The counter is drawn by the system (not a layout zone — the
// bookstore layout is shared by every bookshop, and the cafe is
// Barnes & Noble only) and is NOT solid: there is no system-solid
// API (setDynamicSolids takes player-placed props), so the
// interaction point is the walkable spot, the same pattern as the
// Krampus register point. The player walks up to the counter and
// presses E (or clicks it) to open the menu.

import { TEMP_DRINK_KINDS } from './temperature.js';

export const BN_CAFE_MARKER = 'sq-barnes-noble-cafe-v1';
// Barnes & Noble at River Oaks (2030 W. Gray St) — the bookstore
// room, same id as the pin entry and the landing button. The gate
// itself lives in krampusState.js (isBarnesAndNobleRoom) so the
// two B&N features can never drift apart.
export const BN_CAFE_ROOM_ID = 'osm-2180297848';
// The counter rect + the interaction point (see the placement note
// above). The point is where the player stands to order — 40px
// south of the counter's south edge centre.
export const BN_CAFE_COUNTER_RECT = { x: 990, y: 400, w: 170, h: 55 };
export const BN_CAFE_POINT = { x: 1075, y: 495 };
// The range the player must stand from the point to order (the
// same 110px every other counter uses) and the click pad around
// the counter / point.
export const BN_CAFE_RANGE = 110;
export const BN_CAFE_CLICK_PAD = 30;
// Every drink costs the same: 2 coins, the Agora bar price
// (BAR_DRINK_COST for coffee, TEMP_DRINK_PRICE for cocoa / iced
// coffee — both 2). A coin sink, like the Agora coffee.
export const BN_CAFE_PRICE_COINS = 2;
// The menu: coffee (new here) + cocoa / iced coffee (the
// Temperature System drinks, same definitions as the Agora bar).
export const BN_CAFE_DRINKS = [
  {
    kind: 'coffee', emoji: '☕', label: 'Fresh coffee', price: BN_CAFE_PRICE_COINS, temp: 'warm',
    blurb: 'Hot, strong, and properly caffeinated. Warms you right through.',
  },
  { ...TEMP_DRINK_KINDS.cocoa },
  { ...TEMP_DRINK_KINDS['iced-coffee'] },
];
export const BN_CAFE_DRINK_KINDS = {
  coffee: BN_CAFE_DRINKS[0],
  cocoa: BN_CAFE_DRINKS[1],
  'iced-coffee': BN_CAFE_DRINKS[2],
};
export const BN_CAFE_DRINK_KIND_IDS = ['coffee', 'cocoa', 'iced-coffee'];

/** Is this one of the drinks the cafe sells? */
export function isBnCafeDrink(kind) {
  return kind === 'coffee' || kind === 'cocoa' || kind === 'iced-coffee';
}

/** Distance from a point to the nearest point of a rect (0 inside it). */
export function distanceToRect(px, py, rect) {
  if (!rect) return Infinity;
  const cx = Math.max(rect.x, Math.min(px, rect.x + (rect.w || 0)));
  const cy = Math.max(rect.y, Math.min(py, rect.y + (rect.h || 0)));
  return Math.hypot(px - cx, py - cy);
}

/** Distance from a point to the cafe interaction point. */
export function distanceToCafePoint(px, py, point = BN_CAFE_POINT) {
  if (!point) return Infinity;
  return Math.hypot(px - point.x, py - point.y);
}

/** Is the player close enough to the cafe point to order? */
export function isNearCafePoint(px, py, point = BN_CAFE_POINT, range = BN_CAFE_RANGE) {
  return distanceToCafePoint(px, py, point) <= range;
}

/** Is the player close enough to the counter to order — the point
 *  (the walkable spot) or the counter rect itself? The point is
 *  what the player stands at in practice; the rect is kept so the
 *  order still works if the point ever moves. */
export function isNearCafe(px, py, rect = BN_CAFE_COUNTER_RECT, point = BN_CAFE_POINT, range = BN_CAFE_RANGE) {
  return isNearCafePoint(px, py, point, range) || distanceToRect(px, py, rect) <= range;
}

/** Is this click on (or just next to) the counter rect? */
export function isClickOnCafeCounter(wx, wy, rect = BN_CAFE_COUNTER_RECT, pad = BN_CAFE_CLICK_PAD) {
  if (!rect) return false;
  return wx >= rect.x - pad && wx <= rect.x + (rect.w || 0) + pad
    && wy >= rect.y - pad && wy <= rect.y + (rect.h || 0) + pad;
}

/** Is this click on (or just next to) the interaction point? */
export function isClickOnCafePoint(wx, wy, point = BN_CAFE_POINT, pad = BN_CAFE_CLICK_PAD) {
  if (!point) return false;
  return Math.hypot(wx - point.x, wy - point.y) <= pad;
}

/** Is this click on the cafe — the counter rect (+pad) OR the
 *  interaction point (+pad)? Clicking the visible counter opens
 *  the menu when the player is near the point; clicking the point
 *  itself (the floor spot the player stands on) opens it too. */
export function isClickOnCafe(wx, wy, rect = BN_CAFE_COUNTER_RECT, point = BN_CAFE_POINT, pad = BN_CAFE_CLICK_PAD) {
  return isClickOnCafeCounter(wx, wy, rect, pad) || isClickOnCafePoint(wx, wy, point, pad);
}
