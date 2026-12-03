// miloSitTableDepth.test.js — TABLE DEPTH for seated Milo
// (Milo Sit v1.3, `sq-milo-sit-v1.3`, placement fixed in v1.4,
// `sq-milo-sit-v1.4`).
//
// The user, on screenshot `image-c2f201f9.png`: "the sitting
// animation blocks the other table. the table should block the
// view of her legs."
//
// What the screenshot shows: a Milo seated at the practice
// room's UPPER table (seat 374,382, feet at y399) draws ON TOP
// of the LOWER table's painted top (rect 341..495, 374..457) —
// her shoes land on the lower table's coffee cup. The practice
// room's whole scene is ONE flat background image, so nothing
// in it can ever occlude an avatar.
//
// The fix is y-sorted foreground copies of the two painted
// tables (see practiceTableOverlays in layouts/agoraPractice.js
// and the overlay creation in RoomLayout.drawFloor): each
// table's own rect, cropped out of the SAME illustration
// texture and drawn again at depth ACTOR_MIN + its bottom y —
// the same depth rule avatars use (ACTOR_MIN + feet y). So a
// foreground table draws IN FRONT of a seated avatar's legs
// behind it, while a seated avatar in front of a table draws
// over it. The pose, the size and the couch sit are unchanged.
//
// v1.4 ROOT CAUSE — why v1.3 did not fix it live (screenshot
// `image-e2c86982.png`, her shoes STILL on the lower table):
// Phaser's `setCrop` does NOT resize the Game Object (Crop
// docs: it "does not change its size, dimensions, physics body
// or hit area, it just changes what is shown") and
// `setDisplaySize` scales from the FULL frame's realWidth /
// realHeight (1280x854). v1.3 placed each overlay at its table
// rect's centre at the rect's display size (154x83), so scale
// was 0.120 x 0.097 and the cropped region rendered at
// 280 x 0.120 = ~34px wide, 151 x 0.097 = ~15px tall, offset
// to (416..449, 440..455) — a sliver nowhere near her legs
// (x 351..397, y 289..399). The depth was never the problem
// (lower overlay 457 > her feet 399). v1.4 places each overlay
// at the FULL background size/position (centre 352,235,
// display 704x470), so scale is 0.55 and the crop renders
// exactly on the table rect. `practiceOverlayVisibleRect`
// computes the rendered rect from Phaser's crop semantics,
// and these tests assert it equals the table rect — v1.3's
// tests only checked the crop/display numbers as written,
// which is why they passed while the game showed nothing.
//
// What is covered here:
// * The overlay geometry: two overlays, one per painted table,
//   crop = rect / 0.55 (±1px rounding), display = rect, depth
//   = bottom y (391 upper, 457 lower).
// * The reported case: seated at the upper table, her feet
//   are inside the lower table's rect and the lower overlay
//   (457) is deeper than her feet y (399) — so the lower table
//   covers her legs, while her head (top 289) stays above the
//   overlay's top edge (374) and visible.
// * The reverse case: seated at the lower table, her feet y
//   (441) is deeper than the upper overlay (391) — she draws
//   OVER the upper table, as she should (she is in front of
//   it) — while the lower overlay still covers her legs below
//   its top edge (374), head top 331 visible above it.
// * Couches get no overlay (the couch sit works as-is).
// * The LIVE Agora needs no overlay: its tables are pedestals
//   spaced ~180px apart, and no seated figure there overlaps
//   any OTHER table — a seated Milo there sits SOUTH of her
//   own table, in front of it, which is already correct.
// * The scene wiring, by source-pattern checks: RoomLayout
//   creates the overlays with setCrop at ACTOR_MIN + depthY
//   and destroys them on redraw, and avatars sort by
//   ACTOR_MIN + feet y (VillageScene).

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  PRACTICE_ROOM_SCALE,
  PRACTICE_TABLE_OVERLAY_MARKER,
  PRACTICE_TABLE_OVERLAY_V14_MARKER,
  practiceTableOverlays,
  practiceOverlayVisibleRect,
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

const MARKER = 'sq-milo-sit-v1.3';
const MARKER_V14 = 'sq-milo-sit-v1.4';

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
  };
}

