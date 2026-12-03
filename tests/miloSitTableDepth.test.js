// miloSitTableDepth.test.js — TABLE DEPTH for seated Milo
// (Milo Sit v1.5, `sq-milo-sit-v1.5`).
//
// HISTORY — what the earlier versions got wrong, in order:
// * v1.3 (`sq-milo-sit-v1.3`): the user, on screenshot
//   `image-c2f201f9.png`: "the sitting animation blocks the
//   other table. the table should block the view of her legs."
//   A Milo seated at the upper table (then seat 374,382, feet
//   y399) drew ON TOP of the lower table's painted top — her
//   shoes on the lower table's coffee cup. The practice room's
//   whole scene is ONE flat background image, so nothing in it
//   can occlude an avatar. The fix was y-sorted foreground
//   copies of the two painted tables, cropped from the same
//   texture at depth ACTOR_MIN + bottom y.
// * v1.4 (`sq-milo-sit-v1.4`): v1.3 did NOT fix it live
//   (screenshot `image-e2c86982.png`, shoes STILL on the
//   coffee cup) because Phaser's `setCrop` does not resize the
//   Game Object and `setDisplaySize` scales from the FULL
//   1280x854 frame — v1.3's overlays rendered as ~34x15 slivers.
//   v1.4 placed them at the full background size/position, so
//   the crop landed exactly on the table rect.
// * v1.5 (THIS version): v1.4 DID hide her legs — but at the
//   WRONG place. The user, on screenshot `image-2e9baae9.png`:
//   "the legs are cut off weirdly as an attempt to hide them
//   behind the table." The lower overlay is the table's whole
//   zone RECT (341,374,154,83), so it cut her at its top edge
//   (y374) — across her SHINS, feet gone, legs ending in a flat
//   horizontal line. That cut can never look right: the tables
//   are PEDESTAL tables, open underneath, and her shins are
//   only ~44px long (knees ~y355 to feet ~y399 at the 110px
//   sit height) while the table rect is 83px tall — her feet
//   can never reappear below the table's south edge, so any
//   foreground rect amputates her. A diamond-shaped tabletop
//   overlay would cut at a sloping edge instead, but it still
//   hides feet that sit under the tabletop.
//   The fix is to MOVE THE SEATS, not to hide the legs. The
//   practice table seats now sit in REAL painted chairs,
//   composite-verified (chair pose pasted onto the practice
//   image at the seat), where the seated figure's feet are on
//   OPEN FLOOR, fully visible — so no occlusion is needed at
//   all, and the v1.3/v1.4 overlays are DELETED (here, in
//   layouts/agoraPractice.js, and in RoomLayout):
//     * Table 1 — the WEST chair of the upper table, (407,347)
//       in v1.5: butt on the chair seat, head above the chair
//       back, feet y364 on open floor, 10px clear of the lower
//       table's top (374). v1.2's (374,382) was NOT this chair
//       — it is the top of the LOWER table's west chair, and
//       its feet landed inside the lower table's rect.
//       Practice Furniture Human Scale v1
//       (`sq-practice-furniture-human-scale-v1`): the chair
//       pose is head-matched now (242px, feet 36 below the
//       seat), so the seat moves 17px north on the same chair
//       to (407,330): feet y366, still 8px clear of the lower
//       table's top.
//     * Table 2 — the EAST side of the lower table, (470,424)
//       in v1.5: feet y441 on the floor east of the table. The
//       north chair (432,402) reads well in a composite but is
//       nearly unreachable — only a 6-point sliver of open
//       floor within its 60px prompt radius — and the east
//       chair (495,440) puts her ON the sleeping cat.
//       Practice Furniture Human Scale v1: the head-matched
//       242px figure is 102px wide (the 110px sitter was
//       46px), so the seat moves 20px west to (450,424) — her
//       east side only brushes the sleeping cat's paws
//       (cat's west edge ~x482) instead of covering its face.
//       Her feet (460) land just south of her own table, on
//       open floor.
//   A standing player walking behind a painted table now draws
//   over it — the same as the rest of this flat picture room
//   (players draw over the couches, the bar front, everything).
//   The overlay hack fixed one seated case by breaking the
//   figure, so it goes.
//
// What is covered here:
// * The new seats, and that each seated figure's FEET are on
//   open floor — not inside any OTHER table's rect — and her
//   full figure is visible (head above her own table's top,
//   feet below it, nothing cuts her mid-leg).
// * Each practice table seat is REACHABLE: an open-floor point
//   (inside the walkable boundary, outside every solid zone)
//   within its 60px sit radius — the north-chair candidate
//   (432,402) fails this with only a 6-point sliver, so the
//   test would catch a seat like that being reintroduced.
// * The overlays are gone: no practiceTableOverlays export, no
//   setCrop anywhere in src, RoomLayout draws the background
//   image only.
// * Couches get no overlay (the couch sit works as-is).
// * The LIVE Agora needs no overlay: its tables are pedestals
//   spaced ~180px apart, and no seated figure there overlaps
//   any OTHER table — a seated Milo there sits SOUTH of her own
//   table, in front of it, which is already correct.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  PRACTICE_BOUNDARY,
  agoraPractice,
} from '../src/village/layouts/agoraPractice.js';
import { seatsForRoom } from '../src/village/seats.js';
import {
  MILO_SIT_CHAIR_SPRITE_W,
  MILO_SIT_CHAIR_SPRITE_H,
  PRACTICE_MILO_PLAYER_TARGET_HEIGHT,
  miloSitChairDisplayHeight,
  miloSitChairFootDrop,
} from '../src/village/miloState.js';
import { agora } from '../src/village/layouts/agora.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const MARKER_V15 = 'sq-milo-sit-v1.5';

