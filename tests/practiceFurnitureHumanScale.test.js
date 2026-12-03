// practiceFurnitureHumanScale.test.js — Practice Furniture
// Human Scale v1 (`sq-practice-furniture-human-scale-v1`).
//
// The user's point, Dec 2 (live Agora) and again testing the
// practice room: when a person sits, the legs fold — the total
// figure gets shorter, but the HEAD stays the same size. The
// live Agora's couches grew to 220x100 for that; the practice
// room kept the couch-fit 110 (head 30px vs 58.1px standing)
// because its furniture was PAINTED in the reference image
// and could not grow. This kit grows it: the painted couches
// are covered by LARGER code-drawn couches (RoomLayout's
// practice branch, in the reference style — teal with the star
// pillow + plaid blanket, mustard chair), so the practice sit
// poses go head-matched too: 212 couch / 242 chair, head
// 58.1px sitting and standing.
//
// HOW (no mask): the code couches are bigger than the painted
// ones in EVERY direction, so the painted furniture is hidden
// behind them completely — a mask underneath would be
// invisible, so there is none (deliberate, not forgotten).
// The art STEPS around the two painted plants instead of
// covering them: the teal back ends at x149 and the east arm
// starts lower (y240), so the painted monstera pot stays
// visible above the arm; the mustard east top stops at the
// cactus top (y352), so the painted cactus stays visible in
// front of the chair. The painted Milo, bar, tables, tree and
// plants are untouched — only the two couches are replaced.
//
// THE BAND CAP (honest limit): the west wall only has y198
// (door bottom) to y457 (floor edge) for BOTH couches, so the
// teal grows 107 -> 162 (+51%, not the live +67%) and the
// mustard 116 -> 176 (+52%). The two code couches overlap in
// screen space (mustard in front of teal, like the painting),
// so a Milo seated on the teal couch draws over the mustard
// chair's back — the same draw-over the room already does for
// every painted object. Her head is fully above the back and
// her feet are on the floor either way.
//
// What is covered here:
// * The new footprints and solids (teal notched around the
//   west-door exit strip, which stays walkable).
// * The art covers the painted furniture completely (measured
//   painted extents, grid-read off the reference image) and
//   steps around the monstera pot and the cactus.
// * Milo sits head-matched in the practice room (212 / 242,
//   head 58.1px) and fits the enlarged couches (chin just
//   above the back, feet on the floor).
// * The seats moved to the new furniture (couches + Table 1
//   north + Table 2 west, off the sleeping cat).
// * Painted Milo unchanged, west-door exit still works, live
//   Agora unchanged, marker in every changed source file.
// * RoomLayout draws the furniture above the picture and
//   below the actors.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  agoraPractice,
  PRACTICE_COUCH_TEAL,
  PRACTICE_COUCH_MUSTARD,
  PRACTICE_WEST_DOOR_EXIT,
  PRACTICE_MILO,
  PRACTICE_ROOM_IMAGE_PATH,
  PRACTICE_FURNITURE_HUMAN_SCALE_MARKER,
} from '../src/village/layouts/agoraPractice.js';
import {
  MILO_SIT_DISPLAY_HEIGHT_PRACTICE,
  MILO_SIT_CHAIR_DISPLAY_HEIGHT_PRACTICE,
  MILO_SIT_HEAD_PX,
  MILO_SIT_SPRITE_H,
  MILO_SIT_CHAIR_HEAD_PX,
  MILO_SIT_CHAIR_SPRITE_H,
  MILO_SIT_PRACTICE_COUCH_H,
  MILO_SIT_PRACTICE_CHAIR_H,
  PRACTICE_MILO_PLAYER_TARGET_HEIGHT,
  miloSitDisplayHeight,
  miloSitChairDisplayHeight,
  miloSitFootDrop,
  miloSitChairFootDrop,
} from '../src/village/miloState.js';
import { seatsForRoom } from '../src/village/seats.js';
import { agora } from '../src/village/layouts/agora.js';
import { RoomLayout } from '../src/village/RoomLayout.js';
import { DEPTH } from '../src/village/depth.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = (...parts) => readFileSync(join(HERE, '..', 'src', ...parts), 'utf8');
const MARKER = 'sq-practice-furniture-human-scale-v1';

