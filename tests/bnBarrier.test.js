// tests/bnBarrier.test.js — Barnes & Noble Barrier Extension v1 (`sq-barnes-noble-barrier-v1`).
//
// The B&N room boundary was the real building footprint (OSM way
// 207778027), whose southwest diagonal cut off the Children's
// shelves and the Check Out counter — the Krampus doll v1 was
// unreachable, and v1.1 + v1.2 were workarounds (a hiding spot in
// the open floor, a register interaction point). This kit extends
// the boundary with a custom polygon for Barnes & Noble ONLY, so
// the doll hides among the shelves again and the register is the
// real counter. The polygon is checked against the REAL bookstore
// layout, not hardcoded guesses.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  BN_BARRIER_MARKER,
  BN_EXTENDED_BOUNDARY_POINTS,
  BN_ORIGINAL_FOOTPRINT_POINTS,
  getBnExtendedBoundary,
} from '../src/village/bnBarrier.js';
import {
  KRAMPUS_ROOM_ID,
  KRAMPUS_HIDE_SPOT,
  KRAMPUS_SEARCH_RANGE,
  KRAMPUS_BUY_RANGE,
  KRAMPUS_REGISTER_RECT,
  KRAMPUS_TOY_SECTION,
  isBarnesAndNobleRoom,
  isInToySection,
  distanceToRect,
  isNearRegister,
} from '../src/village/krampusState.js';
import {
  BN_CAFE_COUNTER_RECT,
  BN_CAFE_POINT,
} from '../src/village/bnCafeState.js';
import { bookstore } from '../src/village/layouts/bookstore.js';
import { RoomLayout } from '../src/village/RoomLayout.js';

// Chainable stand-in for a Phaser GameObject: every draw call used
// by the RoomLayout constructor returns itself.
function chainable() {
  const o = {};
  for (const m of [
    'fillStyle', 'fillRect', 'lineStyle', 'strokeRect', 'strokeCircle', 'fillCircle',
    'lineBetween', 'setOrigin', 'setPosition', 'setAlpha', 'setDepth', 'setSize',
    'setVisible', 'beginPath', 'moveTo', 'lineTo', 'closePath', 'fillPath',
  ]) o[m] = () => o;
  o.destroy = () => {};
  return o;
}

// Pure point-in-polygon / edge-distance helpers (the same ray-cast
// RoomLayout._isPointInPolygon uses), so the tests need no Phaser
// and no live fetch.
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

