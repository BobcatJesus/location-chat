// tests/krampusDoll.test.js — Krampus Doll v1 (`sq-krampus-doll-v1`; v1.1 spot fix, `sq-krampus-doll-v1.1`; v1.2 register fix, `sq-krampus-doll-v1.2`).
//
// The corrected flow (the user clarified Dec 1, 2026: the doll is
// a PURCHASE, not a reward): find the doll hidden in the toy
// section of Barnes & Noble (3 clicks at the spot), carry it to
// the Check Out counter, BUY it for 50 coins. Finding it pays
// NOTHING; the only coin transaction is the 50-coin purchase.
// One doll per player, persisted server-side (Postgres
// `krampus_doll_state`) — once bought, it is gone for you. No
// celebration, no badge: a plain hidden find.
//
// Tests with a stubbed scene (no Phaser needed) + a fake wallet
// (the system reads CoinWallet statically; tests replace it) +
// a localStorage stub (the pocket + the pending-buy marker live
// there). The hiding spot / register / toy section are checked
// against the REAL bookstore layout, not hardcoded guesses.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { KrampusDollSystem } from '../src/village/KrampusDollSystem.js';
import {
  KRAMPUS_MARKER,
  KRAMPUS_PRICE_COINS,
  KRAMPUS_ROOM_ID,
  KRAMPUS_SEARCH_CLICKS,
  KRAMPUS_SEARCH_RANGE,
  KRAMPUS_HIDE_RADIUS,
  KRAMPUS_BUY_RANGE,
  KRAMPUS_REGISTER_CLICK_PAD,
  KRAMPUS_TOY_SECTION,
  KRAMPUS_HIDE_SPOT,
  KRAMPUS_REGISTER_RECT,
  KRAMPUS_REGISTER_POINT,
  isBarnesAndNobleRoom,
  isKrampusStatus,
  parseKrampusStatus,
  findRegisterZone,
  distanceToRect,
  distanceToRegisterPoint,
  isNearRegister,
  isNearRegisterPoint,
  isNearRegisterAny,
  isClickOnRegister,
  isClickOnRegisterPoint,
  isClickOnRegisterAny,
  isInToySection,
  createKrampusState,
  getKrampusStatus,
  markKrampusCarried,
  markKrampusOwned,
  markKrampusHidden,
  serializeKrampusState,
  parseKrampusState,
  loadKrampusPending,
  saveKrampusPending,
} from '../src/village/krampusState.js';
import {
  KRAMPUS_DOLL_TABLE_SQL,
  saveKrampusStatus,
  loadKrampusStatus,
  clearKrampusStatus,
} from '../server/krampusPersist.js';
import { bookstore, FLOOR_W, FLOOR_H } from '../src/village/layouts/bookstore.js';
import { getInventory, getItem, addItem, ITEM_TYPES, KRAMPUS_DOLL_ITEM_ID } from '../src/village/items.js';

// Chainable stand-in for a Phaser GameObject: every draw call used
// by _showReveal returns itself.
function chainable() {
  const o = {};
  for (const m of [
    'fillStyle', 'fillRect', 'lineStyle', 'strokeRect', 'strokeCircle', 'fillCircle',
    'lineBetween', 'setOrigin', 'setPosition', 'setAlpha', 'setDepth', 'setSize',
    'beginPath', 'moveTo', 'lineTo', 'closePath', 'fillPath',
  ]) o[m] = () => o;
  o.destroy = () => {};
  return o;
}

function fakeWallet(startCoins) {
  let balance = startCoins;
  const calls = { spend: [], earn: [] };
  return {
    calls,
    balance: () => balance,
    getCoins: () => balance,
    spendCoins: (n) => {
      calls.spend.push(n);
      if (balance < n) return false;
      balance -= n;
      return true;
    },
    earnCoins: (n) => {
      calls.earn.push(n);
      balance += n;
      return balance;
    },
  };
}

function fakeScene(overrides = {}) {
  const notices = [];
  const emitted = [];
  const scene = {
    roomId: KRAMPUS_ROOM_ID,
    roomName: 'Barnes & Noble',
    currentFloor: 0,
    userId: 'u1',
    socket: { connected: true, emit: (ev, data) => emitted.push([ev, data]) },
    player: { gx: KRAMPUS_HIDE_SPOT.x, gy: KRAMPUS_HIDE_SPOT.y },
    roomLayout: { interactZones: bookstore.floors[0].zones },
    onSystemNotice: (m) => notices.push(m),
    questManager: { bumpHud() {} },
    isRoomJoined: () => true,
    add: {
      graphics: () => chainable(),
      text: () => chainable(),
      container: () => chainable(),
    },
    ...overrides,
  };
  return { scene, notices, emitted };
}

function makeSystem(scene, wallet) {
  const sys = new KrampusDollSystem(scene);
  sys.wallet = wallet;
  sys.refresh(); // emits get_krampus
  sys.applyState({ status: 'hidden' }); // first load adopts silently
  return sys;
}

function tapThrice(sys) {
  sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
  sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
  return sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
}

function findDoll(sys) {
  const res = tapThrice(sys);
  expect(res).toMatchObject({ ok: true, finding: true });
  sys.applyState({ status: 'carried' });
  return res;
}

// localStorage does not exist in the node test env; install a tiny
// stub so the pocket + pending-buy marker can be observed, and
// remove it afterwards so no other suite sees it.
let storage;
let prevLocalStorage;
beforeEach(() => {
  const store = {};
  storage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  prevLocalStorage = globalThis.localStorage;
  globalThis.localStorage = storage;
});
afterEach(() => {
  if (prevLocalStorage === undefined) delete globalThis.localStorage;
  else globalThis.localStorage = prevLocalStorage;
});

describe('room gate — Barnes & Noble only', () => {
  it('the B&N room id is the doll room', () => {
    expect(isBarnesAndNobleRoom(KRAMPUS_ROOM_ID)).toBe(true);
    expect(isBarnesAndNobleRoom(KRAMPUS_ROOM_ID, 'anything')).toBe(true);
  });

  it('a room named Barnes & Noble counts even with another id', () => {
    expect(isBarnesAndNobleRoom('osm-999', 'Barnes & Noble')).toBe(true);
    expect(isBarnesAndNobleRoom('osm-999', 'Barnes and Noble Bookstore')).toBe(true);
  });

  it('the Agora, a park, and any other bookshop do not', () => {
    expect(isBarnesAndNobleRoom('agora-houston', 'Agora')).toBe(false);
    expect(isBarnesAndNobleRoom('shepherd-park', 'Shepherd Park')).toBe(false);
    // Another bookshop shares the bookstore layout but is NOT B&N.
    expect(isBarnesAndNobleRoom('osm-555', 'Half Price Books')).toBe(false);
    expect(isBarnesAndNobleRoom(undefined, undefined)).toBe(false);
  });

  it('search taps do nothing in the Agora', () => {
    const { scene, emitted } = fakeScene({ roomId: 'agora-houston', roomName: 'Agora' });
    const sys = new KrampusDollSystem(scene);
    sys.wallet = fakeWallet(100);
    expect(sys.enabled).toBe(false);
    expect(sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y))
      .toMatchObject({ ok: false, reason: 'not-available' });
    expect(emitted.filter(([ev]) => ev === 'krampus_find')).toHaveLength(0);
    sys.destroy();
  });

  it('search taps do nothing on floor 2 of the bookstore', () => {
    const { scene } = fakeScene({ currentFloor: 1 });
    const sys = new KrampusDollSystem(scene);
    sys.wallet = fakeWallet(100);
    expect(sys.enabled).toBe(false);
    expect(sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y))
      .toMatchObject({ ok: false, reason: 'not-available' });
    sys.destroy();
  });
});