function overlaps(a, b) {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

describe('practice table foreground overlays (sq-milo-sit-v1.3)', () => {
  it('has one overlay per painted table, at the table rect', () => {
    const ovs = practiceTableOverlays();
    expect(ovs).toHaveLength(2);
    expect(ovs.map((o) => o.label)).toEqual(['Table 1', 'Table 2']);
    // Upper table zone (700,540,280,170) at 1:1 -> (385,297,154,94).
    expect(ovs[0].rect).toEqual({ x: 385, y: 297, w: 154, h: 94 });
    // Lower table zone (620,680,280,150) at 1:1 -> (341,374,154,83).
    expect(ovs[1].rect).toEqual({ x: 341, y: 374, w: 154, h: 83 });
    // Depth sort keys: the tables' bottom edges.
    expect(ovs[0].depthY).toBe(391);
    expect(ovs[1].depthY).toBe(457);
  });

  it('crops the same rect out of the illustration (world / 0.55, ±1px)', () => {
    for (const ov of practiceTableOverlays()) {
      // ±1 source px: Math.round on both sides of the 0.55 scale.
      for (const k of ['x', 'y', 'w', 'h']) {
        expect(Math.abs(ov.crop[k] - ov.rect[k] / PRACTICE_ROOM_SCALE)).toBeLessThanOrEqual(1);
      }
      // v1.4 (`sq-milo-sit-v1.4`): placed at the FULL background
      // size/position — centre (352,235), display 704x470 — so
      // the crop, not the placement, does the cutting.
      expect(ov.centre).toEqual({ x: 352, y: 235 });
      expect(ov.display).toEqual({ w: 704, h: 470 });
    }
  });

  it('v1.4: the overlay RENDERS on the table rect (Phaser crop semantics)', () => {
    // This is the test v1.3 was missing: it asserted the crop /
    // display numbers as written, which passed while the game
    // rendered a ~34x15 sliver. practiceOverlayVisibleRect
    // applies Phaser's actual rules — setCrop does not resize,
    // setDisplaySize scales from the full 1280x854 frame — so
    // the visible rect is crop x (display / frame).
    for (const ov of practiceTableOverlays()) {
      const vis = practiceOverlayVisibleRect(ov);
      for (const k of ['x', 'y', 'w', 'h']) {
        expect(Math.abs(vis[k] - ov.rect[k])).toBeLessThanOrEqual(1);
      }
    }
  });

  it('v1.3 regression: placing the overlay at the table rect renders a sliver, not the table', () => {
    // The v1.3 placement, replayed through the same Phaser
    // semantics: centre = rect centre, display = rect size.
    // Scale is then 154/1280 x 83/854, so the 280x151 crop
    // renders ~34x15, offset to (416..449, 440..455) — nowhere
    // near the seated figure's legs (x 351..397, y 289..399).
    // If this ever passes again, the fix has regressed.
    const ov = practiceTableOverlays()[1]; // lower table
    const v13 = {
      centre: { x: ov.rect.x + ov.rect.w / 2, y: ov.rect.y + ov.rect.h / 2 },
      display: { w: ov.rect.w, h: ov.rect.h },
      crop: ov.crop,
    };
    const vis = practiceOverlayVisibleRect(v13);
    expect(vis.w).toBeLessThan(40);
    expect(vis.h).toBeLessThan(20);
    // And it does not cover the upper-table seat's feet (399).
    expect(vis.y).toBeGreaterThan(399);
  });

  it('carries the v1.4 marker', () => {
    expect(PRACTICE_TABLE_OVERLAY_V14_MARKER).toBe(MARKER_V14);
  });

  it('seated at the UPPER table, the LOWER table covers her legs', () => {
    const ovs = practiceTableOverlays();
    const seat = seatsForRoom('agora-practice', 0).find((s) => s.id === 'practice-table-1');
    const sitHeight = miloSitChairDisplayHeight(PRACTICE_MILO_PLAYER_TARGET_HEIGHT);
    const fig = seatedFigure(seat, sitHeight, miloSitChairFootDrop(sitHeight));
    expect(sitHeight).toBe(110);
    expect(fig.feetY).toBe(399);
    // Her feet are INSIDE the lower table's rect — that is the
    // reported bug (screenshot image-c2f201f9.png: shoes on the
    // lower table's coffee cup).
    const lower = ovs[1];
    expect(fig.feetY).toBeGreaterThan(lower.rect.y);
    expect(fig.feetY).toBeLessThan(lower.rect.y + lower.rect.h);
    expect(seat.x).toBeGreaterThan(lower.rect.x);
    expect(seat.x).toBeLessThan(lower.rect.x + lower.rect.w);
    // The lower overlay draws deeper than her feet, so it covers them.
    expect(lower.depthY).toBeGreaterThan(fig.feetY);
    // v1.4: and the overlay actually RENDERS over her feet — its
    // visible rect is the lower table rect, which contains them.
    const vis = practiceOverlayVisibleRect(lower);
    expect(seat.x).toBeGreaterThanOrEqual(vis.x);
    expect(seat.x).toBeLessThanOrEqual(vis.x + vis.w);
    expect(fig.feetY).toBeGreaterThanOrEqual(vis.y);
    expect(fig.feetY).toBeLessThanOrEqual(vis.y + vis.h);
    // But her head stays above the overlay's top edge — visible.
    expect(fig.y0).toBe(289);
    expect(fig.y0).toBeLessThan(lower.rect.y);
  });

  it('seated at the LOWER table, she draws over the UPPER table', () => {
    const ovs = practiceTableOverlays();
    const seat = seatsForRoom('agora-practice', 0).find((s) => s.id === 'practice-table-2');
    const sitHeight = miloSitChairDisplayHeight(PRACTICE_MILO_PLAYER_TARGET_HEIGHT);
    const fig = seatedFigure(seat, sitHeight, miloSitChairFootDrop(sitHeight));
    expect(fig.feetY).toBe(441);
    // She is in front of (south of) the upper table, so she draws over it.
    expect(fig.feetY).toBeGreaterThan(ovs[0].depthY);
    // And the lower table still covers her legs below its top edge.
    expect(ovs[1].depthY).toBeGreaterThan(fig.feetY);
    expect(fig.y0).toBe(331);
    expect(fig.y0).toBeLessThan(ovs[1].rect.y);
  });

  it('couches get no overlay', () => {
    const ovs = practiceTableOverlays();
    expect(ovs.every((o) => o.label.startsWith('Table'))).toBe(true);
  });

  it('marker is exported from the practice layout', () => {
    expect(PRACTICE_TABLE_OVERLAY_MARKER).toBe(MARKER);
  });
});

describe('live Agora: no seated figure overlaps another table', () => {
  it('a seated Milo never covers a neighbouring table there', () => {
    const ground = agora.floors.find((f) => f.id === 'ground');
    const tables = ground.zones.filter((z) => z.type === 'cafe_table');
    expect(tables).toHaveLength(4);
    // Code-drawn pedestal table footprint, conservative: the
    // top ellipse (centre y-8, rx 60, ry 38) plus stem/base
    // down to y+38.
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

describe('scene wiring (source patterns)', () => {
  it('RoomLayout creates the overlays with setCrop at ACTOR_MIN + depthY', () => {
    const src = read('src/village/RoomLayout.js');
    expect(src).toContain(MARKER);
    expect(src).toContain('practiceTableOverlays');
    expect(src).toContain('img.setCrop(ov.crop.x, ov.crop.y, ov.crop.w, ov.crop.h)');
    expect(src).toContain('.setDepth(DEPTH.ACTOR_MIN + ov.depthY)');
    // Same texture as the background — a pixel-identical copy.
    expect(src).toContain('PRACTICE_ROOM_IMAGE_KEY');
  });

  it('RoomLayout destroys the overlays on redraw and on destroy', () => {
    const src = read('src/village/RoomLayout.js');
    const destroyLine = '_practiceTableOverlays?.forEach((o) => o?.destroy?.());';
    expect(src.split(destroyLine).length - 1).toBeGreaterThanOrEqual(2);
    expect(src).toContain('this._practiceTableOverlays = [];');
  });

  it('avatars sort by ACTOR_MIN + feet y — the same rule the overlays use', () => {
    const src = read('src/village/VillageScene.js');
    expect(src).toContain('this.player.avatar.setDepth(DEPTH.ACTOR_MIN + Math.round(this.player.gy))');
  });

  it('couch sit is unchanged: no overlay, same seat map', () => {
    const seats = seatsForRoom('agora-practice', 0);
    expect(seats.filter((s) => s.kind === 'couch')).toHaveLength(2);
    expect(seats.filter((s) => s.kind === 'table')).toHaveLength(2);
  });
});
