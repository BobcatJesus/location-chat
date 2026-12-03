// bnCafe.test.js — Barnes & Noble Cafe v1 (`sq-barnes-noble-cafe-v1`).
//
// A cafe inside Barnes & Noble (the bookstore room,
// osm-2180297848): a coffee counter where you buy coffee, hot
// cocoa, or iced coffee for 2 coins each — the same drinks and
// price as the Agora bar. A plain shop purchase (a coin sink):
// no quest, no badge, no pocket item.
//
// Two things this test pins down:
//   1. PLACEMENT (the Krampus lesson). The B&N room boundary is
//      the real building footprint (OSM way 207778027), and the
//      v1 Krampus hiding spot and the Check Out counter were both
//      placed OUTSIDE it and were unreachable — two fix kits to
//      repair. The cafe counter is placed INSIDE it, proven by
//      grid scan against BOTH boundaries the room can have (the
//      real footprint + the radius-fallback ellipse, pinned as
//      data below, copied from tests/krampusDoll.test.js): the
//      counter corners are inside both with margin, the
//      interaction point is walkable under both, and the point is
//      within the 110px order range of the counter. The counter
//      is (990,400,170,55) and the point is (1075,495) — the open
//      floor east of the escalators, next to the Group Work
//      tables (which read as cafe seating).
//      Barrier Extension (`sq-barnes-noble-barrier-v1`): the room
//      boundary for B&N is now the EXTENDED polygon (bnBarrier.js),
//      a superset of the real footprint in the southwest and
//      identical in the east, so the cafe — east side, untouched
//      by the extension — is inside the current boundary too
//      (pinned in tests/bnBarrier.test.js). The old-footprint
//      assertions below still hold and still prove the placement
//      against the original boundary.
//   2. THE COIN FLOW. Buying costs exactly 2 coins and only when
//      the player has 2+ coins; fewer than 2 refuses with the
//      balance and nothing is spent; the purchase goes through
//      the server-side coin path (the existing `buy_drink` event,
//      the bar-drink pattern — the server does not hold coin
//      balances; coins live client-side, the same trust boundary
//      as the Agora coffee). The system owns the transaction
//      (balance + spend + emit); the scene only presents the
//      drink (onBnDrinkBought), so a panel retry can never
//      double-charge.
//
// The scene wiring (E key / click / interact button opening the
// panel, the panel itself) is verified by the Vite build + code
// read: VillageScene imports Phaser, which touches the DOM at
// import time and cannot run in vitest.

import { describe, expect, it, beforeEach } from 'vitest';
import { BnCafeSystem } from '../src/village/BnCafeSystem.js';
import {
  BN_CAFE_MARKER,
  BN_CAFE_ROOM_ID,
  BN_CAFE_COUNTER_RECT,
  BN_CAFE_POINT,
  BN_CAFE_RANGE,
  BN_CAFE_CLICK_PAD,
  BN_CAFE_PRICE_COINS,
  BN_CAFE_DRINKS,
  BN_CAFE_DRINK_KIND_IDS,
  isBnCafeDrink,
  distanceToRect,
  distanceToCafePoint,
  isNearCafePoint,
  isNearCafe,
  isClickOnCafe,
  isClickOnCafeCounter,
  isClickOnCafePoint,
} from '../src/village/bnCafeState.js';
import { TEMP_DRINK_KINDS } from '../src/village/temperature.js';
import {
  KRAMPUS_ROOM_ID,
  KRAMPUS_REGISTER_RECT,
  KRAMPUS_HIDE_SPOT,
} from '../src/village/krampusState.js';
import { bookstore } from '../src/village/layouts/bookstore.js';

// Chainable stand-in for a Phaser GameObject: every draw call used
// by _drawCounter returns itself.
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
  const emitted = [];
  const drank = [];
  const scene = {
    roomId: KRAMPUS_ROOM_ID,
    roomName: 'Barnes & Noble',
    currentFloor: 0,
    socket: { connected: true, emit: (ev, data) => emitted.push([ev, data]) },
    player: { gx: BN_CAFE_POINT.x, gy: BN_CAFE_POINT.y },
    isRoomJoined: () => true,
    onBnDrinkBought: (kind) => drank.push(kind),
    add: {
      graphics: () => chainable(),
      text: () => chainable(),
      container: () => chainable(),
    },
    ...overrides,
  };
  return { scene, emitted, drank };
}

