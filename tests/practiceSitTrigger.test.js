// practiceSitTrigger.test.js — Practice Sit Trigger v1
// (`sq-practice-sit-trigger-v1`), kept current under
// Practice Room Bigger v1 (`sq-practice-room-bigger-v1`).
//
// THE BUG (user: "can't get close enough to trigger it"):
// after the v2 resize the practice couches were bigger, but
// their SOLIDS were the whole painted footprints — and the
// two couches stack: the mustard chair sits directly in
// front of the teal couch, its solid covering the teal
// couch's whole front, and its own front IS the room's
// bottom edge. Measured with the real collision rule (a
// 16px circle around the player's feet, RoomLayout
// collidesWithSolid), the nearest open floor to the teal
// seat (118,301) was 127px away and to the mustard seat
// (138,421) 147px away — both outside the old 120px sit
// radius. The user walked right up to the couches and no
// "Sit [E]" prompt ever appeared. Table 2 had the same
// bug by 1px: nearest open floor 61px, radius 60.
//
// THE FIX, two parts (practice room only):
// 1. The couch solids are BACK STRIPS only — a couch's
//    backrest is what blocks walking; the seat cushion is
//    where a person steps up to sit. Teal: y198..258
//    (notched around the exit strip, as before); mustard:
//    y365..431 (Bigger v1 moved it south with the bigger
//    chair). The ART footprints are unchanged — the
//    couches look exactly the same size; only the blocking
//    shrank, so the player can walk right up to the seat
//    point itself. They still cannot walk THROUGH the
//    backrest, the bar, or the room edge.
// 2. The practice seat radii grow — teal 120 -> 150,
//    mustard 120 -> 170, tables 60 -> 90 — belt and
//    braces, so the prompt appears as soon as the player
//    is beside the couch, without threading the corridor
//    between the two couches.
//
// Bigger v1 (`sq-practice-room-bigger-v1`): the room is
// 704x700 now, the couches are 1.45x (teal 283x199,
// mustard 335x183), the seats moved to (150,315) and
// (180,482) — the numbers below are the new ones.
//
// The live Agora is unchanged: its couches have open floor
// in front (south approach 66px < 120), its tables are
// walk-through, its plants are 48x48 — the stacked-couch
// problem does not exist there.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  agoraPractice,
  PRACTICE_BOUNDARY,
  PRACTICE_WEST_DOOR_EXIT,
  PRACTICE_SIT_TRIGGER_MARKER,
} from '../src/village/layouts/agoraPractice.js';
import {
  seatsForRoom,
  nearestSeat,
  PRACTICE_SIT_TRIGGER_MARKER as SEATS_MARKER,
} from '../src/village/seats.js';
import { agora } from '../src/village/layouts/agora.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = (...parts) => readFileSync(join(HERE, '..', 'src', ...parts), 'utf8');
const MARKER = 'sq-practice-sit-trigger-v1';

function rectsIntersect(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const crosses = ((yi > point.y) !== (yj > point.y))
      && (point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi);
    if (crosses) inside = !inside;
  }
  return inside;
}

// Same rule as RoomLayout: a wall zone is the perimeter, not
// furniture; every other solid zone is a blocking rect.
function solidRects(floor) {
  return (floor.zones || [])
    .filter((z) => z.solid && z.type !== 'wall' && z.type !== 'wall_polygon')
    .map((z) => ({ x: z.x, y: z.y, w: z.w, h: z.h }));
}

// RoomLayout._circleIntersectsRect, radius 16 — the player's
// feet circle in VillageScene movement.
function collidesWithSolid(x, y, rects, radius = 16) {
  for (const r of rects) {
    const nx = Math.max(r.x, Math.min(x, r.x + r.w));
    const ny = Math.max(r.y, Math.min(y, r.y + r.h));
    const dx = x - nx;
    const dy = y - ny;
    if (dx * dx + dy * dy < radius * radius) return true;
  }
  return false;
}

// Grid-search the closest point the player can actually
// stand on to (sx, sy): inside the boundary polygon and
// clear of every solid (16px feet circle). The grid runs
// to y700 now — Bigger v1's room is 704x700, and the
// mustard seat (180,482) is below the old y470 edge.
function closestReachable(sx, sy, rects) {
  let best = Infinity;
  let bestPoint = null;
  for (let y = 200; y <= 700; y += 2) {
    for (let x = 10; x <= 700; x += 2) {
      if (!pointInPolygon({ x, y }, PRACTICE_BOUNDARY)) continue;
      if (collidesWithSolid(x, y, rects)) continue;
      const d = Math.hypot(x - sx, y - sy);
      if (d < best) {
        best = d;
        bestPoint = { x, y };
      }
    }
  }
  return { dist: best, point: bestPoint };
}

function pointInSolidRect(x, y, rects) {
  return rects.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
}

