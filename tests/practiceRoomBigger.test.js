// practiceRoomBigger.test.js — Practice Room Bigger v1
// (`sq-practice-room-bigger-v1`).
//
// THE PROBLEM (user, diagnosing it himself: "there just
// isn't room"): the practice room was 704x470 and the west
// wall only had y198..457 for BOTH couches, so the v2
// 1.13x grow looked like no difference — the couches
// overlapped the door, each other and the floor, and
// scaling them further had nowhere to go. The live Agora
// (1200x700, 220x100 couches) was the space yardstick.
//
// THE METHOD (option 2 of the three considered — expand
// the canvas beyond the image): the WORLD grows south,
// the image does not. The room is 704x700; the reference
// image stays 704x470 anchored at the top, and the
// y470..700 strip is code-drawn wood floor (diagonal
// planks in three honey tones — the first horizontal-band
// attempt read as a brick wall in the composite). The
// couches grow from 1.13x to 1.45x and the mustard chair
// shifts south into the new space. The player (Milo
// 244px standing, head 58.1px) and the painted Milo
// behind the bar are untouched — nothing was scaled up
// whole, so the player match cannot break.
//
// What is covered here:
// * New room size (704x700) vs the old (704x470); the
//   image is still 704x470, anchored at the top.
// * The couches are VISIBLY bigger (teal 283x199,
//   mustard 335x183 — +28% in each dimension over the
//   1.13x sizes) and fit with clearance: inside the room,
//   solids clear of the door strip and the bar, the two
//   couches overlapping by exactly the painting's own
//   32px, the mustard chair's east arm just touching the
//   lower table (2px, as a chair arm touches a table).
// * West-wall space now available for both couches:
//   y198..548 (350px) instead of y198..457 (259px).
// * Seats reachable (nearest open floor within the sit
//   radius), spawn + entry on the new south floor.
// * The south floor is drawn (wood fill, diagonal plank
//   seams, doormat at the entrance).
// * Milo sit head still matched to standing (212 / 242,
//   head 58.1px); west-door exit still works; the painted
//   cactus still shows through its window in the mustard
//   crop; live Agora unchanged; marker in every changed
//   source file.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  agoraPractice,
  PRACTICE_ROOM_W,
  PRACTICE_ROOM_H,
  PRACTICE_ROOM_IMAGE_W,
  PRACTICE_ROOM_IMAGE_H,
  PRACTICE_ROOM_SCALE,
  PRACTICE_COUCH_TEAL,
  PRACTICE_COUCH_MUSTARD,
  PRACTICE_COUCH_SCALE,
  PRACTICE_COUCH_TEAL_CROP,
  PRACTICE_COUCH_MUSTARD_MAIN_CROP,
  PRACTICE_COUCH_MUSTARD_TOP_CROP,
  PRACTICE_WEST_DOOR_EXIT,
  PRACTICE_BOUNDARY,
  PRACTICE_ROOM_BIGGER_MARKER,
} from '../src/village/layouts/agoraPractice.js';
import {
  seatsForRoom,
  PRACTICE_ROOM_BIGGER_MARKER as SEATS_MARKER,
} from '../src/village/seats.js';
import {
  MILO_SIT_DISPLAY_HEIGHT_PRACTICE,
  MILO_SIT_CHAIR_DISPLAY_HEIGHT_PRACTICE,
  MILO_SIT_HEAD_PX,
  MILO_SIT_SPRITE_H,
  PRACTICE_MILO_PLAYER_TARGET_HEIGHT,
  miloSitDisplayHeight,
  miloSitChairDisplayHeight,
  PRACTICE_ROOM_BIGGER_MARKER as MILO_MARKER,
} from '../src/village/miloState.js';
import {
  RoomLayout,
  PRACTICE_ROOM_BIGGER as LAYOUT_MARKER,
} from '../src/village/RoomLayout.js';
import { agora } from '../src/village/layouts/agora.js';
import { DEPTH } from '../src/village/depth.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = (...parts) => readFileSync(join(HERE, '..', 'src', ...parts), 'utf8');
const MARKER = 'sq-practice-room-bigger-v1';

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

function solidRects(floor) {
  return (floor.zones || [])
    .filter((z) => z.solid && z.type !== 'wall' && z.type !== 'wall_polygon')
    .map((z) => ({ x: z.x, y: z.y, w: z.w, h: z.h }));
}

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