// Painted furniture extents (world px), grid-read off the
// reference image (`image-c3522aeb.png` /
// `agora-practice-room.jpg`, 1280x854 at 0.55) and
// cross-checked against the v1 zone rects: teal back top
// ~y370 image (blanket top ~y365), front bottom ~y600,
// west arm ~x40, east arm ~x390; mustard back top ~y570,
// front bottom ~y810, west ~x20, east arm ~x380.
const PAINTED_TEAL = { x: 22, y: 204, w: 193, h: 126 };
const PAINTED_MUSTARD = { x: 11, y: 314, w: 198, h: 132 };
// Painted plants the art steps around (world px, same read):
// monstera pot x 149..182, y 209..237; cactus x 165..215,
// y 352..440.
const MONSTERA_POT = { x: 149, y: 209, w: 33, h: 28 };
const CACTUS = { x: 165, y: 352, w: 50, h: 88 };

const rectsIntersect = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w
  && a.y < b.y + b.h && b.y < a.y + a.h;
const contains = (outer, inner, margin = 0) => inner.x >= outer.x + margin
  && inner.y >= outer.y + margin
  && inner.x + inner.w <= outer.x + outer.w - margin
  && inner.y + inner.h <= outer.y + outer.h - margin;

describe('practice furniture human scale: the couches grew', () => {
  it('teal couch is 212x162 now, not 176x107', () => {
    expect(PRACTICE_COUCH_TEAL).toEqual({ x: 8, y: 198, w: 212, h: 162 });
    expect(MILO_SIT_PRACTICE_COUCH_H).toBe(162);
    // Bigger in both dimensions than the painted 176x107.
    expect(PRACTICE_COUCH_TEAL.w).toBeGreaterThan(176);
    expect(PRACTICE_COUCH_TEAL.h).toBeGreaterThan(107);
  });

  it('mustard chair is 212x176 now, not 187x116', () => {
    expect(PRACTICE_COUCH_MUSTARD).toEqual({ x: 8, y: 281, w: 212, h: 176 });
    expect(MILO_SIT_PRACTICE_CHAIR_H).toBe(176);
    expect(PRACTICE_COUCH_MUSTARD.w).toBeGreaterThan(187);
    expect(PRACTICE_COUCH_MUSTARD.h).toBeGreaterThan(116);
  });

  it('the teal solid is the footprint notched around the exit strip', () => {
    const ground = agoraPractice.floors[0];
    const couches = ground.zones.filter((z) => z.type === 'couch');
    // Three teal pieces + one mustard rect.
    expect(couches).toHaveLength(4);
    const tealSolids = couches.filter((z) => z.y + z.h <= 360);
    expect(tealSolids).toHaveLength(3);
    expect(tealSolids).toContainEqual(
      { type: 'couch', x: 8, y: 198, w: 25, h: 39, label: 'Couch', solid: true },
    );
    expect(tealSolids).toContainEqual(
      { type: 'couch', x: 116, y: 198, w: 104, h: 39, label: 'Couch', solid: true },
    );
    expect(tealSolids).toContainEqual(
      { type: 'couch', x: 8, y: 237, w: 212, h: 123, label: 'Couch', solid: true },
    );
    // Together they are the footprint minus the exit strip:
    // union x 8..220, y 198..360, with the strip
    // (33..116, 212..237) left open.
    for (const s of tealSolids) {
      expect(s.x).toBeGreaterThanOrEqual(PRACTICE_COUCH_TEAL.x);
      expect(s.x + s.w).toBeLessThanOrEqual(PRACTICE_COUCH_TEAL.x + PRACTICE_COUCH_TEAL.w);
      expect(s.y).toBeGreaterThanOrEqual(PRACTICE_COUCH_TEAL.y);
      expect(s.y + s.h).toBeLessThanOrEqual(PRACTICE_COUCH_TEAL.y + PRACTICE_COUCH_TEAL.h);
    }
    const mustardSolid = couches.find((z) => z.y === 281);
    expect(mustardSolid).toEqual(
      { type: 'couch', x: 8, y: 281, w: 212, h: 176, label: 'Couch', solid: true },
    );
  });

  it('the west-door exit strip stays walkable: no solid touches it', () => {
    expect(PRACTICE_WEST_DOOR_EXIT).toEqual({ x: 33, y: 212, w: 83, h: 25 });
    const ground = agoraPractice.floors[0];
    const solids = ground.zones.filter((z) => z.solid && z.type !== 'wall' && z.type !== 'wall_polygon');
    for (const s of solids) {
      expect(rectsIntersect(PRACTICE_WEST_DOOR_EXIT, s)).toBe(false);
    }
    // The strip is the floor in front of the painted door:
    // the teal back top (y198) is exactly the door bottom,
    // so the couch never covers the door itself.
    expect(PRACTICE_COUCH_TEAL.y).toBe(198);
  });

  it('the code art covers the painted furniture completely — no mask needed', () => {
    // The art footprints contain the painted extents with
    // margin on every side, so no painted couch peeks out
    // around the code art. (The margin is thin on the
    // mustard's west edge — 3px — because the painted chair
    // already reaches the room's west edge.)
    expect(contains(PRACTICE_COUCH_TEAL, PAINTED_TEAL, 2)).toBe(true);
    expect(contains(PRACTICE_COUCH_MUSTARD, PAINTED_MUSTARD, 2)).toBe(true);
  });

  it('the art steps around the monstera pot and the cactus', () => {
    // Teal art = back (8,198,141,162) + east arm
    // (149,240,71,120). The pot (149..182, 209..237) is east
    // of the back and above the arm — outside both rects.
    const tealBack = { x: 8, y: 198, w: 141, h: 162 };
    const tealArm = { x: 149, y: 240, w: 71, h: 120 };
    expect(rectsIntersect(tealBack, MONSTERA_POT)).toBe(false);
    expect(rectsIntersect(tealArm, MONSTERA_POT)).toBe(false);
    // Mustard art = main (8,281,157,176) + east top
    // (165,281,55,71). The cactus (165..215, 352..440) is
    // east of the main block and below the east top.
    const mustardMain = { x: 8, y: 281, w: 157, h: 176 };
    const mustardEastTop = { x: 165, y: 281, w: 55, h: 71 };
    expect(rectsIntersect(mustardMain, CACTUS)).toBe(false);
    expect(rectsIntersect(mustardEastTop, CACTUS)).toBe(false);
  });
});