describe('toy section + hiding spot (against the real bookstore layout)', () => {
  const f1 = bookstore.floors[0];

  it('the toy section is the Children\'s area on floor 1', () => {
    const shelves = f1.zones.filter((z) => z.label === "Children's");
    expect(shelves).toHaveLength(3);
    for (const s of shelves) {
      expect(isInToySection(s.x + s.w / 2, s.y + s.h / 2)).toBe(true);
    }
    const storyCorner = f1.zones.find((z) => z.label === 'Story Corner');
    // The Story Corner table sits south of the shelves, just
    // OUTSIDE the toy section — the doll hides among the shelves,
    // not at the reading table.
    expect(isInToySection(storyCorner.x + storyCorner.w / 2, storyCorner.y + storyCorner.h / 2)).toBe(false);
  });

  it('the hiding spot is inside the toy section and inside the floor', () => {
    expect(isInToySection(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y)).toBe(true);
    expect(KRAMPUS_HIDE_SPOT.x).toBeGreaterThanOrEqual(0);
    expect(KRAMPUS_HIDE_SPOT.x).toBeLessThanOrEqual(FLOOR_W);
    expect(KRAMPUS_HIDE_SPOT.y).toBeGreaterThanOrEqual(0);
    expect(KRAMPUS_HIDE_SPOT.y).toBeLessThanOrEqual(FLOOR_H);
  });

  it('the spot sits in the open floor northeast of the third Children\'s shelf (v1.1)', () => {
    const shelves = f1.zones.filter((z) => z.label === "Children's");
    const third = shelves[2];
    expect(third).toMatchObject({ x: 410, y: 560, w: 55, h: 140 });
    // v1.1: the spot is NO LONGER behind the shelf — v1's (437,545)
    // was outside the room barrier (the Children's shelves are
    // outside the B&N footprint; see 'hiding spot reachability'
    // below). It is in the open floor just northeast of the shelf
    // row — east of the third shelf and north of its north edge —
    // the closest walkable ground to the Children's shelves.
    // Still in the toy section, still near the shelves.
    expect(KRAMPUS_HIDE_SPOT.x).toBeGreaterThan(third.x + third.w);
    expect(KRAMPUS_HIDE_SPOT.y).toBeLessThan(third.y);
    expect(distanceToRect(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, third)).toBeLessThanOrEqual(200);
    expect(isInToySection(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y)).toBe(true);
  });

  it('a point outside the toy section is not in it', () => {
    expect(isInToySection(100, 100)).toBe(false);
    expect(isInToySection(1200, 400)).toBe(false);
    expect(isInToySection(KRAMPUS_TOY_SECTION.xMax + 1, 600)).toBe(false);
  });
});

describe('hiding spot reachability (v1.1 regression)', () => {
  // v1.1: the v1 hiding spot (437,545) was OUTSIDE the room
  // barrier — the B&N room boundary is the real building
  // footprint, and its southwest edge cuts off the whole
  // Children's-shelf area. The user confirmed it live: the
  // Children's shelves are outside the room barrier, so the doll
  // could never be found. These polygons pin that boundary as
  // data, so the spot can never silently drift back outside it:
  //   - REAL_BN_FOOTPRINT: OSM way 207778027 (retail, 26 points),
  //     the closest building way to the B&N node 2180297848 by
  //     mean-center distance — the one /api/building-footprint
  //     returns — projected to floor coords by
  //     RoomLayout._projectSceneRoomShape (scale 1498216.4 px/deg,
  //     72px padding). 25 points (closing point removed).
  //   - FALLBACK_ELLIPSE: the local radius-fallback footprint
  //     (VillageCanvas.createLocalRadiusFallbackFootprint, 200m,
  //     12-point ring) projected the same way — the boundary the
  //     room gets when the footprint fetch fails.
  // Pure point-in-polygon / edge-distance helpers (the same
  // ray-cast RoomLayout._pointInPolygon uses), so the test needs
  // no Phaser and no live fetch.
  const REAL_BN_FOOTPRINT = [
    { x: 241.9, y: 84.9 }, { x: 241.9, y: 203.5 },
    { x: 175.5, y: 207.0 }, { x: 182.6, y: 350.1 },
    { x: 241.3, y: 350.7 }, { x: 238.4, y: 377.9 },
    { x: 370.4, y: 389.0 }, { x: 489.5, y: 419.9 },
    { x: 615.2, y: 475.6 }, { x: 691.9, y: 528.1 },
    { x: 765.1, y: 447.8 }, { x: 768.1, y: 403.0 },
    { x: 807.0, y: 402.4 }, { x: 824.5, y: 712.9 },
    { x: 897.7, y: 828.0 }, { x: 1424.5, y: 828.0 },
    { x: 1423.9, y: 696.0 }, { x: 1351.2, y: 695.4 },
    { x: 1345.4, y: 400.0 }, { x: 1344.6, y: 358.3 },
    { x: 1343.8, y: 285.8 }, { x: 1037.8, y: 289.4 },
    { x: 1036.9, y: 222.4 }, { x: 814.0, y: 225.1 },
    { x: 812.2, y: 72.0 },
  ];
  const FALLBACK_ELLIPSE = [
    { x: 800.0, y: 72.0 }, { x: 1006.2, y: 117.4 },
    { x: 1160.8, y: 253.4 }, { x: 1229.5, y: 450.0 },
    { x: 1160.8, y: 646.6 }, { x: 1006.2, y: 782.6 },
    { x: 800.0, y: 828.0 }, { x: 593.8, y: 782.6 },
    { x: 439.2, y: 646.6 }, { x: 370.5, y: 450.0 },
    { x: 439.2, y: 253.4 }, { x: 593.8, y: 117.4 },
  ];

  function pointInPolygon(x, y, points) {
    let inside = false;
    const n = points.length;
    for (let i = 0; i < n; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % n];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }

  function distanceToPolygonEdge(x, y, points) {
    let best = Infinity;
    const n = points.length;
    for (let i = 0; i < n; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % n];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const lenSq = abx * abx + aby * aby;
      const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * abx + (y - a.y) * aby) / lenSq));
      best = Math.min(best, Math.hypot(x - (a.x + abx * t), y - (a.y + aby * t)));
    }
    return best;
  }

  // Solid zones on floor 1, by RoomLayout's rule (a zone is solid
  // when its type is in SOLID_ZONE_TYPES or it carries solid:true,
  // and it is not a wall): the shelves, wall shelves, counters,
  // and book tables. The player is a point with an 18px radius
  // (the movement-step check), so a standable tile must clear
  // every solid rect by 18px.
  const SOLID_TYPES = new Set([
    'shelf', 'wall_shelf', 'counter', 'magazine_rack', 'book_table',
    'cafe_counter', 'toy_display', 'cd_rack', 'bathroom', 'pond', 'jukebox',
  ]);
  function solidRects() {
    return bookstore.floors[0].zones.filter((z) => {
      if (!z || z.type === 'wall' || z.type === 'wall_polygon') return false;
      if (z.solid === false) return false;
      return Boolean(z.solid) || SOLID_TYPES.has(z.type);
    });
  }
  function clearsSolids(x, y, radius = 18) {
    return solidRects().every((r) => distanceToRect(x, y, r) >= radius);
  }
  function isWalkable(x, y, polygon, margin = 18) {
    return pointInPolygon(x, y, polygon) && distanceToPolygonEdge(x, y, polygon) >= margin && clearsSolids(x, y);
  }
  function nearestWalkableWithin(x, y, range, polygon) {
    if (isWalkable(x, y, polygon)) return { x, y, distance: 0 };
    let best = null;
    for (let gy = Math.ceil(y - range); gy <= y + range; gy += 5) {
      for (let gx = Math.ceil(x - range); gx <= x + range; gx += 5) {
        const d = Math.hypot(gx - x, gy - y);
        if (d > range) continue;
        if (!isWalkable(gx, gy, polygon)) continue;
        if (!best || d < best.distance) best = { x: gx, y: gy, distance: d };
      }
    }
    return best;
  }

  it('the new spot is inside the real footprint with room to spare', () => {
    expect(pointInPolygon(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, REAL_BN_FOOTPRINT)).toBe(true);
    // 30px of margin — well past the 18px movement-step margin.
    expect(distanceToPolygonEdge(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, REAL_BN_FOOTPRINT)).toBeGreaterThanOrEqual(20);
  });

  it('the new spot is inside the radius-fallback ellipse too', () => {
    expect(pointInPolygon(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, FALLBACK_ELLIPSE)).toBe(true);
    // 136px of margin under the fallback.
    expect(distanceToPolygonEdge(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, FALLBACK_ELLIPSE)).toBeGreaterThanOrEqual(20);
  });

  it('the player can stand at the new spot (a walkable tile within search range)', () => {
    // The spot itself is walkable under BOTH boundaries: inside
    // with margin and clear of every solid. So a walkable tile
    // exists within KRAMPUS_SEARCH_RANGE of the spot — the spot
    // itself, distance 0.
    for (const polygon of [REAL_BN_FOOTPRINT, FALLBACK_ELLIPSE]) {
      expect(isWalkable(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, polygon)).toBe(true);
      const nearest = nearestWalkableWithin(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, KRAMPUS_SEARCH_RANGE, polygon);
      expect(nearest).not.toBeNull();
      expect(nearest.distance).toBeLessThanOrEqual(KRAMPUS_SEARCH_RANGE);
    }
  });

  it('the v1 spot (437,545) is OUTSIDE the real footprint (regression)', () => {
    expect(pointInPolygon(437, 545, REAL_BN_FOOTPRINT)).toBe(false);
    // 134px outside the polygon — deep outside, not a rounding wobble.
    expect(distanceToPolygonEdge(437, 545, REAL_BN_FOOTPRINT)).toBeGreaterThan(100);
  });

  it('no walkable tile exists within search range of the v1 spot (regression)', () => {
    // The v1 spot failed because no standable point was ever
    // within the 140px search range of it under the real boundary.
    expect(nearestWalkableWithin(437, 545, KRAMPUS_SEARCH_RANGE, REAL_BN_FOOTPRINT)).toBeNull();
  });

  it("the Children's shelves themselves are outside the real footprint", () => {
    // This is why 'behind the shelf' could never work: the shelf
    // row sits southwest of the footprint's diagonal edge.
    const shelves = bookstore.floors[0].zones.filter((z) => z.label === "Children's");
    expect(shelves).toHaveLength(3);
    for (const s of shelves) {
      expect(pointInPolygon(s.x + s.w / 2, s.y + s.h / 2, REAL_BN_FOOTPRINT)).toBe(false);
    }
  });
});