function makeSystem(scene, wallet) {
  const sys = new BnCafeSystem(scene);
  sys.wallet = wallet;
  sys.refresh(); // draws the counter in B&N, clears elsewhere
  return sys;
}

describe('constants', () => {
  it('has the kit marker and the decided values', () => {
    expect(BN_CAFE_MARKER).toBe('sq-barnes-noble-cafe-v1');
    expect(BN_CAFE_ROOM_ID).toBe('osm-2180297848');
    expect(BN_CAFE_PRICE_COINS).toBe(2);
    expect(BN_CAFE_RANGE).toBe(110);
    expect(BN_CAFE_CLICK_PAD).toBe(30);
    expect(BN_CAFE_COUNTER_RECT).toEqual({ x: 990, y: 400, w: 170, h: 55 });
    expect(BN_CAFE_POINT).toEqual({ x: 1075, y: 495 });
  });

  it('sells coffee, cocoa, and iced coffee, 2 coins each', () => {
    expect(BN_CAFE_DRINK_KIND_IDS).toEqual(['coffee', 'cocoa', 'iced-coffee']);
    expect(BN_CAFE_DRINKS).toHaveLength(3);
    for (const d of BN_CAFE_DRINKS) {
      expect(d.price).toBe(2);
      expect(isBnCafeDrink(d.kind)).toBe(true);
    }
    expect(BN_CAFE_DRINKS[0]).toMatchObject({ kind: 'coffee', label: 'Fresh coffee', temp: 'warm' });
    // Cocoa / iced coffee are the Temperature System drinks, the
    // same definitions as the Agora bar — not a second copy.
    expect(BN_CAFE_DRINKS[1]).toMatchObject(TEMP_DRINK_KINDS.cocoa);
    expect(BN_CAFE_DRINKS[2]).toMatchObject(TEMP_DRINK_KINDS['iced-coffee']);
    expect(isBnCafeDrink('beer')).toBe(false);
    expect(isBnCafeDrink('tea')).toBe(false);
  });

  it('the counter point is 40px south of the counter — inside the 110px order range', () => {
    expect(distanceToRect(BN_CAFE_POINT.x, BN_CAFE_POINT.y, BN_CAFE_COUNTER_RECT)).toBe(40);
    expect(distanceToCafePoint(BN_CAFE_POINT.x, BN_CAFE_POINT.y)).toBe(0);
    expect(isNearCafePoint(BN_CAFE_POINT.x, BN_CAFE_POINT.y)).toBe(true);
    expect(isNearCafe(BN_CAFE_POINT.x, BN_CAFE_POINT.y)).toBe(true);
    // 150px away is out of range (the hiding spot is 552px away,
    // so standing there cannot order).
    expect(isNearCafePoint(BN_CAFE_POINT.x + 150, BN_CAFE_POINT.y)).toBe(false);
  });

  it('clicks land on the counter and the point, not elsewhere', () => {
    const c = { x: BN_CAFE_COUNTER_RECT.x + BN_CAFE_COUNTER_RECT.w / 2, y: BN_CAFE_COUNTER_RECT.y + BN_CAFE_COUNTER_RECT.h / 2 };
    expect(isClickOnCafeCounter(c.x, c.y)).toBe(true);
    expect(isClickOnCafe(c.x, c.y)).toBe(true);
    expect(isClickOnCafePoint(BN_CAFE_POINT.x, BN_CAFE_POINT.y)).toBe(true);
    expect(isClickOnCafe(BN_CAFE_POINT.x, BN_CAFE_POINT.y)).toBe(true);
    // A click on the far side of the room is not the cafe.
    expect(isClickOnCafe(200, 200)).toBe(false);
    expect(isClickOnCafeCounter(200, 200)).toBe(false);
  });
});

