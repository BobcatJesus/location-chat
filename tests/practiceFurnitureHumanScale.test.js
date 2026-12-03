// practiceFurnitureHumanScale.test.js — Practice Furniture
// Resize v2 (`sq-practice-furniture-resize-v2`), now 1.45x
// under Practice Room Bigger v1 (`sq-practice-room-bigger-v1`).
//
// This file USED to test the v1 code couches (flat rectangles,
// reverted — the user called them horrible live), and then the
// revert itself (painted furniture, couch-fit 110). It now
// asserts the v2 resize, a different method entirely:
//
// The couches ARE the painted furniture: the teal couch and
// the mustard chair are CROPPED OUT of the reference
// illustration (`image-c3522aeb.png`, 1280x854) — halftone,
// shading, star pillow and plaid blanket intact — scaled up
// uniformly 1.45x and placed as image sprites over the
// painted couches (RoomLayout's practice branch, GROUND + 2,
// above the picture, below the actors). Same art, just
// bigger, so the edges blend instead of reading as flat
// blocks. The crops were composited onto the room image and
// eyeballed before shipping (see the kit report).
//
// HOW THE CROPS WERE CUT (image px, 1280x854 source):
// * Teal (40,355,395,605): blanket top to front bottom, west
//   arm to east arm. The monstera pot + leaf tips over its
//   top-east corner are ERASED to transparent in the crop, so
//   the PAINTED pot shows through in front of the couch.
// * Mustard, TWO pieces so the painted cactus stays in front:
//   main body (15,600,330,830) + east arm top
//   (330,600,435,685). The cactus is in neither crop — the
//   chair's east arm below y685 ends behind the plant, as in
//   the original. The shared cut (x 330) is hard above the
//   cactus, feathered below it, so no seam shows.
// * Outer crop edges are feathered ~7px, fading into the
//   identical art underneath. Uniform scale only (1.45x).
//
// Bigger v1 changed the ROOM, not the crops: the world is
// 704x700 now (picture still 704x470 on top, code-drawn wood
// floor below), the couches grew from 1.13x to 1.45x, and the
// mustard chair shifted south into the new space — so its
// footprint (8,365) starts BELOW the painted chair's top
// (y314): the painted top band hides behind the teal crop,
// which overlaps the mustard chair by 32px, as in the
// original painting (39px there).
//
// What is covered here:
// * The crop assets exist, are RGBA PNGs, and have the exact
//   pixel sizes the constants claim; the world rects are the
//   crops scaled 0.55 (room scale) x 1.45.
// * The new footprints/solids (teal notched around the
//   west-door exit strip, which stays walkable) and that the
//   crops cover the painted furniture completely.
// * Milo sits head-matched in the practice room (212 / 242,
//   head 58.1px) and fits the enlarged couches (chin just
//   above the back, feet on the floor).
// * The seats moved to the new furniture (couches + Table 1
//   north + Table 2 west, off the sleeping cat).
// * Painted Milo unchanged, west-door exit still works, live
//   Agora unchanged, marker in every changed source file.
// * RoomLayout draws the three crop sprites (not code art).

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  agoraPractice,
  PRACTICE_COUCH_TEAL,
  PRACTICE_COUCH_MUSTARD,
  PRACTICE_COUCH_TEAL_CROP,
  PRACTICE_COUCH_MUSTARD_MAIN_CROP,
  PRACTICE_COUCH_MUSTARD_TOP_CROP,
  PRACTICE_COUCH_SCALE,
  PRACTICE_WEST_DOOR_EXIT,
  PRACTICE_MILO,
  PRACTICE_ROOM_IMAGE_PATH,
  PRACTICE_COUCH_RESIZE_V2_MARKER,
  PRACTICE_ROOM_BIGGER_MARKER,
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
  PRACTICE_COUCH_RESIZE_V2_MARKER as MILO_MARKER,
} from '../src/village/miloState.js';
import {
  seatsForRoom,
  PRACTICE_COUCH_RESIZE_V2_MARKER as SEATS_MARKER,
} from '../src/village/seats.js';
import {
  RoomLayout,
  PRACTICE_COUCH_RESIZE_V2 as LAYOUT_MARKER,
} from '../src/village/RoomLayout.js';
import { agora } from '../src/village/layouts/agora.js';
import { DEPTH } from '../src/village/depth.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = (...parts) => readFileSync(join(HERE, '..', 'src', ...parts), 'utf8');
const MARKER = 'sq-practice-furniture-resize-v2';
const BIGGER_MARKER = 'sq-practice-room-bigger-v1';
const OLD_MARKER = 'sq-practice-furniture-human-scale-v1';