describe('register — the Check Out counter (against the real layout)', () => {
  const f1 = bookstore.floors[0];

  it('the layout scan finds the Check Out counter', () => {
    const zone = f1.zones.find((z) => z.label === 'Check Out');
    expect(zone).toMatchObject({ type: 'counter', x: 60, y: 620, w: 180, h: 55, interact: true, solid: true });
    expect(findRegisterZone(f1.zones)).toEqual({ x: 60, y: 620, w: 180, h: 55 });
    expect(findRegisterZone(f1.zones)).toEqual(KRAMPUS_REGISTER_RECT);
  });

  it('no zones falls back to the canonical register rect', () => {
    expect(findRegisterZone(undefined)).toEqual(KRAMPUS_REGISTER_RECT);
    expect(findRegisterZone([])).toEqual(KRAMPUS_REGISTER_RECT);
  });

  it('zones without a Check Out counter return null', () => {
    expect(findRegisterZone([{ type: 'counter', label: 'Circulation Desk', x: 0, y: 0, w: 10, h: 10 }])).toBeNull();
  });

  it('the register centre is (150, 647.5) and the spot is far from it', () => {
    const cx = KRAMPUS_REGISTER_RECT.x + KRAMPUS_REGISTER_RECT.w / 2;
    const cy = KRAMPUS_REGISTER_RECT.y + KRAMPUS_REGISTER_RECT.h / 2;
    expect(cx).toBe(150);
    expect(cy).toBe(647.5);
    // The toy section and the register are different ends of the
    // floor — you cannot find the doll and buy it from one spot.
    expect(distanceToRect(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, KRAMPUS_REGISTER_RECT)).toBeGreaterThan(150);
  });

  it('near-register and click-on-register geometry', () => {
    const rect = KRAMPUS_REGISTER_RECT;
    expect(isNearRegister(250, 647, rect, KRAMPUS_BUY_RANGE)).toBe(true); // 10px east of the counter
    expect(isNearRegister(500, 647, rect, KRAMPUS_BUY_RANGE)).toBe(false);
    expect(isClickOnRegister(150, 647, rect, KRAMPUS_REGISTER_CLICK_PAD)).toBe(true);
    // 587 is above the pad's top edge (620 - 30 = 590).
    expect(isClickOnRegister(150, 587, rect, KRAMPUS_REGISTER_CLICK_PAD)).toBe(false);
  });
});