// A point is covered by a polygon when it is strictly inside it
// OR on its boundary (a vertex lies exactly on an edge, and the
// ray-cast is ambiguous there — edge distance ~0 settles it).
function isInsideOrOn(x, y, points) {
  return pointInPolygon(x, y, points) || distanceToPolygonEdge(x, y, points) <= 1;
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

// localStorage does not exist in the node test env; install a tiny
// stub so no module in the import chain can see a missing one.
let prevLocalStorage;
beforeEach(() => {
  const store = {};
  prevLocalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
});
afterEach(() => {
  if (prevLocalStorage === undefined) delete globalThis.localStorage;
  else globalThis.localStorage = prevLocalStorage;
});

describe('the extended polygon (geometry)', () => {
  it('is a simple polygon (no self-intersections) with 27 points', () => {
    expect(BN_EXTENDED_BOUNDARY_POINTS).toHaveLength(27);
    const pts = BN_EXTENDED_BOUNDARY_POINTS;
    function segIntersect(p1, p2, p3, p4) {
      const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
      if (Math.abs(d) < 1e-9) return false;
      const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
      const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
      return t > 0 && t < 1 && u > 0 && u < 1;
    }
    for (let i = 0; i < pts.length; i += 1) {
      for (let j = i + 1; j < pts.length; j += 1) {
        if (j === (i + 1) % pts.length || i === (j + 1) % pts.length) continue;
        expect(segIntersect(pts[i], pts[(i + 1) % pts.length], pts[j], pts[(j + 1) % pts.length])).toBe(false);
      }
    }
  });

  it('is a strict superset of the original footprint (the extension only ADDS area)', () => {
    // Every original vertex is inside-or-on the new polygon…
    for (const p of BN_ORIGINAL_FOOTPRINT_POINTS) {
      expect(isInsideOrOn(p.x, p.y, BN_EXTENDED_BOUNDARY_POINTS)).toBe(true);
    }
    // …and every NEW chain point is outside the original polygon
    // (the bulge goes outward, never inward).
    const chain = [
      { x: 120, y: 430 }, { x: 40, y: 470 }, { x: 40, y: 780 },
      { x: 300, y: 780 }, { x: 520, y: 760 },
    ];
    for (const p of chain) {
      expect(pointInPolygon(p.x, p.y, BN_ORIGINAL_FOOTPRINT_POINTS)).toBe(false);
    }
  });

  it('keeps every untouched vertex of the original footprint', () => {
    // The only replaced chain is F(238.4,377.9) -> G -> H -> I ->
    // J(691.9,528.1); every other original vertex is in the new
    // polygon unchanged.
    const removed = [
      { x: 370.4, y: 389.0 }, { x: 489.5, y: 419.9 }, { x: 615.2, y: 475.6 },
    ];
    for (const p of BN_ORIGINAL_FOOTPRINT_POINTS) {
      const isRemoved = removed.some((r) => r.x === p.x && r.y === p.y);
      const kept = BN_EXTENDED_BOUNDARY_POINTS.some((q) => q.x === p.x && q.y === p.y);
      expect(kept).toBe(!isRemoved);
    }
  });
});

describe('Barnes & Noble only (the gate)', () => {
  it('returns the extended polygon for the B&N room id and for a room named Barnes & Noble', () => {
    expect(getBnExtendedBoundary(KRAMPUS_ROOM_ID)).toEqual(BN_EXTENDED_BOUNDARY_POINTS);
    expect(getBnExtendedBoundary(KRAMPUS_ROOM_ID, 'anything')).toEqual(BN_EXTENDED_BOUNDARY_POINTS);
    expect(getBnExtendedBoundary('osm-999', 'Barnes & Noble')).toEqual(BN_EXTENDED_BOUNDARY_POINTS);
    expect(getBnExtendedBoundary('osm-999', 'Barnes and Noble Bookstore')).toEqual(BN_EXTENDED_BOUNDARY_POINTS);
  });

  it('returns null for the Agora, a park, and any other bookshop', () => {
    expect(getBnExtendedBoundary('agora-houston', 'Agora')).toBeNull();
    expect(getBnExtendedBoundary('shepherd-park', 'Shepherd Park')).toBeNull();
    // Another bookshop shares the bookstore layout but is NOT B&N.
    expect(getBnExtendedBoundary('osm-555', 'Half Price Books')).toBeNull();
    expect(getBnExtendedBoundary(undefined, undefined)).toBeNull();
    expect(getBnExtendedBoundary('osm-555', 'Bookstore')).toBeNull();
  });

  it('returns a copy — mutating it does not move the canonical polygon', () => {
    const a = getBnExtendedBoundary(KRAMPUS_ROOM_ID);
    a[0].x = 0;
    expect(BN_EXTENDED_BOUNDARY_POINTS[0].x).toBe(241.9);
    expect(getBnExtendedBoundary(KRAMPUS_ROOM_ID)[0].x).toBe(241.9);
  });

  it('shares the gate with the doll and the cafe (no drift)', () => {
    // The same isBarnesAndNobleRoom decides all three B&N
    // features; the barrier cannot fire where the doll cannot.
    for (const [id, name] of [
      [KRAMPUS_ROOM_ID, ''], ['osm-999', 'Barnes & Noble'],
      ['agora-houston', 'Agora'], ['osm-555', 'Half Price Books'],
    ]) {
      expect(Boolean(getBnExtendedBoundary(id, name))).toBe(isBarnesAndNobleRoom(id, name));
    }
  });
});

describe('the toy section and the counter column are inside now', () => {
  const f1 = bookstore.floors[0];

  it("all three Children's shelves are inside with room to spare", () => {
    const shelves = f1.zones.filter((z) => z.label === "Children's");
    expect(shelves).toHaveLength(3);
    for (const s of shelves) {
      const cx = s.x + s.w / 2;
      const cy = s.y + s.h / 2;
      expect(pointInPolygon(cx, cy, BN_EXTENDED_BOUNDARY_POINTS)).toBe(true);
      expect(distanceToPolygonEdge(cx, cy, BN_EXTENDED_BOUNDARY_POINTS)).toBeGreaterThanOrEqual(20);
      expect(isInToySection(cx, cy)).toBe(true);
    }
  });

  it('the whole counter column is inside (Check Out, Circulation Desk, Study Help)', () => {
    for (const label of ['Check Out', 'Circulation Desk', 'Study Help']) {
      const z = f1.zones.find((zz) => zz.label === label);
      expect(z).toBeDefined();
      for (const [cx, cy] of [
        [z.x, z.y], [z.x + z.w, z.y], [z.x, z.y + z.h], [z.x + z.w, z.y + z.h],
        [z.x + z.w / 2, z.y + z.h / 2],
      ]) {
        expect(pointInPolygon(cx, cy, BN_EXTENDED_BOUNDARY_POINTS)).toBe(true);
      }
      // The west corners sit 20px inside the west leg (x=40) —
      // past the 18px movement-step margin.
      expect(distanceToPolygonEdge(z.x, z.y + z.h / 2, BN_EXTENDED_BOUNDARY_POINTS))
        .toBeGreaterThanOrEqual(18);
    }
  });

  it('the Story Corner and the Grand Entrance stay outside, exactly as before', () => {
    // The extension stops at the south edge (y=780); the reading
    // table (y 790+) and the entrance (y 840+) are still outside
    // the room, unchanged from the old footprint.
    expect(pointInPolygon(370, 830, BN_EXTENDED_BOUNDARY_POINTS)).toBe(false);
    expect(pointInPolygon(380, 870, BN_EXTENDED_BOUNDARY_POINTS)).toBe(false);
    expect(isInToySection(370, 830)).toBe(false);
  });
});

describe('the hiding spot is among the shelves again', () => {
  it('the spot is the v1 spot (437,545), 15px north of the third shelf', () => {
    expect(KRAMPUS_HIDE_SPOT).toEqual({ x: 437, y: 545 });
    const third = bookstore.floors[0].zones.filter((z) => z.label === "Children's")[2];
    expect(third).toMatchObject({ x: 410, y: 560, w: 55, h: 140 });
    expect(KRAMPUS_HIDE_SPOT.y).toBe(third.y - 15);
    expect(KRAMPUS_HIDE_SPOT.x).toBeGreaterThanOrEqual(third.x);
    expect(KRAMPUS_HIDE_SPOT.x).toBeLessThanOrEqual(third.x + third.w);
    expect(isInToySection(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y)).toBe(true);
  });

  it('the spot is deep inside the extended polygon', () => {
    expect(pointInPolygon(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, BN_EXTENDED_BOUNDARY_POINTS)).toBe(true);
    // 194px of margin — the spot is nowhere near an edge now.
    expect(distanceToPolygonEdge(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, BN_EXTENDED_BOUNDARY_POINTS))
      .toBeGreaterThanOrEqual(20);
  });

  it('the player can stand right at the spot (a walkable tile within 10px)', () => {
    // The spot itself is 15px north of the third shelf, so the
    // player cannot stand ON it (the shelf is solid, 18px rule)
    // — the find is click-from-nearby, not stand-on. But the
    // closest walkable tile is 5px away, so the player stands at
    // the shelf row and clicks the spot.
    expect(isWalkable(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, BN_EXTENDED_BOUNDARY_POINTS)).toBe(false);
    const nearest = nearestWalkableWithin(
      KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, KRAMPUS_SEARCH_RANGE, BN_EXTENDED_BOUNDARY_POINTS,
    );
    expect(nearest).not.toBeNull();
    expect(nearest.distance).toBeLessThanOrEqual(10);
  });

  it('the v1.1 workaround spot (530,405) is not the hiding spot anymore', () => {
    expect(KRAMPUS_HIDE_SPOT).not.toEqual({ x: 530, y: 405 });
  });
});

describe('the register is the real Check Out counter', () => {
  it('a walkable buy stance exists within the 110px buy range of the counter', () => {
    // (300,730): south of the shelves, east of the counter
    // column — 81px from the counter rect, 30px clear of the
    // shelves, 50px inside the south edge. The player walks to
    // the counter area until the prompt appears, then presses E.
    expect(isWalkable(300, 730, BN_EXTENDED_BOUNDARY_POINTS)).toBe(true);
    expect(distanceToRect(300, 730, KRAMPUS_REGISTER_RECT)).toBeLessThanOrEqual(KRAMPUS_BUY_RANGE);
    expect(isNearRegister(300, 730, KRAMPUS_REGISTER_RECT, KRAMPUS_BUY_RANGE)).toBe(true);
    // A second stance, closer in: (280,720), 60px from the counter.
    expect(isWalkable(280, 720, BN_EXTENDED_BOUNDARY_POINTS)).toBe(true);
    expect(isNearRegister(280, 720, KRAMPUS_REGISTER_RECT, KRAMPUS_BUY_RANGE)).toBe(true);
  });

  it('the hiding spot is far from the counter (find and buy stay separate trips)', () => {
    // 210.8px — the player cannot buy from where they found it.
    expect(distanceToRect(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, KRAMPUS_REGISTER_RECT))
      .toBeGreaterThan(150);
    expect(isNearRegister(KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y, KRAMPUS_REGISTER_RECT, KRAMPUS_BUY_RANGE))
      .toBe(false);
  });

  it('the v1.2 register interaction point is gone', async () => {
    // The point (420,380) was only ever a workaround for the
    // counter being outside the room. The counter is inside now,
    // so the point, its constant, and its helpers are deleted —
    // the buy is at the counter itself. If any of these identifiers
    // ever come back, this fails. (The coordinates survive only
    // inside history comments explaining why the point is gone.)
    const fs = await import('node:fs');
    const stateSrc = fs.readFileSync(new URL('../src/village/krampusState.js', import.meta.url), 'utf8');
    const sysSrc = fs.readFileSync(new URL('../src/village/KrampusDollSystem.js', import.meta.url), 'utf8');
    expect(stateSrc).not.toContain('KRAMPUS_REGISTER_POINT');
    expect(sysSrc).not.toContain('KRAMPUS_REGISTER_POINT');
    expect(stateSrc).not.toContain('isNearRegisterPoint');
    expect(stateSrc).not.toContain('isNearRegisterAny');
    expect(stateSrc).not.toContain('isClickOnRegisterPoint');
    expect(stateSrc).not.toContain('isClickOnRegisterAny');
    expect(stateSrc).not.toContain('distanceToRegisterPoint');
    expect(sysSrc).not.toContain('isNearRegisterPoint');
    expect(sysSrc).not.toContain('isClickOnRegisterAny');
  });
});

describe('the cafe still works (the extension must not break it)', () => {
  it('the cafe counter and its interaction point are inside the extended polygon', () => {
    for (const [cx, cy] of [
      [BN_CAFE_COUNTER_RECT.x, BN_CAFE_COUNTER_RECT.y],
      [BN_CAFE_COUNTER_RECT.x + BN_CAFE_COUNTER_RECT.w, BN_CAFE_COUNTER_RECT.y],
      [BN_CAFE_COUNTER_RECT.x, BN_CAFE_COUNTER_RECT.y + BN_CAFE_COUNTER_RECT.h],
      [BN_CAFE_COUNTER_RECT.x + BN_CAFE_COUNTER_RECT.w, BN_CAFE_COUNTER_RECT.y + BN_CAFE_COUNTER_RECT.h],
    ]) {
      expect(pointInPolygon(cx, cy, BN_EXTENDED_BOUNDARY_POINTS)).toBe(true);
    }
    expect(pointInPolygon(BN_CAFE_POINT.x, BN_CAFE_POINT.y, BN_EXTENDED_BOUNDARY_POINTS)).toBe(true);
  });

  it('the cafe interaction point is still walkable with room to spare', () => {
    expect(isWalkable(BN_CAFE_POINT.x, BN_CAFE_POINT.y, BN_EXTENDED_BOUNDARY_POINTS)).toBe(true);
    expect(distanceToPolygonEdge(BN_CAFE_POINT.x, BN_CAFE_POINT.y, BN_EXTENDED_BOUNDARY_POINTS))
      .toBeGreaterThanOrEqual(100);
  });
});

describe('floor art follows the boundary (no void under the new area)', () => {
  it('every point that must show carpet is inside the extended polygon', () => {
    // RoomLayout._drawOutsideRoomMask dims everything outside
    // roomBoundary and repaints the boundary polygon's interior
    // with carpet — so anything inside the polygon is on carpet,
    // and the edge trim follows the new boundary. These are the
    // points the extension exists for: the shelves, the counter,
    // the hiding spot, the buy stance, and the cafe.
    const mustBeOnCarpet = [
      [297.5, 630], [367.5, 630], [437.5, 630], // Children's shelf centres
      [60, 620], [240, 620], [60, 675], [240, 675], [150, 647.5], // Check Out counter
      [KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y], // hiding spot
      [300, 730], // buy stance
      [BN_CAFE_POINT.x, BN_CAFE_POINT.y], // cafe point
    ];
    for (const [x, y] of mustBeOnCarpet) {
      expect(pointInPolygon(x, y, BN_EXTENDED_BOUNDARY_POINTS)).toBe(true);
    }
  });
});

describe('RoomLayout picks the extended boundary for B&N only', () => {
  function fakeScene(roomId, roomName) {
    return {
      roomId,
      roomName,
      add: { graphics: () => chainable() },
    };
  }

  it('a B&N scene gets the extended polygon as its room boundary', () => {
    const layout = new RoomLayout(fakeScene(KRAMPUS_ROOM_ID, 'Barnes & Noble'), bookstore);
    layout._computeBoundary(bookstore.floors[0]);
    expect(layout.roomBoundary).toEqual({ type: 'polygon', points: BN_EXTENDED_BOUNDARY_POINTS });
    expect(layout.isPointInsideRoom(437, 545, 0)).toBe(true);
    expect(layout.isPointInsideRoom(150, 647, 0)).toBe(true);
    expect(layout.isPointInsideRoom(300, 730, 18)).toBe(true);
  });

  it('another bookshop keeps the standard boundary (the fallback inset polygon, not the extension)', () => {
    // No roomShape: the standard path falls to the beveled inset
    // polygon (west edge x=142, the 130px inset + shoulder). The
    // extension never fires here — the boundary is NOT the
    // extended polygon, and its west edge is the inset, not the
    // extension's x=40 west leg.
    const layout = new RoomLayout(fakeScene('osm-555', 'Half Price Books'), bookstore);
    layout._computeBoundary(bookstore.floors[0]);
    expect(layout.roomBoundary.type).toBe('polygon');
    expect(layout.roomBoundary.points).not.toEqual(BN_EXTENDED_BOUNDARY_POINTS);
    expect(layout.getBoundaryBounds().x).toBeGreaterThanOrEqual(100);
    expect(layout.getBoundaryBounds().x).toBeLessThanOrEqual(150);
  });
});

describe('spawn lands near the entrance now (side effect)', () => {
  it('the layout spawn (400,800) clamps to the new south edge, ~29px away', () => {
    // The spawn was always outside the old footprint too, so it
    // clamped to the nearest boundary point — but the old nearest
    // point was ~385px away, mid-store. The new south edge runs
    // 29px from the spawn, so the player now spawns near the
    // Grand Entrance, where the layout author put the spawn.
    let best = null;
    const pts = BN_EXTENDED_BOUNDARY_POINTS;
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const lenSq = abx * abx + aby * aby;
      const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((400 - a.x) * abx + (800 - a.y) * aby) / lenSq));
      const px = a.x + abx * t;
      const py = a.y + aby * t;
      const d = Math.hypot(400 - px, 800 - py);
      if (!best || d < best.d) best = { d, px, py };
    }
    expect(best.d).toBeLessThanOrEqual(40);
    // On the south edge (y 760-780), not on the old diagonal.
    expect(best.py).toBeGreaterThanOrEqual(755);
    expect(best.py).toBeLessThanOrEqual(785);
  });
});