describe('practice furniture human scale: Milo sits head-matched', () => {
  it('couch sit is 212: the same 58.1px head sitting and standing', () => {
    expect(MILO_SIT_DISPLAY_HEIGHT_PRACTICE).toBe(212);
    expect(miloSitDisplayHeight(PRACTICE_MILO_PLAYER_TARGET_HEIGHT)).toBe(212);
    const standingHead = (183 * 244) / 768;
    const sitHead = (MILO_SIT_HEAD_PX * 212) / MILO_SIT_SPRITE_H;
    expect(Math.abs(sitHead - standingHead)).toBeLessThan(0.5);
    expect(sitHead).toBeGreaterThan(57);
    // Seated she is still SHORTER than standing (legs folded).
    expect(212).toBeLessThan(244);
  });

  it('chair sit is 242: the same 58.1px head sitting and standing', () => {
    expect(MILO_SIT_CHAIR_DISPLAY_HEIGHT_PRACTICE).toBe(242);
    expect(miloSitChairDisplayHeight(PRACTICE_MILO_PLAYER_TARGET_HEIGHT)).toBe(242);
    const standingHead = (183 * 244) / 768;
    const sitHead = (MILO_SIT_CHAIR_HEAD_PX * 242) / MILO_SIT_CHAIR_SPRITE_H;
    expect(Math.abs(sitHead - standingHead)).toBeLessThan(0.5);
    expect(sitHead).toBeGreaterThan(57);
    expect(242).toBeLessThan(244);
  });

  it('seated Milo fits the enlarged teal couch: chin above the back, feet on the floor', () => {
    const seat = seatsForRoom('agora-practice', 0).find((s) => s.id === 'practice-couch-teal');
    expect([seat.x, seat.y]).toEqual([113, 301]);
    const sitHeight = miloSitDisplayHeight(244);
    const headTop = seat.y + miloSitFootDrop(sitHeight) - sitHeight;
    const chin = headTop + Math.round((MILO_SIT_HEAD_PX * sitHeight) / MILO_SIT_SPRITE_H);
    expect(headTop).toBe(121);
    // Chin 19px above the 198 back top — head just above the
    // back, not towering 159px over it (v1) or shrunk to fit.
    expect(PRACTICE_COUCH_TEAL.y - chin).toBeGreaterThanOrEqual(5);
    expect(PRACTICE_COUCH_TEAL.y - chin).toBeLessThanOrEqual(30);
    // Feet on the floor in front of the couch front (360).
    expect(seat.y + miloSitFootDrop(sitHeight)).toBe(333);
    expect(seat.y + miloSitFootDrop(sitHeight))
      .toBeLessThanOrEqual(PRACTICE_COUCH_TEAL.y + PRACTICE_COUCH_TEAL.h);
  });

  it('seated Milo fits the enlarged mustard chair the same way', () => {
    const seat = seatsForRoom('agora-practice', 0).find((s) => s.id === 'practice-couch-mustard');
    expect([seat.x, seat.y]).toEqual([113, 395]);
    const sitHeight = miloSitDisplayHeight(244);
    const headTop = seat.y + miloSitFootDrop(sitHeight) - sitHeight;
    const chin = headTop + Math.round((MILO_SIT_HEAD_PX * sitHeight) / MILO_SIT_SPRITE_H);
    expect(headTop).toBe(215);
    // Chin 8px above the 281 back top.
    expect(PRACTICE_COUCH_MUSTARD.y - chin).toBeGreaterThanOrEqual(5);
    expect(PRACTICE_COUCH_MUSTARD.y - chin).toBeLessThanOrEqual(30);
    // Feet on the floor in front of the chair front (457).
    expect(seat.y + miloSitFootDrop(sitHeight)).toBe(427);
    expect(seat.y + miloSitFootDrop(sitHeight))
      .toBeLessThanOrEqual(PRACTICE_COUCH_MUSTARD.y + PRACTICE_COUCH_MUSTARD.h);
  });

  it('the table seats fit the head-matched chair pose too', () => {
    const seats = seatsForRoom('agora-practice', 0);
    const t1 = seats.find((s) => s.id === 'practice-table-1');
    const t2 = seats.find((s) => s.id === 'practice-table-2');
    expect([t1.x, t1.y]).toEqual([407, 330]);
    expect([t2.x, t2.y]).toEqual([450, 424]);
    const sitHeight = miloSitChairDisplayHeight(244);
    expect(sitHeight).toBe(242);
    // Table 1: feet 366, 8px clear of the lower table's top (374).
    expect(t1.y + miloSitChairFootDrop(sitHeight)).toBe(366);
    // Table 2: feet 460, just south of its own table (bottom 457), on open floor.
    expect(t2.y + miloSitChairFootDrop(sitHeight)).toBe(460);
    // Heads above their own tables' tops (297 / 374).
    expect(t1.y + miloSitChairFootDrop(sitHeight) - sitHeight).toBeLessThan(297);
    expect(t2.y + miloSitChairFootDrop(sitHeight) - sitHeight).toBeLessThan(374);
  });

  it('couch seats sit inside the new art footprints', () => {
    const seats = seatsForRoom('agora-practice', 0);
    const teal = seats.find((s) => s.id === 'practice-couch-teal');
    const mustard = seats.find((s) => s.id === 'practice-couch-mustard');
    for (const [seat, couch] of [[teal, PRACTICE_COUCH_TEAL], [mustard, PRACTICE_COUCH_MUSTARD]]) {
      expect(seat.x).toBeGreaterThanOrEqual(couch.x);
      expect(seat.x).toBeLessThanOrEqual(couch.x + couch.w);
      expect(seat.y).toBeGreaterThanOrEqual(couch.y);
      expect(seat.y).toBeLessThanOrEqual(couch.y + couch.h);
    }
  });
});