describe('register interaction point (v1.2)', () => {
  // v1.2: the Check Out counter is OUTSIDE the room boundary
  // (its centre is 284px outside the real footprint, 273px
  // outside the fallback ellipse; the closest standable point
  // is 277px / 199px away), so the 110px buy range could never
  // be reached and the doll could be carried but never bought.
  // The fix adds a register interaction point — the walkable
  // spot nearest the counter, inside the boundary under BOTH
  // footprints — and the buy is allowed within the normal 110px
  // range of that point (the counter rect stays a target too).
  // These tests pin the point as data, using the same footprint
  // polygons and walkability rule as the v1.1 reachability
  // block, so the point can never silently drift outside the
  // room or into buy range of the hiding spot.
  const REAL_BN_FOOTPRINT = [
    { x: 241.9, y: 84.9 }, { x: 241.9, y: 203.5 },
    { x: 175.5, y: 207.0 }, { x: 182.6, y: 350.1 },
    { x: 241.3, y: 350.7 }, { x: 238.4, y: 377.9 },
    { x: 370.4, y: 389.0 }, { x: 489.5, y: 419.9 },
    { x: 615.2, y: 475.6 }, { x: 691.9, y: 528.1 },
    { x: 765.1, y: 447.8 }, { x: 768.1, y: 403.0 },
    { x: 807.0, y: 402.4 }, { x: 824.5, y: 712.9 },
    { x: 897.7, y: 828.0 }, { x: 1424.5, y: 828.0 },
    { x: 1423.9, y: 696.0 }, { x: 1351.2, y: 695.4 },
    { x: 1345.4, y: 400.0 }, { x: 1344.6, y: 358.3 },
    { x: 1343.8, y: 285.8 }, { x: 1037.8, y: 289.4 },
    { x: 1036.9, y: 222.4 }, { x: 814.0, y: 225.1 },
    { x: 812.2, y: 72.0 },
  ];
  const FALLBACK_ELLIPSE = [
    { x: 800.0, y: 72.0 }, { x: 1006.2, y: 117.4 },
    { x: 1160.8, y: 253.4 }, { x: 1229.5, y: 450.0 },
    { x: 1160.8, y: 646.6 }, { x: 1006.2, y: 782.6 },
    { x: 800.0, y: 828.0 }, { x: 593.8, y: 782.6 },
    { x: 439.2, y: 646.6 }, { x: 370.5, y: 450.0 },
    { x: 439.2, y: 253.4 }, { x: 593.8, y: 117.4 },
  ];

  function pointInPolygon(x, y, points) {
    let inside = false;
    const n = points.length;
    for (let i = 0; i < n; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % n];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }

  function distanceToPolygonEdge(x, y, points) {
    let best = Infinity;
    const n = points.length;
    for (let i = 0; i < n; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % n];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const lenSq = abx * abx + aby * aby;
      const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * abx + (y - a.y) * aby) / lenSq));
      best = Math.min(best, Math.hypot(x - (a.x + abx * t), y - (a.y + aby * t)));
    }
    return best;
  }

  const SOLID_TYPES = new Set([
    'shelf', 'wall_shelf', 'counter', 'magazine_rack', 'book_table',
    'cafe_counter', 'toy_display', 'cd_rack', 'bathroom', 'pond', 'jukebox',
  ]);
  function solidRects() {
    return bookstore.floors[0].zones.filter((z) => {
      if (!z || z.type === 'wall' || z.type === 'wall_polygon') return false;
      if (z.solid === false) return false;
      return Boolean(z.solid) || SOLID_TYPES.has(z.type);
    });
  }
  function clearsSolids(x, y, radius = 18) {
    return solidRects().every((r) => distanceToRect(x, y, r) >= radius);
  }
  function isWalkable(x, y, polygon, margin = 18) {
    return pointInPolygon(x, y, polygon) && distanceToPolygonEdge(x, y, polygon) >= margin && clearsSolids(x, y);
  }

  it('the point is inside both boundaries with margin to spare', () => {
    for (const polygon of [REAL_BN_FOOTPRINT, FALLBACK_ELLIPSE]) {
      expect(pointInPolygon(KRAMPUS_REGISTER_POINT.x, KRAMPUS_REGISTER_POINT.y, polygon)).toBe(true);
      // 21px inside the real footprint, 24px inside the
      // fallback — past the 18px movement-step margin, so a
      // projection wobble of a pixel or two cannot push it out.
      expect(distanceToPolygonEdge(KRAMPUS_REGISTER_POINT.x, KRAMPUS_REGISTER_POINT.y, polygon))
        .toBeGreaterThanOrEqual(20);
    }
  });

  it('the player can stand at the point under both boundaries', () => {
    for (const polygon of [REAL_BN_FOOTPRINT, FALLBACK_ELLIPSE]) {
      expect(isWalkable(KRAMPUS_REGISTER_POINT.x, KRAMPUS_REGISTER_POINT.y, polygon)).toBe(true);
    }
    expect(clearsSolids(KRAMPUS_REGISTER_POINT.x, KRAMPUS_REGISTER_POINT.y)).toBe(true);
  });

  it('the point is the closest walkable ground to the register under both', () => {
    // Grid-scan the register-side floor for the walkable point
    // (margin 20, both boundaries) nearest the counter rect;
    // the point must be within 15px of that best point, so it
    // cannot silently drift away from the register area.
    let best = Infinity;
    for (let gy = 330; gy <= 560; gy += 5) {
      for (let gx = 330; gx <= 520; gx += 5) {
        if (!isWalkable(gx, gy, REAL_BN_FOOTPRINT, 20)) continue;
        if (!isWalkable(gx, gy, FALLBACK_ELLIPSE, 20)) continue;
        best = Math.min(best, distanceToRect(gx, gy, KRAMPUS_REGISTER_RECT));
      }
    }
    expect(best).toBeLessThan(Infinity);
    expect(distanceToRect(KRAMPUS_REGISTER_POINT.x, KRAMPUS_REGISTER_POINT.y, KRAMPUS_REGISTER_RECT))
      .toBeLessThanOrEqual(best + 15);
    // And it is far closer to the counter than any spot the
    // player could previously reach: the old nearest standable
    // point was 277px away under the real footprint.
    expect(distanceToRect(KRAMPUS_REGISTER_POINT.x, KRAMPUS_REGISTER_POINT.y, KRAMPUS_REGISTER_RECT))
      .toBeLessThanOrEqual(310);
  });

  it('the hiding spot is outside the buy range of the point (find and buy stay separate)', () => {
    // 112.8px — just outside the 110px buy range. A player
    // standing at the hiding spot after finding the doll cannot
    // buy from there; they must walk southwest toward the
    // register. If the point ever moves within 110px of the
    // hiding spot, the find and the buy collapse into one spot.
    const d = distanceToRegisterPoint(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
    expect(d).toBeGreaterThan(KRAMPUS_BUY_RANGE);
    expect(isNearRegisterPoint(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y)).toBe(false);
    expect(isNearRegisterAny(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, KRAMPUS_REGISTER_RECT)).toBe(false);
  });

  it('pure point geometry: near the point buys, far from it does not, range not widened', () => {
    expect(isNearRegisterPoint(KRAMPUS_REGISTER_POINT.x, KRAMPUS_REGISTER_POINT.y)).toBe(true);
    expect(isNearRegisterAny(KRAMPUS_REGISTER_POINT.x, KRAMPUS_REGISTER_POINT.y, KRAMPUS_REGISTER_RECT)).toBe(true);
    // 110px from the point is the edge; 111px is out.
    expect(isNearRegisterPoint(KRAMPUS_REGISTER_POINT.x + KRAMPUS_BUY_RANGE, KRAMPUS_REGISTER_POINT.y)).toBe(true);
    expect(isNearRegisterPoint(KRAMPUS_REGISTER_POINT.x + KRAMPUS_BUY_RANGE + 1, KRAMPUS_REGISTER_POINT.y)).toBe(false);
    expect(isNearRegisterPoint(1000, 100)).toBe(false);
    expect(isNearRegisterAny(1000, 100, KRAMPUS_REGISTER_RECT)).toBe(false);
    // The counter rect still buys from its own range (kept for
    // a future layout/boundary that puts it back inside).
    expect(isNearRegisterAny(250, 647, KRAMPUS_REGISTER_RECT)).toBe(true);
    // Clicking the point (+pad) counts as a register click;
    // clicking the open floor far away does not.
    expect(isClickOnRegisterPoint(KRAMPUS_REGISTER_POINT.x, KRAMPUS_REGISTER_POINT.y)).toBe(true);
    expect(isClickOnRegisterAny(KRAMPUS_REGISTER_POINT.x, KRAMPUS_REGISTER_POINT.y, KRAMPUS_REGISTER_RECT)).toBe(true);
    expect(isClickOnRegisterAny(800, 400, KRAMPUS_REGISTER_RECT)).toBe(false);
  });

  it('a player standing at the point can buy (E-key path)', () => {
    const { scene, emitted } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    findDoll(sys);
    scene.player.gx = KRAMPUS_REGISTER_POINT.x;
    scene.player.gy = KRAMPUS_REGISTER_POINT.y;
    expect(sys.nearestRegister()).not.toBeNull();
    const res = sys.attemptBuy();
    expect(res).toMatchObject({ ok: true, buying: true });
    expect(wallet.balance()).toBe(50);
    expect(wallet.calls.spend).toEqual([KRAMPUS_PRICE_COINS]);
    expect(emitted.filter(([ev]) => ev === 'krampus_buy')).toHaveLength(1);
    sys.applyState({ status: 'owned' });
    expect(getItem(KRAMPUS_DOLL_ITEM_ID).krampusStatus).toBe('owned');
    sys.destroy();
  });

  it('a player standing at the hiding spot cannot buy (regression: the find spot is not a buy spot)', () => {
    const { scene, emitted } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    findDoll(sys);
    // Still standing where the doll was found — the point is
    // 112.8px away, just past the 110px buy range.
    expect(sys.nearestRegister()).toBeNull();
    expect(sys.attemptBuy()).toMatchObject({ ok: false, reason: 'not-near-register' });
    expect(wallet.balance()).toBe(100);
    expect(emitted.filter(([ev]) => ev === 'krampus_buy')).toHaveLength(0);
    sys.destroy();
  });

  it('a player far from the register cannot buy (range not widened globally)', () => {
    const { scene, emitted } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    findDoll(sys);
    scene.player.gx = 1000;
    scene.player.gy = 100;
    expect(sys.nearestRegister()).toBeNull();
    expect(sys.attemptBuy()).toMatchObject({ ok: false, reason: 'not-near-register' });
    expect(emitted.filter(([ev]) => ev === 'krampus_buy')).toHaveLength(0);
    // Mid-floor, between the toy section and the register but
    // outside both ranges, also cannot buy.
    scene.player.gx = 800;
    scene.player.gy = 450;
    expect(sys.nearestRegister()).toBeNull();
    expect(sys.attemptBuy()).toMatchObject({ ok: false, reason: 'not-near-register' });
    sys.destroy();
  });

  it('clicking the point buys it', () => {
    const { scene, emitted } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    findDoll(sys);
    scene.player.gx = KRAMPUS_REGISTER_POINT.x;
    scene.player.gy = KRAMPUS_REGISTER_POINT.y;
    expect(sys.registerTapAt(KRAMPUS_REGISTER_POINT.x, KRAMPUS_REGISTER_POINT.y))
      .toMatchObject({ ok: true, buying: true });
    expect(wallet.balance()).toBe(50);
    expect(emitted.filter(([ev]) => ev === 'krampus_buy')).toHaveLength(1);
    sys.destroy();
  });

  it('clicking the counter from the point buys it too', () => {
    // Its own `it` on purpose: the first buy leaves a pending
    // marker in localStorage, and a second system in the same
    // test would refund it on load. Each `it` gets a fresh
    // localStorage stub, so the marker cannot leak across.
    const { scene, emitted } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    findDoll(sys);
    scene.player.gx = KRAMPUS_REGISTER_POINT.x;
    scene.player.gy = KRAMPUS_REGISTER_POINT.y;
    // The visible counter is the click target; the player is
    // near the point, so the click buys.
    expect(sys.registerTapAt(150, 647)).toMatchObject({ ok: true, buying: true });
    expect(wallet.balance()).toBe(50);
    expect(emitted.filter(([ev]) => ev === 'krampus_buy')).toHaveLength(1);
    sys.destroy();
  });

  it('clicking the point while standing at the hiding spot does not buy (tap path uses the buy range for the point)', () => {
    const { scene, emitted } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    findDoll(sys);
    // Still at the hiding spot: the click is on the point, but
    // the player is 112.8px from it — past the 110px buy range
    // the tap path uses for the point.
    expect(sys.registerTapAt(KRAMPUS_REGISTER_POINT.x, KRAMPUS_REGISTER_POINT.y))
      .toMatchObject({ ok: false, reason: 'too-far' });
    expect(wallet.balance()).toBe(100);
    expect(emitted.filter(([ev]) => ev === 'krampus_buy')).toHaveLength(0);
    sys.destroy();
  });

  it('full find→carry→buy flow, completable from walkable positions only (regression)', () => {
    // Both ends of the flow are standable under BOTH
    // boundaries: the find position (the hiding spot) and the
    // buy position (the register point). The v1.1 find fix and
    // the v1.2 buy fix together make the loop completable.
    for (const polygon of [REAL_BN_FOOTPRINT, FALLBACK_ELLIPSE]) {
      expect(isWalkable(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, polygon)).toBe(true);
      expect(isWalkable(KRAMPUS_REGISTER_POINT.x, KRAMPUS_REGISTER_POINT.y, polygon)).toBe(true);
    }
    const { scene, emitted } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    // Find: standing at the hiding spot, 3 taps.
    scene.player.gx = KRAMPUS_HIDE_SPOT.x;
    scene.player.gy = KRAMPUS_HIDE_SPOT.y;
    findDoll(sys);
    expect(sys.isCarrying).toBe(true);
    // Carry: walk southwest to the register point (the closest
    // walkable ground to the counter) and buy with E.
    scene.player.gx = KRAMPUS_REGISTER_POINT.x;
    scene.player.gy = KRAMPUS_REGISTER_POINT.y;
    expect(sys.nearestRegister()).not.toBeNull();
    expect(sys.attemptBuy()).toMatchObject({ ok: true, buying: true });
    expect(wallet.balance()).toBe(50);
    expect(emitted.filter(([ev]) => ev === 'krampus_buy')).toHaveLength(1);
    sys.applyState({ status: 'owned' });
    expect(getItem(KRAMPUS_DOLL_ITEM_ID).krampusStatus).toBe('owned');
    // Owned: never findable or buyable again.
    expect(sys.attemptBuy()).toMatchObject({ ok: false, reason: 'not-carrying' });
    sys.destroy();
  });
});