// Painted furniture extents (world px), grid-read off the
// reference image (`image-c3522aeb.png`, 1280x854 at 0.55):
// teal x 22..215, y 204..330; mustard x 11..209, y 314..446.
const PAINTED_TEAL = { x: 22, y: 204, w: 193, h: 126 };
const PAINTED_MUSTARD = { x: 11, y: 314, w: 198, h: 132 };
// Painted plants the crops leave in front (world px):
// monstera pot x 149..182, y 209..237; cactus x 165..201,
// y 393..458 (measured off the reference — the v2 test's
// y352 was wrong: the cactus body starts at image y714).
const MONSTERA_POT = { x: 149, y: 209, w: 33, h: 28 };
const CACTUS = { x: 165, y: 393, w: 36, h: 65 };

const rectsIntersect = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w
  && a.y < b.y + b.h && b.y < a.y + a.h;
const contains = (outer, inner, margin = 0) => inner.x >= outer.x + margin
  && inner.y >= outer.y + margin
  && inner.x + inner.w <= outer.x + outer.w - margin
  && inner.y + inner.h <= outer.y + outer.h - margin;

// PNG IHDR: width/height (bytes 16-23) and colour type
// (byte 25; 6 = RGBA). Proves the asset shipped and carries
// an alpha channel (the feather + the erased pot region).
function pngInfo(absPath) {
  const buf = readFileSync(absPath);
  expect(buf.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return {
    w: buf.readUInt32BE(16),
    h: buf.readUInt32BE(20),
    colourType: buf[25],
  };
}

// Minimal recording stand-in for a Phaser scene (same shape
// as agoraPracticeRoom.test.js's recorder, trimmed).
function recordingGraphics() {
  const calls = [];
  const o = { calls };
  o.fillStyle = () => o;
  o.lineStyle = () => o;
  for (const m of [
    'fillRect', 'fillCircle', 'fillPath', 'strokePath', 'lineBetween',
    'beginPath', 'moveTo', 'lineTo', 'closePath', 'strokeRect', 'strokeCircle',
    'fillEllipse', 'strokeEllipse', 'fillRoundedRect', 'strokeRoundedRect',
    'fillTriangle', 'fillPoints', 'strokePoints', 'arc', 'setDepth', 'setScrollFactor', 'setOrigin',
    'setPosition', 'setAlpha', 'setSize', 'setVisible', 'setDisplaySize',
    'setScale', 'clear', 'destroy',
  ]) {
    o[m] = (...args) => { calls.push({ method: m, args }); return o; };
  }
  return o;
}

function drawPracticeFloor() {
  const gfx = recordingGraphics();
  const images = [];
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
        const o = { x, y, key, displayW: null, displayH: null, depth: null, destroyed: false };
        o.setOrigin = () => o;
        o.setCrop = () => o;
        o.setDisplaySize = (w, h) => { o.displayW = w; o.displayH = h; return o; };
        o.setScale = () => o;
        o.setDepth = (d) => { o.depth = d; return o; };
        o.destroy = () => { o.destroyed = true; return o; };
        images.push(o);
        return o;
      },
    },
  };
  const layout = new RoomLayout(scene, agoraPractice);
  layout.drawFloor(0);
  return { layout, gfx, images };
}