describe('practice furniture human scale: scope', () => {
  it('the painted Milo behind the bar is unchanged', () => {
    // The ORIGINAL image — v1.2's masked version stays
    // reverted. No code Milo NPC, no mask, no replacement.
    expect(PRACTICE_ROOM_IMAGE_PATH).toBe('/assets/sprites/agora-practice-room.jpg');
    expect(PRACTICE_ROOM_IMAGE_PATH).not.toContain('v12');
    expect(PRACTICE_MILO.CLICK_CENTRE).toEqual({ x: 341, y: 91 });
    const employees = agoraPractice.floors[0].zones.filter((z) => z.type === 'employee');
    expect(employees).toHaveLength(0);
  });

  it('the live Agora is unchanged: 220x100 couches, 104/119 sit', () => {
    const couches = agora.floors[0].zones.filter((z) => z.type === 'couch');
    expect(couches).toHaveLength(2);
    expect([couches[0].x, couches[0].y, couches[0].w, couches[0].h]).toEqual([230, 330, 220, 100]);
    expect([couches[1].x, couches[1].y, couches[1].w, couches[1].h]).toEqual([230, 450, 220, 100]);
    expect(miloSitDisplayHeight(120)).toBe(104);
    expect(miloSitChairDisplayHeight(120)).toBe(119);
    const liveSeats = seatsForRoom('agora-houston', 0);
    expect(liveSeats.find((s) => s.id === 'agora-couch-teal')).toMatchObject({ x: 340, y: 380 });
    expect(liveSeats.find((s) => s.id === 'agora-couch-mustard')).toMatchObject({ x: 340, y: 500 });
  });

  it('the marker is in every changed source file', () => {
    expect(PRACTICE_FURNITURE_HUMAN_SCALE_MARKER).toBe(MARKER);
    for (const file of [
      ['village', 'miloState.js'],
      ['village', 'layouts', 'agoraPractice.js'],
      ['village', 'seats.js'],
      ['village', 'RoomLayout.js'],
    ]) {
      expect(SRC(...file)).toContain(MARKER);
    }
  });
});