describe('pure status transitions (the server rule)', () => {
  it('hidden -> carried -> owned', () => {
    const s = createKrampusState();
    expect(getKrampusStatus(s, 'u1')).toBe('hidden');
    expect(markKrampusCarried(s, 'u1')).toEqual({ ok: true });
    expect(getKrampusStatus(s, 'u1')).toBe('carried');
    expect(markKrampusOwned(s, 'u1')).toEqual({ ok: true });
    expect(getKrampusStatus(s, 'u1')).toBe('owned');
  });

  it('a carried doll cannot be found again', () => {
    const s = createKrampusState();
    markKrampusCarried(s, 'u1');
    expect(markKrampusCarried(s, 'u1')).toEqual({ ok: false, reason: 'already-carrying' });
  });

  it('an owned doll cannot be found or bought again', () => {
    const s = createKrampusState();
    markKrampusCarried(s, 'u1');
    markKrampusOwned(s, 'u1');
    expect(markKrampusCarried(s, 'u1')).toEqual({ ok: false, reason: 'already-owned' });
    expect(markKrampusOwned(s, 'u1')).toEqual({ ok: false, reason: 'already-owned' });
  });

  it('buying without carrying is refused', () => {
    const s = createKrampusState();
    expect(markKrampusOwned(s, 'u1')).toEqual({ ok: false, reason: 'not-carrying' });
  });

  it('dropping the carried doll hides it again; dropping an owned doll is refused', () => {
    const s = createKrampusState();
    expect(markKrampusHidden(s, 'u1')).toEqual({ ok: false, reason: 'already-hidden' });
    markKrampusCarried(s, 'u1');
    expect(markKrampusHidden(s, 'u1')).toEqual({ ok: true });
    expect(getKrampusStatus(s, 'u1')).toBe('hidden');
    markKrampusCarried(s, 'u1');
    markKrampusOwned(s, 'u1');
    expect(markKrampusHidden(s, 'u1')).toEqual({ ok: false, reason: 'already-owned' });
  });

  it('one player\'s doll does not affect another\'s', () => {
    const s = createKrampusState();
    markKrampusCarried(s, 'u1');
    markKrampusOwned(s, 'u1');
    expect(getKrampusStatus(s, 'u2')).toBe('hidden');
    expect(markKrampusCarried(s, 'u2')).toEqual({ ok: true });
  });

  it('serialize / parse round-trip, and invalid wire data is dropped', () => {
    const s = createKrampusState();
    markKrampusCarried(s, 'u1');
    markKrampusCarried(s, 'u2');
    markKrampusOwned(s, 'u2');
    expect(serializeKrampusState(s)).toEqual({ u1: 'carried', u2: 'owned' });
    expect(parseKrampusState({ u1: 'owned', u2: 'bogus', u3: 'carried' }))
      .toEqual({ u1: 'owned', u3: 'carried' });
    expect(parseKrampusState(null)).toEqual({});
    expect(parseKrampusState('nope')).toEqual({});
  });

  it('status validation: only hidden / carried / owned', () => {
    expect(isKrampusStatus('carried')).toBe(true);
    expect(isKrampusStatus('owned')).toBe(true);
    expect(isKrampusStatus('bogus')).toBe(false);
    expect(parseKrampusStatus('bogus')).toBe('hidden');
    expect(parseKrampusStatus(undefined)).toBe('hidden');
  });
});