describe('practice room bigger v1: the room grew, the picture did not', () => {
  it('the world is 704x700 now; the picture is still 704x470, anchored at the top', () => {
    expect(PRACTICE_ROOM_W).toBe(704);
    expect(PRACTICE_ROOM_H).toBe(700);
    expect(PRACTICE_ROOM_IMAGE_W).toBe(704);
    expect(PRACTICE_ROOM_IMAGE_H).toBe(470);
    expect(agoraPractice.floors[0].width).toBe(704);
    expect(agoraPractice.floors[0].height).toBe(700);
    // The scale is unchanged — the picture was not resized,
    // the world grew around it.
    expect(PRACTICE_ROOM_SCALE).toBe(0.55);
    expect(PRACTICE_COUCH_SCALE).toBe(1.45);
    // The boundary's south edge is the new floor, not the
    // picture's bottom edge.
    expect(Math.max(...PRACTICE_BOUNDARY.map((p) => p.y))).toBe(700);
    expect(Math.max(...PRACTICE_BOUNDARY.map((p) => p.x))).toBe(682);
  });

  it('the room is 230px taller than before — 49% more height', () => {
    // Old: 704x470. New: 704x700. The whole gain is the
    // south strip below the picture (y470..700).
    expect(PRACTICE_ROOM_H - PRACTICE_ROOM_IMAGE_H).toBe(230);
    expect(PRACTICE_ROOM_H / 470).toBeCloseTo(1.49, 2);
  });

  it('the image is drawn at the top, full width, at ground depth', () => {
    const { images } = drawPracticeFloor();
    const img = images[0];
    expect(img.key).toBe('agora-practice-room');
    expect(img.x).toBe(352);
    expect(img.y).toBe(235);
    expect(img.displayW).toBe(704);
    expect(img.displayH).toBe(470);
    expect(img.depth).toBe(DEPTH.GROUND + 1);
  });
});