// Recording stand-in for a Phaser Graphics object (same shape
// as the practice-room tests' recorder, trimmed to what
// drawFloor needs here).
function recordingGraphics() {
  const calls = [];
  let fill = null;
  const o = { calls };
  o.fillStyle = (color, alpha) => { fill = color; calls.push({ method: 'fillStyle', args: [color, alpha], fill }); return o; };
  o.lineStyle = (width, color, alpha) => { calls.push({ method: 'lineStyle', args: [width, color, alpha], fill }); return o; };
  for (const m of [
    'fillRect', 'fillCircle', 'fillPath', 'strokePath', 'lineBetween',
    'beginPath', 'moveTo', 'lineTo', 'closePath', 'strokeRect', 'strokeCircle',
    'fillEllipse', 'strokeEllipse', 'fillRoundedRect', 'strokeRoundedRect',
    'fillTriangle', 'fillPoints', 'strokePoints', 'arc', 'setDepth', 'setScrollFactor', 'setOrigin',
    'setPosition', 'setAlpha', 'setSize', 'setVisible', 'setDisplaySize',
    'setScale', 'clear', 'destroy',
  ]) {
    o[m] = (...args) => { calls.push({ method: m, args, fill }); return o; };
  }
  return o;
}

function drawPracticeFloor() {
  const gfx = recordingGraphics();
  const scene = {
    roomId: 'agora-practice',
    roomName: 'Agora Practice',
    sys: {},
    textures: {
      exists: () => true,
      get: () => ({ getSourceImage: () => ({ width: 100, height: 100 }) }),
    },
    add: {
      graphics: () => gfx,
      text: () => {
        const o = {};
        for (const m of ['setOrigin', 'setPosition', 'setAlpha', 'setDepth', 'setSize', 'setVisible', 'setScrollFactor', 'destroy']) o[m] = () => o;
        return o;
      },
      image: (x, y, key) => {
        const o = { x, y, key };
        o.setOrigin = () => o;
        o.setDisplaySize = () => o;
        o.setDepth = (d) => { o.depth = d; return o; };
        o.destroy = () => o;
        return o;
      },
    },
  };
  const layout = new RoomLayout(scene, agoraPractice);
  layout.drawFloor(0);
  return { layout, gfx };
}

describe('practice furniture human scale: RoomLayout draws it', () => {
  it('draws the two couches above the picture and below the actors', () => {
    const { layout, gfx } = drawPracticeFloor();
    expect(layout._practiceFurnitureGfx).not.toBeNull();
    // The furniture graphics object sits at GROUND + 2: above
    // the picture (GROUND + 1), below the actors (ACTOR_MIN 0).
    const depths = gfx.calls.filter((c) => c.method === 'setDepth').map((c) => c.args[0]);
    expect(depths).toContain(DEPTH.GROUND + 2);
    // Both couch colours are painted, in the reference palette.
    const fills = gfx.calls.filter((c) => c.method === 'fillStyle').map((c) => c.args[0]);
    expect(fills).toContain(0x457e86); // teal couch
    expect(fills).toContain(0xf6b649); // mustard chair
    expect(fills).toContain(0x35636b); // teal front face
    expect(fills).toContain(0xd99a2e); // mustard front face
    // The star pillow is drawn (a 5-point star polygon).
    const stars = gfx.calls.filter((c) => c.method === 'fillPoints');
    expect(stars.some((s) => s.args[0].length === 10)).toBe(true);
  });

  it('draws the teal back and the mustard main block at the footprint rects', () => {
    const { gfx } = drawPracticeFloor();
    const rects = gfx.calls.filter((c) => c.method === 'fillRect').map((c) => c.args);
    // Teal back (8,198,141,162) and mustard main (8,281,157,176).
    expect(rects).toContainEqual([8, 198, 141, 162]);
    expect(rects).toContainEqual([8, 281, 157, 176]);
    // The stepped parts: teal east arm, mustard east top.
    expect(rects).toContainEqual([149, 240, 71, 120]);
    expect(rects).toContainEqual([165, 281, 55, 71]);
  });
});