describe('pending-buy marker (reload-mid-purchase)', () => {
  it('round-trips through localStorage', () => {
    expect(loadKrampusPending()).toEqual({});
    saveKrampusPending({ shared: true });
    expect(loadKrampusPending()).toEqual({ shared: true });
    saveKrampusPending({});
    expect(loadKrampusPending()).toEqual({});
  });

  it('bad stored JSON reads as empty', () => {
    storage.setItem('sidequest-krampus-pending', 'not json{');
    expect(loadKrampusPending()).toEqual({});
  });
});

describe('finding — multi-click search, no coins for finding', () => {
  it('1–2 taps count silently, the 3rd sends the find to the server', () => {
    const { scene, emitted } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    expect(sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y))
      .toMatchObject({ ok: true, tapped: true, remaining: KRAMPUS_SEARCH_CLICKS - 1 });
    expect(sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y))
      .toMatchObject({ ok: true, tapped: true, remaining: 1 });
    expect(emitted.filter(([ev]) => ev === 'krampus_find')).toHaveLength(0);
    const third = sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
    expect(third).toMatchObject({ ok: true, finding: true });
    expect(emitted.filter(([ev]) => ev === 'krampus_find')).toHaveLength(1);
    sys.destroy();
  });

  it('a single stray click does not find it', () => {
    const { scene, emitted } = fakeScene();
    const sys = makeSystem(scene, fakeWallet(100));
    expect(sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y))
      .toMatchObject({ ok: true, tapped: true });
    expect(emitted.filter(([ev]) => ev === 'krampus_find')).toHaveLength(0);
    expect(getItem(KRAMPUS_DOLL_ITEM_ID)).toBeNull();
    sys.destroy();
  });

  it('a click elsewhere in the bookstore does not count', () => {
    const { scene, emitted } = fakeScene();
    const sys = makeSystem(scene, fakeWallet(100));
    expect(sys.searchTapAt(100, 100)).toMatchObject({ ok: false, reason: 'no-spot' });
    expect(sys.searchTapAt(1200, 400)).toMatchObject({ ok: false, reason: 'no-spot' });
    // Even inside the toy section, away from the spot: not a find.
    expect(sys.searchTapAt(300, 600)).toMatchObject({ ok: false, reason: 'no-spot' });
    expect(emitted.filter(([ev]) => ev === 'krampus_find')).toHaveLength(0);
    sys.destroy();
  });

  it('the player must stand within reach of the spot', () => {
    const { scene } = fakeScene();
    const sys = makeSystem(scene, fakeWallet(100));
    scene.player.gx = 1000;
    scene.player.gy = 100;
    expect(sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y))
      .toMatchObject({ ok: false, reason: 'too-far' });
    scene.player.gx = KRAMPUS_HIDE_SPOT.x + KRAMPUS_SEARCH_RANGE;
    scene.player.gy = KRAMPUS_HIDE_SPOT.y;
    expect(sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y))
      .toMatchObject({ ok: true, tapped: true });
    sys.destroy();
  });

  it('finding it pays NOTHING — no coins earned, no celebration', () => {
    const { scene, notices } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    findDoll(sys);
    expect(wallet.balance()).toBe(100);
    expect(wallet.calls.earn).toHaveLength(0);
    expect(wallet.calls.spend).toHaveLength(0);
    expect(notices.join(' ')).toContain('You found the Krampus doll');
    expect(notices.join(' ')).not.toMatch(/quest complete|badge/i);
    sys.destroy();
  });

  it('the find puts the CARRIED doll in the pocket', () => {
    const { scene } = fakeScene();
    const sys = makeSystem(scene, fakeWallet(100));
    expect(getItem(KRAMPUS_DOLL_ITEM_ID)).toBeNull();
    findDoll(sys);
    const doll = getItem(KRAMPUS_DOLL_ITEM_ID);
    expect(doll).not.toBeNull();
    expect(doll.type).toBe('krampus-doll');
    expect(doll.krampusStatus).toBe('carried');
    sys.destroy();
  });

  it('a second find attempt by the same player pays nothing and finds nothing', () => {
    const { scene, emitted } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    findDoll(sys);
    sys.applyState({ status: 'owned' });
    emitted.length = 0;
    sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
    sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
    const third = sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
    expect(third).toMatchObject({ ok: false, reason: 'already-owned' });
    expect(emitted.filter(([ev]) => ev === 'krampus_find')).toHaveLength(0);
    expect(wallet.balance()).toBe(100);
    sys.destroy();
  });

  it('while carrying, a new search is refused (already carrying)', () => {
    const { scene, emitted } = fakeScene();
    const sys = makeSystem(scene, fakeWallet(100));
    findDoll(sys);
    emitted.length = 0;
    sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
    sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
    const third = sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
    expect(third).toMatchObject({ ok: false, reason: 'already-carrying' });
    expect(emitted.filter(([ev]) => ev === 'krampus_find')).toHaveLength(0);
    sys.destroy();
  });

  it('offline, the find refuses — no local fallback for a one-of-a-kind find', () => {
    const { scene, emitted } = fakeScene();
    const sys = makeSystem(scene, fakeWallet(100));
    scene.socket.connected = false;
    sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
    sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
    const third = sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
    expect(third).toMatchObject({ ok: false, reason: 'offline' });
    expect(emitted.filter(([ev]) => ev === 'krampus_find')).toHaveLength(0);
    sys.destroy();
  });

  it('a full pocket refuses the find (taps stay counted)', () => {
    const { scene, emitted } = fakeScene();
    const sys = makeSystem(scene, fakeWallet(100));
    // Fill the pocket: 3 slots, no bag. Three different items,
    // one slot each.
    expect(addItem({ id: 'f1', type: ITEM_TYPES.FOOD, breadKind: 'roll' }).ok).toBe(true);
    expect(addItem({ id: 'f2', type: ITEM_TYPES.FLYER }).ok).toBe(true);
    expect(addItem({ id: 'f3', type: ITEM_TYPES.NOTE }).ok).toBe(true);
    sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
    sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
    const third = sys.searchTapAt(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y);
    expect(third).toMatchObject({ ok: false, reason: 'inventory-full' });
    expect(emitted.filter(([ev]) => ev === 'krampus_find')).toHaveLength(0);
    expect(getItem(KRAMPUS_DOLL_ITEM_ID)).toBeNull();
    sys.destroy();
  });
});