describe('practice furniture resize v2: the painted couches, cropped and scaled', () => {
  it('the crop assets exist, are RGBA, and match the constants', () => {
    // Practice Room Bigger v1 (`sq-practice-room-bigger-v1`):
    // the crops are the same source rects, now scaled 1.45x
    // (the 1.13x grow was too subtle to see — "there just
    // isn't room" was the room, not the crop).
    expect(PRACTICE_COUCH_SCALE).toBe(1.45);
    expect(PRACTICE_ROOM_BIGGER_MARKER).toBe(BIGGER_MARKER);
    for (const crop of [
      PRACTICE_COUCH_TEAL_CROP,
      PRACTICE_COUCH_MUSTARD_MAIN_CROP,
      PRACTICE_COUCH_MUSTARD_TOP_CROP,
    ]) {
      const abs = join(HERE, '..', 'public', crop.path.replace(/^\//, ''));
      expect(existsSync(abs)).toBe(true);
      const info = pngInfo(abs);
      expect(info.colourType).toBe(6); // RGBA — feather + erased pot
      // The PNG is the crop already scaled 1.45x (PIL resize,
      // so within 1px of crop x 1.45, not exact Math.round).
      expect(Math.abs(info.w - crop.crop.w * PRACTICE_COUCH_SCALE)).toBeLessThanOrEqual(1);
      expect(Math.abs(info.h - crop.crop.h * PRACTICE_COUCH_SCALE)).toBeLessThanOrEqual(1);
      // The crop rects sit inside the 1280x854 reference.
      expect(crop.crop.x + crop.crop.w).toBeLessThanOrEqual(1280);
      expect(crop.crop.y + crop.crop.h).toBeLessThanOrEqual(854);
      // The world rect is the crop scaled 0.55 (room) x 1.45.
      expect(crop.w).toBe(Math.round(crop.crop.w * 0.55 * PRACTICE_COUCH_SCALE));
      expect(crop.h).toBe(Math.round(crop.crop.h * 0.55 * PRACTICE_COUCH_SCALE));
    }
    expect([PRACTICE_COUCH_TEAL_CROP.crop.w, PRACTICE_COUCH_TEAL_CROP.crop.h])
      .toEqual([355, 250]);
    expect([PRACTICE_COUCH_MUSTARD_MAIN_CROP.crop.w, PRACTICE_COUCH_MUSTARD_MAIN_CROP.crop.h])
      .toEqual([315, 230]);
    expect([PRACTICE_COUCH_MUSTARD_TOP_CROP.crop.w, PRACTICE_COUCH_MUSTARD_TOP_CROP.crop.h])
      .toEqual([105, 85]);
  });

  it('the footprints are the crops at 1.45x, and cover the painted couches', () => {
    expect(PRACTICE_COUCH_TEAL).toEqual({ x: 8, y: 198, w: 283, h: 199 });
    expect(PRACTICE_COUCH_MUSTARD).toEqual({ x: 8, y: 365, w: 335, h: 183 });
    expect(MILO_SIT_PRACTICE_COUCH_H).toBe(199);
    expect(MILO_SIT_PRACTICE_CHAIR_H).toBe(183);
    // Bigger than the painted couches in both dimensions.
    expect(PRACTICE_COUCH_TEAL.w).toBeGreaterThan(PAINTED_TEAL.w);
    expect(PRACTICE_COUCH_TEAL.h).toBeGreaterThan(PAINTED_TEAL.h);
    expect(PRACTICE_COUCH_MUSTARD.w).toBeGreaterThan(PAINTED_MUSTARD.w);
    expect(PRACTICE_COUCH_MUSTARD.h).toBeGreaterThan(PAINTED_MUSTARD.h);
    // ...and the painted couches hide completely behind them —
    // the teal one behind its own crop, the mustard one split
    // across two: its top band (y314..365) hides behind the
    // teal crop, which overlaps it by 32px, and the rest
    // (y365..446) behind its own bigger crop. That split is
    // the painting's own overlap, grown — the original
    // painting overlaps the two couches by 39px.
    expect(contains(PRACTICE_COUCH_TEAL, PAINTED_TEAL)).toBe(true);
    const mustardTopBand = { x: PAINTED_MUSTARD.x, y: PAINTED_MUSTARD.y,
      w: PAINTED_MUSTARD.w, h: 365 - PAINTED_MUSTARD.y };
    expect(contains(PRACTICE_COUCH_TEAL, mustardTopBand)).toBe(true);
    const mustardRest = { x: PAINTED_MUSTARD.x, y: 365,
      w: PAINTED_MUSTARD.w, h: PAINTED_MUSTARD.y + PAINTED_MUSTARD.h - 365 };
    expect(contains(PRACTICE_COUCH_MUSTARD, mustardRest)).toBe(true);
    // The two crop pieces tile the mustard footprint exactly.
    expect(PRACTICE_COUCH_MUSTARD_MAIN_CROP.x).toBe(PRACTICE_COUCH_MUSTARD.x);
    expect(PRACTICE_COUCH_MUSTARD_MAIN_CROP.y).toBe(PRACTICE_COUCH_MUSTARD.y);
    expect(PRACTICE_COUCH_MUSTARD_MAIN_CROP.w + PRACTICE_COUCH_MUSTARD_TOP_CROP.w)
      .toBe(PRACTICE_COUCH_MUSTARD.w);
    expect(PRACTICE_COUCH_MUSTARD_TOP_CROP.x)
      .toBe(PRACTICE_COUCH_MUSTARD_MAIN_CROP.x + PRACTICE_COUCH_MUSTARD_MAIN_CROP.w);
    // The plants are NOT covered by the crops: the monstera
    // pot sits in front of the teal couch's top-east corner
    // (erased in the crop), the cactus in front of the mustard
    // chair's east arm (left out of both mustard crops).
    expect(rectsIntersect(PRACTICE_COUCH_TEAL, MONSTERA_POT)).toBe(true);
    expect(rectsIntersect(PRACTICE_COUCH_MUSTARD, CACTUS)).toBe(true);
  });

  it('the teal solid is the back strip, notched around the exit strip', () => {
    const couches = agoraPractice.floors[0].zones.filter((z) => z.type === 'couch');
    // Teal in 3 rects (notch) + mustard in 1.
    expect(couches).toHaveLength(4);
    const strip = {
      x: PRACTICE_WEST_DOOR_EXIT.x, y: PRACTICE_WEST_DOOR_EXIT.y,
      w: PRACTICE_WEST_DOOR_EXIT.w, h: PRACTICE_WEST_DOOR_EXIT.h,
    };
    for (const c of couches) {
      expect(rectsIntersect(c, strip)).toBe(false);
    }
    // Practice Sit Trigger v1 (`sq-practice-sit-trigger-v1`):
    // the solids are BACK STRIPS only, not the full
    // footprints — the v2 solids were the whole painted
    // couches, and the mustard chair in front of the teal
    // couch walled off its whole front, so the nearest
    // open floor was 127px / 147px from the seats, outside
    // the old 120px sit radius. The art footprints above
    // are unchanged; only the blocking shrank, so the
    // player can walk right up to the seat. The notch
    // pieces tile the BACK strip: same outer bounds in x,
    // y198..258, with the exit strip cut out.
    const tealSolids = couches.filter((c) => c.y < 365);
    const minX = Math.min(...tealSolids.map((c) => c.x));
    const maxX = Math.max(...tealSolids.map((c) => c.x + c.w));
    const minY = Math.min(...tealSolids.map((c) => c.y));
    const maxY = Math.max(...tealSolids.map((c) => c.y + c.h));
    expect([minX, minY, maxX - minX, maxY - minY])
      .toEqual([8, 198, 283, 60]);
    const mustard = couches.find((c) => c.y === 365);
    expect([mustard.x, mustard.y, mustard.w, mustard.h]).toEqual([8, 365, 335, 66]);
    // The seat points sit OUTSIDE the (shrunk) solids now —
    // the player can stand on them — while the v2 solids
    // covered both seat points completely.
    for (const [sx, sy] of [[150, 315], [180, 482]]) {
      for (const c of couches) {
        expect(sx >= c.x && sx < c.x + c.w && sy >= c.y && sy < c.y + c.h).toBe(false);
      }
    }
    // 10 solids: bar + teal (3) + mustard + 2 tables + tree + jukebox + plant.
    const solids = agoraPractice.floors[0].zones
      .filter((z) => z.solid && z.type !== 'wall' && z.type !== 'wall_polygon');
    expect(solids).toHaveLength(10);
  });

  it('Milo sits head-matched in the practice room (212 / 242, head 58.1px)', () => {
    expect(MILO_SIT_DISPLAY_HEIGHT_PRACTICE).toBe(212);
    expect(MILO_SIT_CHAIR_DISPLAY_HEIGHT_PRACTICE).toBe(242);
    expect(miloSitDisplayHeight(PRACTICE_MILO_PLAYER_TARGET_HEIGHT)).toBe(212);
    expect(miloSitChairDisplayHeight(PRACTICE_MILO_PLAYER_TARGET_HEIGHT)).toBe(242);
    expect(miloSitDisplayHeight(244)).toBeLessThan(PRACTICE_MILO_PLAYER_TARGET_HEIGHT);
    expect(miloSitDisplayHeight(244)).toBeGreaterThan(120);
    // Standing head 183/768 at 244 = 58.1px; couch-sit head
    // 310/1131 at 212 = 58.1px; chair-sit head 296/1233 at
    // 242 = 58.1px.
    const practiceStandingHead = (183 * 244) / 768;
    const practiceHead = (MILO_SIT_HEAD_PX * 212) / MILO_SIT_SPRITE_H;
    expect(Math.abs(practiceHead - practiceStandingHead)).toBeLessThan(0.5);
    const practiceChairHead = (MILO_SIT_CHAIR_HEAD_PX * 242) / MILO_SIT_CHAIR_SPRITE_H;
    expect(Math.abs(practiceChairHead - practiceStandingHead)).toBeLessThan(0.5);
    expect(miloSitFootDrop(212)).toBe(32);
    expect(miloSitChairFootDrop(242)).toBe(36);
  });

  it('she fits the enlarged couches: chin just above the back, feet on the floor', () => {
    // Teal: back top y198, seat y315, front bottom y397.
    const practiceHeadTop = 315 + miloSitFootDrop(212) - 212;
    expect(practiceHeadTop).toBe(135);
    const practiceChin = practiceHeadTop + Math.round((MILO_SIT_HEAD_PX * 212) / MILO_SIT_SPRITE_H);
    expect(198 - practiceChin).toBeGreaterThanOrEqual(5);
    expect(198 - practiceChin).toBeLessThanOrEqual(30);
    expect(315 + miloSitFootDrop(212)).toBeLessThanOrEqual(397);
    // Mustard: back top y365, seat y482, front bottom y548.
    // The chair is lower than v1's code chair, so she shows
    // more torso above the back — chin 5px above it, like
    // sitting in a low-backed chair.
    const mustardHeadTop = 482 + miloSitFootDrop(212) - 212;
    const mustardChin = mustardHeadTop + Math.round((MILO_SIT_HEAD_PX * 212) / MILO_SIT_SPRITE_H);
    expect(365 - mustardChin).toBeGreaterThanOrEqual(5);
    expect(365 - mustardChin).toBeLessThanOrEqual(30);
    expect(482 + miloSitFootDrop(212)).toBeLessThanOrEqual(548);
  });

  it('the seats moved to the new furniture', () => {
    const seats = seatsForRoom('agora-practice', 0);
    const byId = Object.fromEntries(seats.map((s) => [s.id, s]));
    expect([byId['practice-couch-teal'].x, byId['practice-couch-teal'].y]).toEqual([150, 315]);
    expect([byId['practice-couch-mustard'].x, byId['practice-couch-mustard'].y]).toEqual([180, 482]);
    expect([byId['practice-table-1'].x, byId['practice-table-1'].y]).toEqual([407, 330]);
    expect([byId['practice-table-2'].x, byId['practice-table-2'].y]).toEqual([450, 424]);
  });

  it('RoomLayout draws the three crop sprites over the picture, below the actors', () => {
    const { layout, images } = drawPracticeFloor();
    expect(layout._practiceFurnitureImgs).toHaveLength(3);
    expect(typeof layout._drawPracticeFurniture).toBe('undefined');
    expect(layout._practiceFurnitureGfx).toBeUndefined();
    // Room picture + 3 crops.
    expect(images).toHaveLength(4);
    const crops = images.slice(1);
    expect(crops.map((c) => c.key)).toEqual([
      'agora-practice-couch-teal',
      'agora-practice-chair-mustard',
      'agora-practice-chair-mustard-top',
    ]);
    for (const c of crops) {
      expect(c.depth).toBe(DEPTH.GROUND + 2);
    }
    expect([crops[0].displayW, crops[0].displayH]).toEqual([283, 199]);
    expect([crops[1].displayW, crops[1].displayH]).toEqual([251, 183]);
    expect([crops[2].displayW, crops[2].displayH]).toEqual([84, 68]);
  });

  it('the west-door exit still works and the painted Milo is untouched', () => {
    expect(PRACTICE_WEST_DOOR_EXIT).toEqual({ x: 33, y: 212, w: 83, h: 25 });
    const door = agoraPractice.floors[0].zones
      .find((z) => z.type === 'door' && z.westDoorExit);
    expect(door).toBeDefined();
    expect(door.toFloor).toBe(1);
    const { layout } = drawPracticeFloor();
    expect(layout.checkEscalator(74, 224)?.toFloor).toBe(1);
    // Painted Milo: same face, talk point and image as ever.
    expect(PRACTICE_MILO.CLICK_CENTRE).toEqual({ x: 341, y: 91 });
    expect(PRACTICE_ROOM_IMAGE_PATH).toBe('/assets/sprites/agora-practice-room.jpg');
  });

  it('the live Agora is unchanged: human-scale furniture, head-matched sit', () => {
    const liveCouches = agora.floors[0].zones.filter((z) => z.type === 'couch');
    expect(liveCouches).toHaveLength(2);
    for (const c of liveCouches) {
      expect([c.w, c.h]).toEqual([220, 100]);
    }
    expect(miloSitDisplayHeight(120)).toBe(104);
    expect(miloSitChairDisplayHeight(120)).toBe(119);
  });

  it('the v2 marker is in every changed source file, the v1 marker in none', () => {
    expect(PRACTICE_COUCH_RESIZE_V2_MARKER).toBe(MARKER);
    expect(MILO_MARKER).toBe(MARKER);
    expect(SEATS_MARKER).toBe(MARKER);
    expect(LAYOUT_MARKER).toBe(MARKER);
    for (const parts of [
      ['village', 'layouts', 'agoraPractice.js'],
      ['village', 'miloState.js'],
      ['village', 'seats.js'],
      ['village', 'RoomLayout.js'],
      ['village', 'VillageScene.js'],
    ]) {
      const text = SRC(...parts);
      expect(text).toContain(MARKER);
      expect(text).not.toContain(OLD_MARKER);
      // Practice Room Bigger v1 (`sq-practice-room-bigger-v1`)
      // touched the same five files — its marker rides along.
      expect(text).toContain(BIGGER_MARKER);
    }
  });
});