describe('marker', () => {
  it('the barrier marker is in the pure module, RoomLayout, the Krampus files, and this test', async () => {
    expect(BN_BARRIER_MARKER).toBe('sq-barnes-noble-barrier-v1');
    const fs = await import('node:fs');
    const barrierSrc = fs.readFileSync(new URL('../src/village/bnBarrier.js', import.meta.url), 'utf8');
    expect(barrierSrc).toContain('sq-barnes-noble-barrier-v1');
    const layoutSrc = fs.readFileSync(new URL('../src/village/RoomLayout.js', import.meta.url), 'utf8');
    expect(layoutSrc).toContain('sq-barnes-noble-barrier-v1');
    const stateSrc = fs.readFileSync(new URL('../src/village/krampusState.js', import.meta.url), 'utf8');
    expect(stateSrc).toContain('sq-barnes-noble-barrier-v1');
    const sysSrc = fs.readFileSync(new URL('../src/village/KrampusDollSystem.js', import.meta.url), 'utf8');
    expect(sysSrc).toContain('sq-barnes-noble-barrier-v1');
    const testSrc = fs.readFileSync(new URL('./bnBarrier.test.js', import.meta.url), 'utf8');
    expect(testSrc).toContain('sq-barnes-noble-barrier-v1');
  });
});