describe('practice sit trigger v1: the player can reach the seats', () => {
  const ground = agoraPractice.floors[0];
  const rects = solidRects(ground);
  const seats = seatsForRoom('agora-practice', 0);

  it('every practice seat is reachable within its sit radius', () => {
    // The v2 numbers, for the record: teal 127px, mustard
    // 147px, table 2 61px — all outside the old radii
    // (120 / 120 / 60). After the fix the player can walk
    // right up to the seat point itself.
    for (const seat of seats) {
      const { dist, point } = closestReachable(seat.x, seat.y, rects);
      expect(
        dist,
        `${seat.id} at (${seat.x},${seat.y}): nearest open floor is ${dist.toFixed(1)}px away at (${point.x},${point.y}), radius ${seat.radius}`,
      ).toBeLessThanOrEqual(seat.radius);
    }
    // And the numbers themselves: the couches are now a few
    // px from the seat, not a couch-width away.
    expect(closestReachable(150, 315, rects).dist).toBeLessThanOrEqual(10);
    expect(closestReachable(180, 482, rects).dist).toBeLessThanOrEqual(30);
  });

  it('the prompt fires from the natural approach — beside the couch', () => {
    // East side, where the player actually walks up from
    // the spawn: just east of each couch's east edge
    // (teal x291, mustard x343), inside the seat radius
    // (150 / 170) and outside the tables' (90).
    expect(nearestSeat('agora-practice', 0, 290, 330)?.id).toBe('practice-couch-teal');
    expect(nearestSeat('agora-practice', 0, 340, 460)?.id).toBe('practice-couch-mustard');
    // And from the corridor between the two couches — at
    // 1.45x the couches overlap in y, so the corridor is
    // the open floor east of them, between the two seats.
    expect(nearestSeat('agora-practice', 0, 150, 285)?.id).toBe('practice-couch-teal');
    expect(nearestSeat('agora-practice', 0, 300, 400)?.id).toBe('practice-couch-mustard');
  });

  it('the couch seat points sit outside the (shrunk) solids', () => {
    // The COUCH seats only: the table seats sit inside
    // their table zone rects BY DESIGN (v1.5 — the rects
    // are bounding boxes that over-approximate the painted
    // tabletops, and a chair behind a table is inside its
    // rect by definition; the sitter teleports there and
    // the prompt works from the open floor 38px away).
    for (const seat of seats.filter((s) => s.kind === 'couch')) {
      expect(
        pointInSolidRect(seat.x, seat.y, rects),
        `${seat.id} seat point (${seat.x},${seat.y}) is inside a solid — the player can never stand on it`,
      ).toBe(false);
    }
  });

  it('the backrests still block — you cannot walk THROUGH the couches', () => {
    // Feet 10px south of the teal back strip's bottom (258)
    // and the mustard back strip's bottom (431): inside the
    // 16px circle, so blocked.
    expect(collidesWithSolid(118, 268, rects)).toBe(true);
    expect(collidesWithSolid(138, 441, rects)).toBe(true);
    // But 20px south of each back strip: clear floor, the
    // player walks right up to the seat.
    expect(collidesWithSolid(118, 278, rects)).toBe(false);
    expect(collidesWithSolid(138, 451, rects)).toBe(false);
  });

  it('the west-door exit strip is still clear of solids', () => {
    const strip = {
      x: PRACTICE_WEST_DOOR_EXIT.x,
      y: PRACTICE_WEST_DOOR_EXIT.y,
      w: PRACTICE_WEST_DOOR_EXIT.w,
      h: PRACTICE_WEST_DOOR_EXIT.h,
    };
    for (const r of rects) {
      expect(rectsIntersect(r, strip)).toBe(false);
    }
  });

  it('the couch art did not shrink — only the blocking did', () => {
    // The crop footprints (what the player SEES) are the
    // Bigger v1 sizes (teal 283x199, mustard 335x183); the
    // solids are the back strips. If the art shrank too, the
    // user would see "no difference" turn into smaller
    // couches.
    const teal = agoraPractice.floors[0].zones.filter((z) => z.type === 'couch' && z.y < 365);
    const tealBottom = Math.max(...teal.map((c) => c.y + c.h));
    expect(tealBottom).toBe(258);
    const mustard = agoraPractice.floors[0].zones.find((z) => z.type === 'couch' && z.y === 365);
    expect(mustard.y + mustard.h).toBe(431);
  });

  it('the live Agora seats are unchanged', () => {
    const live = seatsForRoom('agora-houston', 0);
    expect(live.find((s) => s.id === 'agora-couch-teal')).toMatchObject({ x: 340, y: 380, radius: 120 });
    expect(live.find((s) => s.id === 'agora-couch-mustard')).toMatchObject({ x: 340, y: 500, radius: 120 });
    for (const s of live.filter((s) => s.kind === 'table')) {
      expect(s.radius).toBe(70);
    }
    const liveCouches = agora.floors[0].zones.filter((z) => z.type === 'couch');
    expect(liveCouches.map((z) => [z.x, z.y, z.w, z.h])).toEqual([
      [230, 330, 220, 100],
      [230, 450, 220, 100],
    ]);
  });

  it('the marker is in both changed source files', () => {
    expect(PRACTICE_SIT_TRIGGER_MARKER).toBe(MARKER);
    expect(SEATS_MARKER).toBe(MARKER);
    expect(SRC('village', 'layouts', 'agoraPractice.js')).toContain(MARKER);
    expect(SRC('village', 'seats.js')).toContain(MARKER);
  });
});
