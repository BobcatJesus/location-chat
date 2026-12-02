// tests/krampusDoll.test.js — Krampus Doll v1 (`sq-krampus-doll-v1`).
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
  isBarnesAndNobleRoom,
  isKrampusStatus,
  parseKrampusStatus,
  findRegisterZone,
  distanceToRect,
  isNearRegister,
  isClickOnRegister,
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

  it('the spot tucks behind the north edge of the third Children\'s shelf', () => {
    const shelves = f1.zones.filter((z) => z.label === "Children's");
    const third = shelves[2];
    expect(third).toMatchObject({ x: 410, y: 560, w: 55, h: 140 });
    expect(KRAMPUS_HIDE_SPOT.y).toBe(third.y - 15);
    expect(KRAMPUS_HIDE_SPOT.x).toBeGreaterThanOrEqual(third.x);
    expect(KRAMPUS_HIDE_SPOT.x).toBeLessThanOrEqual(third.x + third.w);
  });

  it('a point outside the toy section is not in it', () => {
    expect(isInToySection(100, 100)).toBe(false);
    expect(isInToySection(1200, 400)).toBe(false);
    expect(isInToySection(KRAMPUS_TOY_SECTION.xMax + 1, 600)).toBe(false);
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
});