// A seated figure's rect, from a seat: head top to feet, chair-pose width.
function seatedFigure(seat, sitHeight, footDrop) {
  const feetY = seat.y + footDrop;
  const w = Math.round((sitHeight * MILO_SIT_CHAIR_SPRITE_W) / MILO_SIT_CHAIR_SPRITE_H);
  return {
    x0: seat.x - w / 2,
    x1: seat.x + w / 2,
    y0: feetY - sitHeight,
    y1: feetY,
    feetY,
    // Where the cut would fall if a foreground rect covered
    // everything below a table top: the shins, ~77% down the
    // figure (knees ~53%, feet at 100% — measured from the
    // chair sprite's opaque bbox).
    shinY: feetY - Math.round(sitHeight * 0.23),
  };
}

function overlaps(a, b) {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

function pointInRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if ((a.y > y) !== (b.y > y)) {
      const xin = ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x;
      if (x < xin) inside = !inside;
    }
  }
  return inside;
}

function practiceTables() {
  return agoraPractice.floors[0].zones.filter((z) => z.type === 'cafe_table');
}

function practiceSolids() {
  // Furniture solids only: the 'wall' zone (0,0,704,470,
  // solid) is the room itself, not an obstacle — counting it
  // would make every point "inside a solid".
  return agoraPractice.floors[0].zones.filter((z) => z.solid && z.type !== 'wall');
}

/** Open-floor points within `radius` of a seat: inside the
 *  walkable boundary, outside every solid zone. The player is
 *  a point for collision, so a seat with no such point can
 *  never show its Sit prompt. */
function reachableOpenPoints(seat, radius = 60, step = 2) {
  const pts = [];
  for (let x = seat.x - radius; x <= seat.x + radius; x += step) {
    for (let y = seat.y - radius; y <= seat.y + radius; y += step) {
      if (Math.hypot(x - seat.x, y - seat.y) > radius) continue;
      if (!pointInPolygon(x, y, PRACTICE_BOUNDARY)) continue;
      if (practiceSolids().some((z) => pointInRect(x, y, z))) continue;
      pts.push({ x, y });
    }
  }
  return pts;
}