describe('cafe counter placement (the Krampus-lesson regression)', () => {
  // The B&N room boundary is the real building footprint, and its
  // southwest edge cuts off the whole Children's-shelf area — the
  // v1 Krampus spot was 134px outside it with no walkable tile in
  // range. These polygons pin that boundary as data, so the cafe
  // can never silently drift back outside it:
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
  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  }
  function counterCorners() {
    const r = BN_CAFE_COUNTER_RECT;
    return [
      { x: r.x, y: r.y }, { x: r.x + r.w, y: r.y },
      { x: r.x, y: r.y + r.h }, { x: r.x + r.w, y: r.y + r.h },
    ];
  }

  it('every counter corner is inside the real footprint with room to spare', () => {
    for (const c of counterCorners()) {
      expect(pointInPolygon(c.x, c.y, REAL_BN_FOOTPRINT)).toBe(true);
      // 112px of margin at the tightest corner — well past the
      // 18px movement-step margin.
      expect(distanceToPolygonEdge(c.x, c.y, REAL_BN_FOOTPRINT)).toBeGreaterThanOrEqual(20);
    }
  });

  it('every counter corner is inside the radius-fallback ellipse too', () => {
    for (const c of counterCorners()) {
      expect(pointInPolygon(c.x, c.y, FALLBACK_ELLIPSE)).toBe(true);
      // 49px of margin at the tightest corner.
      expect(distanceToPolygonEdge(c.x, c.y, FALLBACK_ELLIPSE)).toBeGreaterThanOrEqual(20);
    }
  });

  it('the interaction point is walkable under BOTH boundaries', () => {
    // 206px of margin under the real footprint, 131px under the
    // fallback — the player can stand right at the point.
    expect(isWalkable(BN_CAFE_POINT.x, BN_CAFE_POINT.y, REAL_BN_FOOTPRINT)).toBe(true);
    expect(isWalkable(BN_CAFE_POINT.x, BN_CAFE_POINT.y, FALLBACK_ELLIPSE)).toBe(true);
    expect(distanceToPolygonEdge(BN_CAFE_POINT.x, BN_CAFE_POINT.y, REAL_BN_FOOTPRINT)).toBeGreaterThanOrEqual(100);
    expect(distanceToPolygonEdge(BN_CAFE_POINT.x, BN_CAFE_POINT.y, FALLBACK_ELLIPSE)).toBeGreaterThanOrEqual(100);
  });

  it('the point is not on an escalator (standing there would flip floors)', () => {
    const escs = bookstore.floors[0].zones.filter((z) => z.type && z.type.startsWith('escalator'));
    expect(escs.length).toBeGreaterThan(0);
    for (const e of escs) {
      expect(distanceToRect(BN_CAFE_POINT.x, BN_CAFE_POINT.y, e)).toBeGreaterThanOrEqual(18);
    }
  });

  it('the counter does not overlap any floor-1 zone', () => {
    // The room-boundary wall (0,0,1600,900) is not a real obstacle.
    const obstacles = bookstore.floors[0].zones.filter((z) => z && z.type !== 'wall' && z.type !== 'wall_polygon');
    for (const z of obstacles) {
      expect(rectsOverlap(BN_CAFE_COUNTER_RECT, z)).toBe(false);
    }
  });

  it('the counter is not a layout solid — no floor-1 zone is a cafe counter', () => {
    // The counter is drawn by the system, not the layout (the
    // bookstore layout is shared by every bookshop, and the cafe
    // is Barnes & Noble only). If a cafe_counter zone ever lands
    // in the layout, this fails and the placement must be
    // re-checked against it.
    expect(bookstore.floors[0].zones.some((z) => z.type === 'cafe_counter')).toBe(false);
  });

  it('the cafe stays clear of the Krampus doll (no two features fight over one spot)', () => {
    // ~844px from the Check Out counter rect, ~640px from the
    // hiding spot. (Barrier Extension: the v1.2 register
    // interaction point is gone — the separation is measured
    // from the real counter now.)
    expect(distanceToRect(BN_CAFE_POINT.x, BN_CAFE_POINT.y, KRAMPUS_REGISTER_RECT))
      .toBeGreaterThanOrEqual(200);
    expect(Math.hypot(BN_CAFE_POINT.x - KRAMPUS_HIDE_SPOT.x, BN_CAFE_POINT.y - KRAMPUS_HIDE_SPOT.y))
      .toBeGreaterThanOrEqual(150);
    expect(distanceToRect(BN_CAFE_POINT.x, BN_CAFE_POINT.y, KRAMPUS_REGISTER_RECT))
      .toBeGreaterThan(BN_CAFE_RANGE);
  });
});