describe('buying — 50 coins at the register, only while carrying', () => {
  function nearRegister(sys, scene) {
    scene.player.gx = 250;
    scene.player.gy = 647;
    expect(sys.nearestRegister()).not.toBeNull();
  }

  it('buying charges exactly 50 coins and only with 50+ coins', () => {
    const { scene, emitted } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    findDoll(sys);
    nearRegister(sys, scene);
    const res = sys.attemptBuy();
    expect(res).toMatchObject({ ok: true, buying: true });
    expect(wallet.balance()).toBe(50);
    expect(wallet.calls.spend).toEqual([KRAMPUS_PRICE_COINS]);
    expect(emitted.filter(([ev]) => ev === 'krampus_buy')).toHaveLength(1);
    // The server confirms: the doll flips to OWNED, no second spend.
    sys.applyState({ status: 'owned' });
    expect(wallet.balance()).toBe(50);
    expect(wallet.calls.spend).toEqual([KRAMPUS_PRICE_COINS]);
    expect(getItem(KRAMPUS_DOLL_ITEM_ID).krampusStatus).toBe('owned');
    sys.destroy();
  });

  it('with fewer than 50 coins the register refuses and the player keeps the doll', () => {
    const { scene, emitted, notices } = fakeScene();
    const wallet = fakeWallet(30);
    const sys = makeSystem(scene, wallet);
    findDoll(sys);
    nearRegister(sys, scene);
    const res = sys.attemptBuy();
    expect(res).toMatchObject({ ok: false, reason: 'not-enough-coins', coins: 30 });
    expect(wallet.balance()).toBe(30);
    expect(wallet.calls.spend).toHaveLength(0);
    expect(emitted.filter(([ev]) => ev === 'krampus_buy')).toHaveLength(0);
    expect(sys.isCarrying).toBe(true);
    expect(getItem(KRAMPUS_DOLL_ITEM_ID).krampusStatus).toBe('carried');
    void notices;
    sys.destroy();
  });

  it('a server refusal refunds the 50 coins', () => {
    const { scene } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    findDoll(sys);
    scene.player.gx = 250;
    scene.player.gy = 647;
    expect(sys.attemptBuy()).toMatchObject({ ok: true, buying: true });
    expect(wallet.balance()).toBe(50);
    sys.onBuyResult({ ok: false, reason: 'not-carrying' });
    expect(wallet.balance()).toBe(100);
    expect(wallet.calls.earn).toEqual([KRAMPUS_PRICE_COINS]);
    expect(sys.isCarrying).toBe(true);
    sys.destroy();
  });

  it('after purchase the doll cannot be bought again', () => {
    const { scene, emitted } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    findDoll(sys);
    scene.player.gx = 250;
    scene.player.gy = 647;
    sys.attemptBuy();
    sys.applyState({ status: 'owned' });
    emitted.length = 0;
    expect(sys.attemptBuy()).toMatchObject({ ok: false, reason: 'not-carrying' });
    expect(emitted.filter(([ev]) => ev === 'krampus_buy')).toHaveLength(0);
    expect(wallet.balance()).toBe(50);
    sys.destroy();
  });

  it('the doll can only be bought at the register while carrying it', () => {
    const { scene, emitted } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    // Not carrying yet: no buy, wherever you stand.
    scene.player.gx = 250;
    scene.player.gy = 647;
    expect(sys.attemptBuy()).toMatchObject({ ok: false, reason: 'not-carrying' });
    // Walk back to the toy section and find it first.
    scene.player.gx = KRAMPUS_HIDE_SPOT.x;
    scene.player.gy = KRAMPUS_HIDE_SPOT.y;
    findDoll(sys);
    // Carrying, but standing by the toy section, not the register.
    expect(sys.attemptBuy()).toMatchObject({ ok: false, reason: 'not-near-register' });
    expect(emitted.filter(([ev]) => ev === 'krampus_buy')).toHaveLength(0);
    sys.destroy();
  });

  it('clicking the Check Out counter buys it; clicking elsewhere does not', () => {
    const { scene, emitted } = fakeScene();
    const wallet = fakeWallet(100);
    const sys = makeSystem(scene, wallet);
    findDoll(sys);
    scene.player.gx = 250;
    scene.player.gy = 647;
    expect(sys.registerTapAt(800, 400)).toMatchObject({ ok: false, reason: 'no-spot' });
    expect(sys.registerTapAt(150, 647)).toMatchObject({ ok: true, buying: true });
    expect(wallet.balance()).toBe(50);
    expect(emitted.filter(([ev]) => ev === 'krampus_buy')).toHaveLength(1);
    sys.destroy();
  });

  it('the register prompt only appears while carrying and near the counter', () => {
    const { scene } = fakeScene();
    const sys = makeSystem(scene, fakeWallet(100));
    scene.player.gx = 250;
    scene.player.gy = 647;
    expect(sys.nearestRegister()).toBeNull(); // not carrying yet
    // Walk back to the toy section and find it first.
    scene.player.gx = KRAMPUS_HIDE_SPOT.x;
    scene.player.gy = KRAMPUS_HIDE_SPOT.y;
    findDoll(sys);
    scene.player.gx = 250;
    scene.player.gy = 647;
    expect(sys.nearestRegister()).not.toBeNull();
    expect(sys.nearestRegister().rect).toEqual(KRAMPUS_REGISTER_RECT);
    scene.player.gx = 1000;
    scene.player.gy = 100;
    expect(sys.nearestRegister()).toBeNull(); // too far from the counter
    sys.destroy();
  });
});