describe('practice table seats, v1.5: feet on open floor, nothing cut (sq-milo-sit-v1.5)', () => {
  it('Table 1 sits in the upper table west chair, feet clear of the lower table', () => {
    const seat = seatsForRoom('agora-practice', 0).find((s) => s.id === 'practice-table-1');
    expect(seat.x).toBe(407);
    expect(seat.y).toBe(330);
    const sitHeight = miloSitChairDisplayHeight(PRACTICE_MILO_PLAYER_TARGET_HEIGHT);
    const fig = seatedFigure(seat, sitHeight, miloSitChairFootDrop(sitHeight));
    expect(sitHeight).toBe(242);
    expect(fig.feetY).toBe(366);
    const tables = practiceTables();
    const lower = tables.find((t) => t.label === 'Table 2');
    // Feet on open floor: 8px NORTH of the lower table's top
    // edge, so no table overlaps her legs at all — the v1.2
    // seat's feet (399) were INSIDE the lower table's rect,
    // which is what the overlay cut mid-shin.
    expect(fig.feetY).toBeLessThan(lower.y);
    expect(pointInRect(seat.x, fig.feetY, lower)).toBe(false);
    // Her head stays above her own table's top edge — visible.
    const upper = tables.find((t) => t.label === 'Table 1');
    expect(fig.y0).toBeLessThan(upper.y);
  });

  it('Table 2 keeps its east seat, feet on the floor east of the table', () => {
    const seat = seatsForRoom('agora-practice', 0).find((s) => s.id === 'practice-table-2');
    expect(seat.x).toBe(450);
    expect(seat.y).toBe(424);
    const sitHeight = miloSitChairDisplayHeight(PRACTICE_MILO_PLAYER_TARGET_HEIGHT);
    const fig = seatedFigure(seat, sitHeight, miloSitChairFootDrop(sitHeight));
    expect(fig.feetY).toBe(460);
    const tables = practiceTables();
    const upper = tables.find((t) => t.label === 'Table 1');
    // Feet are NOT inside the OTHER (upper) table's rect.
    expect(pointInRect(seat.x, fig.feetY, upper)).toBe(false);
    // Head above her own table's top edge — visible.
    const lower = tables.find((t) => t.label === 'Table 2');
    expect(fig.y0).toBeLessThan(lower.y);
  });

  it('no seated figure is occluded by any OTHER table', () => {
    // Overlap alone is not the bug: a figure SOUTH of a table
    // (feet past its bottom edge) draws OVER it, which is
    // correct 3/4 depth — the lower seat's head/torso overlap
    // the upper table's south-east corner that way. The bug
    // (v1.2 seat, feet inside the lower table while its bottom
    // was still south of her feet) is overlap where the other
    // table is SOUTH of her feet and should be IN FRONT of
    // her — that is what used to cut her legs.
    const tables = practiceTables();
    for (const seat of seatsForRoom('agora-practice', 0).filter((s) => s.kind === 'table')) {
      const sitHeight = miloSitChairDisplayHeight(PRACTICE_MILO_PLAYER_TARGET_HEIGHT);
      const fig = seatedFigure(seat, sitHeight, miloSitChairFootDrop(sitHeight));
      const own = tables.reduce((best, t) => (
        Math.hypot(t.x + t.w / 2 - seat.x, t.y + t.h / 2 - seat.y)
        < Math.hypot(best.x + best.w / 2 - seat.x, best.y + best.h / 2 - seat.y) ? t : best
      ));
      for (const t of tables) {
        if (t === own) continue;
        const rect = { x0: t.x, x1: t.x + t.w, y0: t.y, y1: t.y + t.h };
        if (overlaps(fig, rect)) {
          expect(fig.feetY).toBeGreaterThan(t.y + t.h);
        }
      }
    }
  });

  it('each practice table seat is reachable from open floor', () => {
    for (const seat of seatsForRoom('agora-practice', 0).filter((s) => s.kind === 'table')) {
      const pts = reachableOpenPoints(seat);
      // The north-chair candidate (432,402) had only a 6-point
      // sliver — a seat that fiddly must never come back.
      expect(pts.length).toBeGreaterThan(50);
      const nearest = Math.min(...pts.map((p) => Math.hypot(p.x - seat.x, p.y - seat.y)));
      expect(nearest).toBeLessThanOrEqual(60);
    }
  });

  it('the overlays are gone: no table foreground copies anywhere', () => {
    expect(read('src/village/layouts/agoraPractice.js')).not.toContain('practiceTableOverlays');
    expect(read('src/village/layouts/agoraPractice.js')).not.toContain('practiceOverlayVisibleRect');
    expect(read('src/village/RoomLayout.js')).not.toContain('practiceTableOverlays');
    expect(read('src/village/RoomLayout.js')).not.toContain('_practiceTableOverlays');
    // setCrop was only ever used for the table overlays.
    expect(read('src/village/RoomLayout.js')).not.toContain('setCrop');
    expect(read('src/village/layouts/agoraPractice.js')).not.toContain('setCrop');
  });

  it('carries the v1.5 marker', () => {
    expect(read('src/village/seats.js')).toContain(MARKER_V15);
    expect(read('src/village/layouts/agoraPractice.js')).toContain(MARKER_V15);
    expect(read('src/village/RoomLayout.js')).toContain(MARKER_V15);
  });

  it('couches get no overlay (the couch sit works as-is)', () => {
    const seats = seatsForRoom('agora-practice', 0);
    expect(seats.filter((s) => s.kind === 'couch')).toHaveLength(2);
    expect(seats.filter((s) => s.kind === 'table')).toHaveLength(2);
  });
});

describe('live Agora: no seated figure overlaps another table', () => {
  it('a seated Milo never covers a neighbouring table there', () => {
    const ground = agora.floors.find((f) => f.id === 'ground');
    const tables = ground.zones.filter((z) => z.type === 'cafe_table');
    expect(tables).toHaveLength(4);
    // Code-drawn pedestal table footprint, conservative: the
    // top ellipse (centre y-8, 84x46) plus stem/base down to
    // y+38 — the ±60px box still covers the wider top.
    const footprint = (t) => ({ x0: t.x - 60, x1: t.x + 60, y0: t.y - 46, y1: t.y + 38 });
    const seats = seatsForRoom('agora-houston', 0).filter((s) => s.kind === 'table');
    expect(seats).toHaveLength(4);
    for (const seat of seats) {
      const sitHeight = miloSitChairDisplayHeight(120);
      const fig = seatedFigure(seat, sitHeight, miloSitChairFootDrop(sitHeight));
      // Her own table is the nearest table centre to the seat
      // (seats sit 45-50px off it, north for Tables 3/4, south
      // for Tables 1/2) — she sits in front of it, which is correct.
      const own = tables.reduce((best, t) =>
        (Math.hypot(t.x - seat.x, t.y - seat.y) < Math.hypot(best.x - seat.x, best.y - seat.y) ? t : best));
      for (const t of tables) {
        if (t === own) continue;
        expect(overlaps(fig, footprint(t))).toBe(false);
      }
    }
  });
});