describe('room gate (Barnes & Noble only)', () => {
  let sys;
  let wallet;
  let scene;
  let emitted;
  let drank;

  beforeEach(() => {
    wallet = fakeWallet(10);
    ({ scene, emitted, drank } = fakeScene());
    sys = makeSystem(scene, wallet);
  });

  it('the cafe is open in Barnes & Noble, floor 1', () => {
    expect(sys.enabled).toBe(true);
    expect(sys.nearestCafe()).toEqual({ label: 'Café' });
    // The counter is drawn.
    expect(sys._entities.length).toBeGreaterThan(0);
  });

  it('the cafe is closed in the Agora', () => {
    scene.roomId = 'agora-houston';
    scene.roomName = 'Agora';
    sys.refresh();
    expect(sys.enabled).toBe(false);
    expect(sys.nearestCafe()).toBeNull();
    expect(sys.cafeTapAt(BN_CAFE_POINT.x, BN_CAFE_POINT.y)).toMatchObject({ ok: false, reason: 'not-available' });
    expect(sys._entities.length).toBe(0);
  });

  it('the cafe is closed in a park', () => {
    scene.roomId = 'shepherd-park';
    scene.roomName = 'Shepherd Park';
    sys.refresh();
    expect(sys.enabled).toBe(false);
    expect(sys.nearestCafe()).toBeNull();
    expect(sys._entities.length).toBe(0);
  });

  it('the cafe is closed in another bookshop (the bookstore layout is shared)', () => {
    scene.roomId = 'osm-9999999999';
    scene.roomName = 'Some Other Bookstore';
    sys.refresh();
    expect(sys.enabled).toBe(false);
    expect(sys.nearestCafe()).toBeNull();
    expect(sys._entities.length).toBe(0);
  });

  it('the cafe is closed upstairs in Barnes & Noble', () => {
    scene.currentFloor = 1;
    sys.refresh();
    expect(sys.enabled).toBe(false);
    expect(sys.nearestCafe()).toBeNull();
    expect(sys._entities.length).toBe(0);
  });

  it('the cafe also opens by name when the room id is not the B&N node', () => {
    scene.roomId = 'osm-1234567890';
    scene.roomName = 'Barnes & Noble';
    sys.refresh();
    expect(sys.enabled).toBe(true);
    expect(sys.nearestCafe()).toEqual({ label: 'Café' });
  });

  it('buying is refused outside Barnes & Noble', () => {
    scene.roomId = 'agora-houston';
    scene.roomName = 'Agora';
    sys.refresh();
    expect(sys.buyDrink('coffee')).toMatchObject({ ok: false, reason: 'not-available' });
    expect(wallet.balance()).toBe(10);
    expect(emitted).toHaveLength(0);
  });
});