describe('dropping — the carried doll goes back to the toy section', () => {
  it('dropping the carried doll removes it from the pocket and it is findable again', () => {
    const { scene, emitted } = fakeScene();
    const sys = makeSystem(scene, fakeWallet(100));
    findDoll(sys);
    expect(getItem(KRAMPUS_DOLL_ITEM_ID)).not.toBeNull();
    const res = sys.dropCarried();
    expect(res).toMatchObject({ ok: true, krampusDropped: true });
    expect(getItem(KRAMPUS_DOLL_ITEM_ID)).toBeNull();
    expect(emitted.filter(([ev]) => ev === 'krampus_drop')).toHaveLength(1);
    sys.applyState({ status: 'hidden' });
    // Findable again: three taps, a new find.
    const again = tapThrice(sys);
    expect(again).toMatchObject({ ok: true, finding: true });
    sys.destroy();
  });

  it('the owned doll cannot be dropped', () => {
    const { scene, emitted } = fakeScene();
    const sys = makeSystem(scene, fakeWallet(100));
    findDoll(sys);
    scene.player.gx = 250;
    scene.player.gy = 647;
    sys.attemptBuy();
    sys.applyState({ status: 'owned' });
    emitted.length = 0;
    expect(sys.dropCarried()).toMatchObject({ ok: false, reason: 'krampus-owned-no-drop' });
    expect(getItem(KRAMPUS_DOLL_ITEM_ID)).not.toBeNull();
    expect(emitted.filter(([ev]) => ev === 'krampus_drop')).toHaveLength(0);
    sys.destroy();
  });
});

describe('pocket reconcile — the server state wins', () => {
  it('a server "carried" re-grants a doll the pocket lost (new device)', () => {
    const { scene } = fakeScene();
    const sys = makeSystem(scene, fakeWallet(100));
    expect(getItem(KRAMPUS_DOLL_ITEM_ID)).toBeNull();
    sys.applyState({ status: 'carried' });
    const doll = getItem(KRAMPUS_DOLL_ITEM_ID);
    expect(doll).not.toBeNull();
    expect(doll.krampusStatus).toBe('carried');
    sys.destroy();
  });

  it('a server "owned" flips a carried pocket doll to owned', () => {
    const { scene } = fakeScene();
    const sys = makeSystem(scene, fakeWallet(100));
    findDoll(sys);
    expect(getItem(KRAMPUS_DOLL_ITEM_ID).krampusStatus).toBe('carried');
    sys.applyState({ status: 'owned' });
    expect(getItem(KRAMPUS_DOLL_ITEM_ID).krampusStatus).toBe('owned');
    sys.destroy();
  });

  it('a server "hidden" removes a stale pocket doll', () => {
    const { scene } = fakeScene();
    const sys = makeSystem(scene, fakeWallet(100));
    findDoll(sys);
    expect(getItem(KRAMPUS_DOLL_ITEM_ID)).not.toBeNull();
    sys.applyState({ status: 'hidden' });
    expect(getItem(KRAMPUS_DOLL_ITEM_ID)).toBeNull();
    sys.destroy();
  });
});

describe('persistence — server/krampusPersist.js (mock pool)', () => {
  function mockPool(rows = [], rowCount = 1) {
    const calls = [];
    return {
      calls,
      query: async (text, params) => {
        calls.push([text, params]);
        return { rows, rowCount };
      },
    };
  }

  it('the table SQL creates krampus_doll_state keyed by player', () => {
    expect(KRAMPUS_DOLL_TABLE_SQL).toContain('krampus_doll_state');
    expect(KRAMPUS_DOLL_TABLE_SQL).toContain('player_id TEXT PRIMARY KEY');
    expect(KRAMPUS_DOLL_TABLE_SQL).toContain('status TEXT NOT NULL');
  });

  it('saving "carried" upserts the row; saving "owned" overwrites it', async () => {
    const pool = mockPool();
    expect(await saveKrampusStatus(pool, 'u1', 'carried')).toBe(true);
    expect(pool.calls).toHaveLength(1);
    expect(pool.calls[0][0]).toMatch(/INSERT INTO krampus_doll_state/);
    expect(pool.calls[0][0]).toMatch(/ON CONFLICT \(player_id\)/);
    expect(pool.calls[0][1]).toEqual(['u1', 'carried']);
    pool.calls.length = 0;
    expect(await saveKrampusStatus(pool, 'u1', 'owned')).toBe(true);
    expect(pool.calls[0][1]).toEqual(['u1', 'owned']);
  });

  it('saving "hidden" deletes the row (the doll is back in the toy section)', async () => {
    const pool = mockPool([], 1);
    expect(await saveKrampusStatus(pool, 'u1', 'hidden')).toBe(1);
    expect(pool.calls[0][0]).toMatch(/DELETE FROM krampus_doll_state/);
    expect(pool.calls[0][1]).toEqual(['u1']);
  });

  it('loading returns the stored status, or null when there is no row', async () => {
    expect(await loadKrampusStatus(mockPool([{ status: 'owned' }]), 'u1')).toBe('owned');
    expect(await loadKrampusStatus(mockPool([{ status: 'carried' }]), 'u1')).toBe('carried');
    expect(await loadKrampusStatus(mockPool([]), 'u1')).toBeNull();
    expect(await loadKrampusStatus(mockPool([{ status: 'bogus' }]), 'u1')).toBeNull();
  });

  it('clearing deletes the row and returns the row count', async () => {
    const pool = mockPool([], 1);
    expect(await clearKrampusStatus(pool, 'u1')).toBe(1);
    expect(pool.calls[0][0]).toMatch(/DELETE FROM krampus_doll_state/);
  });

  it('without a pool every helper is a no-op', async () => {
    expect(await saveKrampusStatus(null, 'u1', 'carried')).toBe(false);
    expect(await loadKrampusStatus(null, 'u1')).toBeNull();
    expect(await clearKrampusStatus(null, 'u1')).toBe(0);
  });
});

describe('marker', () => {
  it('the v1 marker is in the pure module, the system, and the persist helper', async () => {
    expect(KRAMPUS_MARKER).toBe('sq-krampus-doll-v1');
    const fs = await import('node:fs');
    const sysSrc = fs.readFileSync(new URL('../src/village/KrampusDollSystem.js', import.meta.url), 'utf8');
    expect(sysSrc).toContain('sq-krampus-doll-v1');
    const persistSrc = fs.readFileSync(new URL('../server/krampusPersist.js', import.meta.url), 'utf8');
    expect(persistSrc).toContain('sq-krampus-doll-v1');
  });

  it('the v1.2 marker is in the pure module and the system (v1/v1.1 markers kept)', async () => {
    const fs = await import('node:fs');
    const stateSrc = fs.readFileSync(new URL('../src/village/krampusState.js', import.meta.url), 'utf8');
    expect(stateSrc).toContain('sq-krampus-doll-v1.2');
    expect(stateSrc).toContain('sq-krampus-doll-v1');
    expect(stateSrc).toContain('sq-krampus-doll-v1.1');
    const sysSrc = fs.readFileSync(new URL('../src/village/KrampusDollSystem.js', import.meta.url), 'utf8');
    expect(sysSrc).toContain('sq-krampus-doll-v1.2');
    expect(sysSrc).toContain('sq-krampus-doll-v1');
    const testSrc = fs.readFileSync(new URL('./krampusDoll.test.js', import.meta.url), 'utf8');
    expect(testSrc).toContain('sq-krampus-doll-v1.2');
  });
});