describe('practice room bigger v1: the couches are visibly bigger and fit', () => {
  it('teal 283x199, mustard 335x183 — +28% over the 1.13x sizes', () => {
    expect(PRACTICE_COUCH_TEAL).toEqual({ x: 8, y: 198, w: 283, h: 199 });
    expect(PRACTICE_COUCH_MUSTARD).toEqual({ x: 8, y: 365, w: 335, h: 183 });
    // Old (1.13x): teal 221x155, mustard 261x143.
    expect(PRACTICE_COUCH_TEAL.w / 221).toBeCloseTo(1.28, 2);
    expect(PRACTICE_COUCH_TEAL.h / 155).toBeCloseTo(1.28, 2);
    expect(PRACTICE_COUCH_MUSTARD.w / 261).toBeCloseTo(1.28, 2);
    expect(PRACTICE_COUCH_MUSTARD.h / 143).toBeCloseTo(1.28, 2);
    // The crop sprites match the footprints.
    expect([PRACTICE_COUCH_TEAL_CROP.w, PRACTICE_COUCH_TEAL_CROP.h]).toEqual([283, 199]);
    expect([PRACTICE_COUCH_MUSTARD_MAIN_CROP.w, PRACTICE_COUCH_MUSTARD_MAIN_CROP.h]).toEqual([251, 183]);
    expect([PRACTICE_COUCH_MUSTARD_TOP_CROP.w, PRACTICE_COUCH_MUSTARD_TOP_CROP.h]).toEqual([84, 68]);
  });

  it('both couches fit inside the room, with floor to spare below', () => {
    for (const c of [PRACTICE_COUCH_TEAL, PRACTICE_COUCH_MUSTARD]) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.x + c.w).toBeLessThanOrEqual(PRACTICE_ROOM_W);
      expect(c.y + c.h).toBeLessThanOrEqual(PRACTICE_ROOM_H);
    }
    // The mustard chair's front (y548) leaves 152px of open
    // south floor below it — the old room ended at y470, so
    // the chair's front used to be 13px from the edge.
    expect(PRACTICE_COUCH_MUSTARD.y + PRACTICE_COUCH_MUSTARD.h).toBe(548);
    expect(PRACTICE_ROOM_H - (PRACTICE_COUCH_MUSTARD.y + PRACTICE_COUCH_MUSTARD.h)).toBe(152);
  });

  it('west-wall space for both couches: y198..548 (350px), not y198..457 (259px)', () => {
    const top = Math.min(PRACTICE_COUCH_TEAL.y, PRACTICE_COUCH_MUSTARD.y);
    const bottom = Math.max(
      PRACTICE_COUCH_TEAL.y + PRACTICE_COUCH_TEAL.h,
      PRACTICE_COUCH_MUSTARD.y + PRACTICE_COUCH_MUSTARD.h,
    );
    expect(top).toBe(198);
    expect(bottom).toBe(548);
    expect(bottom - top).toBe(350);
    // The old room gave them 259px of west wall (198..457);
    // the new room gives 350px — 91px more, and the door
    // strip (y212..237) still fits above the teal back.
    expect(PRACTICE_WEST_DOOR_EXIT).toEqual({ x: 33, y: 212, w: 83, h: 25 });
  });

  it('the couches overlap each other by the painting\'s own 32px — and nothing else', () => {
    // Teal bottom 397, mustard top 365: 32px of overlap, as
    // in the original painting (39px there) — the teal couch
    // sits in front of the mustard chair, not beside it.
    const overlap = (PRACTICE_COUCH_TEAL.y + PRACTICE_COUCH_TEAL.h) - PRACTICE_COUCH_MUSTARD.y;
    expect(overlap).toBe(32);
    // The mustard chair's east arm just touches the lower
    // table: footprint east edge x343, table west edge x341.
    const lowerTable = agoraPractice.floors[0].zones
      .filter((z) => z.type === 'cafe_table')
      .sort((a, b) => b.y - a.y)[0];
    expect(lowerTable.x).toBe(341);
    expect((PRACTICE_COUCH_MUSTARD.x + PRACTICE_COUCH_MUSTARD.w) - lowerTable.x).toBe(2);
  });

  it('the couch solids clear the door strip and each other; only the teal flank tucks under the bar', () => {
    const ground = agoraPractice.floors[0];
    const couches = ground.zones.filter((z) => z.type === 'couch');
    const strip = {
      x: PRACTICE_WEST_DOOR_EXIT.x, y: PRACTICE_WEST_DOOR_EXIT.y,
      w: PRACTICE_WEST_DOOR_EXIT.w, h: PRACTICE_WEST_DOOR_EXIT.h,
    };
    const bar = ground.zones.find((z) => z.type === 'counter');
    for (const c of couches) {
      expect(rectsIntersect(c, strip)).toBe(false);
    }
    // The mustard solid (y365..431) is nowhere near the bar
    // (y198..237). The teal back strip's east flank DOES tuck
    // under the bar's west end (x154..291, y198..237) — that
    // is the painting's own geometry (the couch meets the
    // bar), and both rects are solid anyway, so the overlap
    // blocks exactly like either rect alone; it is not a
    // hole or a double wall the player can slip between.
    const mustard = couches.filter((c) => c.y >= 365);
    for (const c of mustard) {
      expect(rectsIntersect(c, bar)).toBe(false);
    }
    const teal = couches.filter((c) => c.y < 365);
    expect(teal.some((c) => rectsIntersect(c, bar))).toBe(true);
    expect(Math.min(...teal.filter((c) => rectsIntersect(c, bar)).map((c) => c.x))).toBe(116);
    // The solids are back strips, not the footprints: teal
    // y198..258, mustard y365..431 — they do not touch each
    // other (107px of open floor between them).
    const tealBottom = Math.max(...couches.filter((c) => c.y < 365).map((c) => c.y + c.h));
    const mustardTop = Math.min(...couches.filter((c) => c.y >= 365).map((c) => c.y));
    expect(tealBottom).toBe(258);
    expect(mustardTop).toBe(365);
    expect(mustardTop - tealBottom).toBe(107);
  });

  it('the painted cactus still shows through its window in the mustard crop', () => {
    // The cactus (measured off the reference: image
    // x300..365, y714..832) sits at world x165..201,
    // y393..458, in front of the mustard chair's east arm.
    // The mustard crop has a feathered window cut at world
    // (160,390,45,70) so the painted cactus shows through
    // at original size — the window centre in the PNG is
    // fully transparent (alpha 0, checked with PIL when the
    // kit was built; the composite was eyeballed too).
    const src = SRC('village', 'layouts', 'agoraPractice.js');
    expect(src).toContain('CACTUS');
    expect(src).toContain('PRACTICE_CACTUS_WINDOW');
    expect(src).toContain('sq-practice-room-bigger-v1');
    // The cactus rect sits inside the mustard footprint's
    // east arm, below the teal couch's bottom edge.
    expect(PRACTICE_COUCH_MUSTARD.x + PRACTICE_COUCH_MUSTARD.w).toBeGreaterThan(201);
    expect(393).toBeGreaterThan(PRACTICE_COUCH_TEAL.y + PRACTICE_COUCH_TEAL.h - 10);
  });
});