describe('buying a drink', () => {
  let sys;
  let wallet;
  let scene;
  let emitted;
  let drank;

  beforeEach(() => {
    wallet = fakeWallet(10);
    ({ scene, emitted, drank } = fakeScene());
    sys = makeSystem(scene, wallet);
  });

  it('coffee costs exactly 2 coins, goes through buy_drink, and presents the drink', () => {
    const res = sys.buyDrink('coffee');
    expect(res).toEqual({ ok: true });
    expect(wallet.balance()).toBe(8);
    expect(wallet.calls.spend).toEqual([2]);
    // Persistence v1 (`sq-persistence-coins-quests-badges-pocket-v1`):
    // buy_drink carries the kind + purchaseId so
    // the server can charge the 2 coins once (ledger key
    // `drink:<purchaseId>`); the local spend is only the mirror.
    expect(emitted).toEqual([['buy_drink', { roomId: KRAMPUS_ROOM_ID, kind: 'coffee', purchaseId: expect.any(String) }]]);
    expect(drank).toEqual(['coffee']);
  });

  it('cocoa and iced coffee each cost exactly 2 coins too', () => {
    expect(sys.buyDrink('cocoa')).toEqual({ ok: true });
    expect(wallet.balance()).toBe(8);
    expect(wallet.calls.spend).toEqual([2]);
    expect(emitted).toEqual([['buy_drink', { roomId: KRAMPUS_ROOM_ID, kind: 'cocoa', purchaseId: expect.any(String) }]]);
    expect(drank).toEqual(['cocoa']);
  });

  it('iced coffee costs exactly 2 coins', () => {
    expect(sys.buyDrink('iced-coffee')).toEqual({ ok: true });
    expect(wallet.balance()).toBe(8);
    expect(wallet.calls.spend).toEqual([2]);
    expect(drank).toEqual(['iced-coffee']);
  });

  it('fewer than 2 coins refuses with the balance and nothing is spent', () => {
    wallet = fakeWallet(1);
    sys = makeSystem(scene, wallet);
    const res = sys.buyDrink('coffee');
    expect(res).toEqual({ ok: false, reason: 'not-enough-coins', coins: 1 });
    expect(wallet.balance()).toBe(1);
    expect(wallet.calls.spend).toEqual([]);
    expect(emitted).toHaveLength(0);
    expect(drank).toHaveLength(0);
  });

  it('0 coins refuses with the balance', () => {
    wallet = fakeWallet(0);
    sys = makeSystem(scene, wallet);
    const res = sys.buyDrink('cocoa');
    expect(res).toEqual({ ok: false, reason: 'not-enough-coins', coins: 0 });
    expect(wallet.balance()).toBe(0);
    expect(emitted).toHaveLength(0);
  });

  it('exactly 2 coins buys the drink and leaves 0', () => {
    wallet = fakeWallet(2);
    sys = makeSystem(scene, wallet);
    expect(sys.buyDrink('coffee')).toEqual({ ok: true });
    expect(wallet.balance()).toBe(0);
  });

  it('a second buy inside the cooldown is refused and costs nothing', () => {
    expect(sys.buyDrink('coffee')).toEqual({ ok: true });
    expect(sys.buyDrink('coffee')).toMatchObject({ ok: false, reason: 'cooldown' });
    expect(wallet.balance()).toBe(8);
    expect(wallet.calls.spend).toEqual([2]);
    expect(emitted).toHaveLength(1);
  });

  it('an unknown kind is refused and costs nothing', () => {
    expect(sys.buyDrink('beer')).toMatchObject({ ok: false, reason: 'bad-kind' });
    expect(sys.buyDrink('tea')).toMatchObject({ ok: false, reason: 'bad-kind' });
    expect(wallet.balance()).toBe(10);
    expect(emitted).toHaveLength(0);
  });

  it('offline refuses and costs nothing', () => {
    scene.socket.connected = false;
    expect(sys.buyDrink('coffee')).toMatchObject({ ok: false, reason: 'offline' });
    expect(wallet.balance()).toBe(10);
    expect(emitted).toHaveLength(0);
  });

  it('not yet joined refuses and costs nothing', () => {
    scene.isRoomJoined = () => false;
    expect(sys.buyDrink('coffee')).toMatchObject({ ok: false, reason: 'not-joined' });
    expect(wallet.balance()).toBe(10);
    expect(emitted).toHaveLength(0);
  });

  it('getState returns the menu and the live balance', () => {
    expect(sys.getState()).toEqual({ drinks: BN_CAFE_DRINKS, coins: 10 });
    wallet.spendCoins(4);
    expect(sys.getState().coins).toBe(6);
  });

  it('clicking the counter while near opens the menu', () => {
    const c = { x: BN_CAFE_COUNTER_RECT.x + BN_CAFE_COUNTER_RECT.w / 2, y: BN_CAFE_COUNTER_RECT.y + BN_CAFE_COUNTER_RECT.h / 2 };
    expect(sys.cafeTapAt(c.x, c.y)).toEqual({ ok: true, opened: true });
    expect(sys.cafeTapAt(BN_CAFE_POINT.x, BN_CAFE_POINT.y)).toEqual({ ok: true, opened: true });
  });

  it('clicking the counter while far away does not open the menu', () => {
    scene.player = { gx: 200, gy: 200 };
    const c = { x: BN_CAFE_COUNTER_RECT.x + BN_CAFE_COUNTER_RECT.w / 2, y: BN_CAFE_COUNTER_RECT.y + BN_CAFE_COUNTER_RECT.h / 2 };
    expect(sys.cafeTapAt(c.x, c.y)).toMatchObject({ ok: false, reason: 'too-far' });
  });

  it('clicking elsewhere does nothing (falls through to tap-to-move)', () => {
    expect(sys.cafeTapAt(200, 200)).toMatchObject({ ok: false, reason: 'no-spot' });
    expect(sys.cafeTapAt(1600, 900)).toMatchObject({ ok: false, reason: 'no-spot' });
  });

  it('destroy clears the drawn counter', () => {
    expect(sys._entities.length).toBeGreaterThan(0);
    sys.destroy();
    expect(sys._entities).toHaveLength(0);
    expect(sys.scene).toBeNull();
  });
});