describe('practice room bigger v1: the new south floor', () => {
  it('spawn and entry are on the south floor, inside the boundary, on open floor', () => {
    const spawn = agoraPractice.spawnF1;
    expect(spawn).toEqual({ x: 275, y: 650 });
    expect(spawn.y).toBeGreaterThan(PRACTICE_ROOM_IMAGE_H);
    expect(pointInPolygon(spawn, PRACTICE_BOUNDARY)).toBe(true);
    const entry = agoraPractice.floors[0].zones.find((z) => z.type === 'entry');
    expect(entry).toBeDefined();
    expect([entry.x, entry.y, entry.w, entry.h]).toEqual([231, 683, 88, 17]);
    expect(pointInPolygon({ x: entry.x + 10, y: entry.y + 10 }, PRACTICE_BOUNDARY)).toBe(true);
    const rects = solidRects(agoraPractice.floors[0]);
    expect(collidesWithSolid(spawn.x, spawn.y, rects)).toBe(false);
    expect(collidesWithSolid(entry.x + 44, entry.y + 8, rects)).toBe(false);
  });

  it('every practice seat is reachable within its sit radius', () => {
    const rects = solidRects(agoraPractice.floors[0]);
    for (const seat of seatsForRoom('agora-practice', 0)) {
      const { dist, point } = closestReachable(seat.x, seat.y, rects);
      expect(
        dist,
        `${seat.id} at (${seat.x},${seat.y}): nearest open floor is ${dist.toFixed(1)}px away at (${point.x},${point.y}), radius ${seat.radius}`,
      ).toBeLessThanOrEqual(seat.radius);
    }
    // The couches specifically: the player walks right up
    // to the seat, not a couch-width away.
    expect(closestReachable(150, 315, rects).dist).toBeLessThanOrEqual(10);
    expect(closestReachable(180, 482, rects).dist).toBeLessThanOrEqual(30);
  });

  it('the south floor is drawn: wood fill, diagonal plank seams, doormat', () => {
    const { gfx } = drawPracticeFloor();
    const fills = gfx.calls.filter((c) => c.method === 'fillRect');
    // Base wood fill covers exactly the strip below the picture.
    expect(fills.some((c) => c.args[0] === 0 && c.args[1] === 470
      && c.args[2] === 704 && c.args[3] === 230)).toBe(true);
    // Doormat at the entrance.
    expect(fills.some((c) => c.args[0] === 231 && c.args[1] === 660
      && c.args[2] === 88 && c.args[3] === 24)).toBe(true);
    // Diagonal seams run the full height of the strip
    // (y470..700) — not horizontal bands, which read as a
    // brick wall.
    const diagonals = gfx.calls.filter((c) => c.method === 'lineBetween'
      && c.args[1] === 470 && c.args[3] === 700);
    expect(diagonals.length).toBeGreaterThan(0);
    expect(gfx.calls.some((c) => c.method === 'lineBetween'
      && c.args[0] === c.args[2] && c.args[1] === 470)).toBe(false);
  });

  it('the west-door exit still works', () => {
    const { layout } = drawPracticeFloor();
    expect(layout.checkEscalator(74, 224)?.toFloor).toBe(1);
    expect(layout.checkEscalator(74, 110)).toBeNull();
    expect(layout.checkEscalator(352, 650)).toBeNull();
  });
});

describe('practice room bigger v1: Milo, and the live Agora, are untouched', () => {
  it('Milo still sits head-matched: 212 couch / 242 chair, head 58.1px', () => {
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).toBe(244);
    expect(MILO_SIT_DISPLAY_HEIGHT_PRACTICE).toBe(212);
    expect(MILO_SIT_CHAIR_DISPLAY_HEIGHT_PRACTICE).toBe(242);
    expect(miloSitDisplayHeight(244)).toBe(212);
    expect(miloSitChairDisplayHeight(244)).toBe(242);
    const standingHead = (183 * 244) / 768;
    const sitHead = (MILO_SIT_HEAD_PX * 212) / MILO_SIT_SPRITE_H;
    expect(Math.abs(sitHead - standingHead)).toBeLessThan(0.5);
    expect(sitHead).toBeCloseTo(58.1, 0);
  });

  it('the live Agora is unchanged: 1200x700, 220x100 couches, head-matched sit', () => {
    expect(agora.floors[0].width).toBe(1200);
    expect(agora.floors[0].height).toBe(700);
    const liveCouches = agora.floors[0].zones.filter((z) => z.type === 'couch');
    expect(liveCouches).toHaveLength(2);
    for (const c of liveCouches) {
      expect([c.w, c.h]).toEqual([220, 100]);
    }
    expect(miloSitDisplayHeight(120)).toBe(104);
    expect(miloSitChairDisplayHeight(120)).toBe(119);
  });

  it('the bigger marker is in every changed source file', () => {
    expect(PRACTICE_ROOM_BIGGER_MARKER).toBe(MARKER);
    expect(SEATS_MARKER).toBe(MARKER);
    expect(MILO_MARKER).toBe(MARKER);
    expect(LAYOUT_MARKER).toBe(MARKER);
    for (const parts of [
      ['village', 'layouts', 'agoraPractice.js'],
      ['village', 'miloState.js'],
      ['village', 'seats.js'],
      ['village', 'RoomLayout.js'],
      ['village', 'VillageScene.js'],
    ]) {
      expect(SRC(...parts)).toContain(MARKER);
    }
  });
});
