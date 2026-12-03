// agoraPracticeRoom.test.js — Agora Practice Room v1.1
// (`sq-practice-room-v1.1`).
//
// The practice room is the user's reference illustration
// (`image-c3522aeb.png`): the whole 1280x854 picture as the
// ground-floor background — but SCALED DOWN by 0.55, so the
// furniture matches the normal ~52px player instead of
// dwarfing it (v1 drew it 1:1 and the player came out very,
// very tiny — screenshot `image-4fed4fa8.png`). The WORLD is
// 704x700 (Practice Room Bigger v1,
// `sq-practice-room-bigger-v1` — the picture itself is still
// 704x470, anchored at the top, with code-drawn wood floor
// below it); every zone, Milo hit area and the exit strip in
// the picture is the v1 1:1 measurement × 0.55. The player is
// NOT resized, and the live Agora ground floor is untouched
// by this kit — these tests pin that the practice room exists
// and works, that the live Agora is still 1200x700 with Milo
// at 120px, and that pickLayout still returns the live Agora
// layout for 'agora-houston'.
//
// The module reads globalThis.localStorage (guarded) — tests
// install the same Map-backed stub the bread-shop tests use.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  PRACTICE_ROOM_MARKER,
  PRACTICE_ROOM_ID,
  PRACTICE_ROOM_NAME,
  PRACTICE_ROOM_IMAGE_KEY,
  PRACTICE_ROOM_IMAGE_PATH,
  PRACTICE_ROOM_SCALE,
  PRACTICE_IMAGE_W,
  PRACTICE_IMAGE_H,
  PRACTICE_ROOM_W,
  PRACTICE_ROOM_H,
  PRACTICE_ROOM_IMAGE_W,
  PRACTICE_ROOM_IMAGE_H,
  PRACTICE_ROOM_BIGGER_MARKER,
  PRACTICE_MILO,
  PRACTICE_COUCH_TEAL_CROP,
  PRACTICE_COUCH_MUSTARD_MAIN_CROP,
  PRACTICE_COUCH_MUSTARD_TOP_CROP,
  PRACTICE_WEST_DOOR_EXIT,
  PRACTICE_BOUNDARY,
  isPaintedMiloTalkPoint,
  isPaintedMiloClick,
  isPaintedMiloOrderRange,
  agoraPractice,
} from '../src/village/layouts/agoraPractice.js';
import { agora, GROUND_FLOOR_W, GROUND_FLOOR_H } from '../src/village/layouts/agora.js';
import { MILO_DISPLAY_HEIGHT } from '../src/village/miloState.js';
import { pickLayout } from '../src/village/layoutPicker.js';
import { RoomLayout, PRACTICE_ROOM_V1_MARKER } from '../src/village/RoomLayout.js';
import { isOpenAccessRoom } from '../src/accessPolicy.js';
import { ROOMS, getAllRooms } from '../rooms/rooms.js';
import { DEPTH } from '../src/village/depth.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const IMAGE_ABS = join(HERE, '..', 'public', PRACTICE_ROOM_IMAGE_PATH.replace(/^\//, ''));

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

function solidZones(floor) {
  // Same rule as RoomLayout._isZoneSolid: wall zones are the
  // room perimeter, not furniture.
  return (floor.zones || []).filter((z) => z.solid && z.type !== 'wall' && z.type !== 'wall_polygon');
}

// Recording stand-in for a Phaser Graphics object (same shape
// as the west-wall tests' recorder, trimmed to what drawFloor
// needs here).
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

const recordedTexts = [];
function chainableText(x, y, text) {
  if (typeof text === 'string') recordedTexts.push({ x, y, text });
  const o = {};
  for (const m of ['setOrigin', 'setPosition', 'setAlpha', 'setDepth', 'setSize', 'setVisible', 'setScrollFactor', 'destroy']) o[m] = () => o;
  return o;
}

const recordedImages = [];
function chainableImage(x, y, key) {
  const o = { x, y, key, displayW: null, displayH: null, depth: null, crop: null, destroyed: false };
  o.setOrigin = () => o;
  o.setCrop = (cx, cy, cw, ch) => { o.crop = { x: cx, y: cy, w: cw, h: ch }; return o; };
  o.setDisplaySize = (w, h) => { o.displayW = w; o.displayH = h; return o; };
  o.setScale = () => o;
  o.setDepth = (d) => { o.depth = d; return o; };
  o.destroy = () => { o.destroyed = true; return o; };
  recordedImages.push(o);
  return o;
}

function drawLayoutWithRecorder(roomId, roomName, layoutObj, floorIndex) {
  const gfx = recordingGraphics();
  const scene = {
    roomId,
    roomName,
    sys: {},
    textures: {
      exists: () => true,
      get: () => ({ getSourceImage: () => ({ width: 100, height: 100 }) }),
    },
    add: {
      graphics: () => gfx,
      text: (x, y, text, style) => chainableText(x, y, text, style),
      image: (x, y, key) => chainableImage(x, y, key),
    },
  };
  const layout = new RoomLayout(scene, layoutObj);
  layout.drawFloor(floorIndex);
  return { layout, gfx, images: recordedImages };
}

let prevLocalStorage;
let prevWindow;
beforeEach(() => {
  recordedTexts.length = 0;
  recordedImages.length = 0;
  const store = {};
  prevLocalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  prevWindow = globalThis.window;
});
afterEach(() => {
  if (prevLocalStorage === undefined) delete globalThis.localStorage;
  else globalThis.localStorage = prevLocalStorage;
  if (prevWindow === undefined) delete globalThis.window;
  else globalThis.window = prevWindow;
});

describe('marker and identity', () => {
  it('carries the practice-room kit marker', () => {
    expect(PRACTICE_ROOM_MARKER).toBe('sq-practice-room-v1.1');
    expect(PRACTICE_ROOM_V1_MARKER).toBe('sq-practice-room-v1.1');
    expect(agoraPractice.marker).toBe('sq-practice-room-v1.1');
  });

  it('is its own room, not the live Agora', () => {
    expect(PRACTICE_ROOM_ID).toBe('agora-practice');
    expect(PRACTICE_ROOM_NAME).toBe('Agora Practice');
    expect(agoraPractice.id).toBe('agora-practice');
    expect(agoraPractice.id).not.toBe(agora.id);
    expect(agora.id).toBe('agora-houston');
  });

  it('is the reference image scaled down 0.55: picture 704x470 in a 704x700 world', () => {
    expect(PRACTICE_ROOM_SCALE).toBe(0.55);
    expect(PRACTICE_IMAGE_W).toBe(1280);
    expect(PRACTICE_IMAGE_H).toBe(854);
    // Practice Room Bigger v1 (`sq-practice-room-bigger-v1`):
    // the WORLD is 704x700; the PICTURE is still 704x470,
    // anchored at the top, with code-drawn wood floor below.
    expect(PRACTICE_ROOM_W).toBe(704);
    expect(PRACTICE_ROOM_H).toBe(700);
    expect(PRACTICE_ROOM_IMAGE_W).toBe(704);
    expect(PRACTICE_ROOM_IMAGE_H).toBe(470);
    expect(agoraPractice.floors[0].width).toBe(704);
    expect(agoraPractice.floors[0].height).toBe(700);
    // Aspect preserved — the picture is smaller, not warped.
    expect(Math.abs((PRACTICE_ROOM_IMAGE_W / PRACTICE_ROOM_IMAGE_H) - (1280 / 854))).toBeLessThan(0.01);
    expect(PRACTICE_ROOM_BIGGER_MARKER).toBe('sq-practice-room-bigger-v1');
    expect(PRACTICE_ROOM_IMAGE_KEY).toBe('agora-practice-room');
    // v1.3: back to the ORIGINAL image with the painted Milo —
    // v1.2's masked version (agora-practice-room-v12.jpg) is
    // reverted; the original barista stays behind the bar.
    expect(PRACTICE_ROOM_IMAGE_PATH).toBe('/assets/sprites/agora-practice-room.jpg');
    expect(PRACTICE_ROOM_IMAGE_PATH).not.toContain('v12');
  });

  it('ships the reference image as a real asset', () => {
    expect(existsSync(IMAGE_ABS)).toBe(true);
    const bytes = readFileSync(IMAGE_ABS);
    // JPEG magic bytes, and big enough to be the full illustration.
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1]).toBe(0xd8);
    expect(bytes.length).toBeGreaterThan(100000);
  });
});

describe('scale yardsticks: the player and the live Agora are untouched', () => {
  it('the live Agora ground floor is still 1200x700', () => {
    expect(GROUND_FLOOR_W).toBe(1200);
    expect(GROUND_FLOOR_H).toBe(700);
    expect(agora.floors[0].width).toBe(1200);
    expect(agora.floors[0].height).toBe(700);
  });

  it('the live Milo is still 120px tall — the yardstick the scale was picked from', () => {
    expect(MILO_DISPLAY_HEIGHT).toBe(120);
    // v1.3 correction (`sq-human-avatar-milo-v1.3`): the painted Milo's VISIBLE height (~215px
    // at 1:1) is head + shoulders only, NOT her full height —
    // it must never be compared to a player's full body. The
    // head is the yardstick: painted head 108px, ~59px at 0.55,
    // so a head-matched Milo player is 244px in this room (see
    // humanAvatarMilo.test.js). The painted Milo stays in the
    // picture — v1.2's masked image + code NPC are reverted.
    expect(Math.round(215 * PRACTICE_ROOM_SCALE)).toBe(118);
  });

  it('the practice layout defines no player/avatar size override', () => {
    expect(agoraPractice.playerScale).toBeUndefined();
    expect(agoraPractice.avatarScale).toBeUndefined();
    expect(agoraPractice.avatarTargetHeight).toBeUndefined();
  });

  it('every practice coordinate in the picture is the v1 1:1 value x 0.55', () => {
    // Spot-check the scaled constants against the v1 numbers
    // (Math.round, as in the layout's s()). The spawn is NOT
    // one of them any more — Practice Room Bigger v1 moved it
    // to the new south floor (275,650), off the picture.
    expect(PRACTICE_MILO.CLICK_CENTRE).toEqual({ x: Math.round(620 * 0.55), y: Math.round(165 * 0.55) });
    expect(PRACTICE_MILO.TALK_POINT).toEqual({ x: Math.round(615 * 0.55), y: Math.round(380 * 0.55) });
    expect(PRACTICE_WEST_DOOR_EXIT).toEqual({
      x: Math.round(60 * 0.55), y: Math.round(385 * 0.55),
      w: Math.round(150 * 0.55), h: Math.round(45 * 0.55),
    });
  });
});

describe('ground floor geometry (measured from the reference, scaled 0.55)', () => {
  const ground = agoraPractice.floors[0];

  it('has two floors: ground + patio', () => {
    expect(agoraPractice.floors).toHaveLength(2);
    expect(agoraPractice.floors[1].id).toBe('patio');
    expect(agoraPractice.floors[1].outdoor).toBe(true);
  });

  it('spawns inside the walkable boundary, on open floor', () => {
    const spawn = agoraPractice.spawnF1;
    // Practice Room Bigger v1 (`sq-practice-room-bigger-v1`):
    // the spawn is on the new south floor, just north of the
    // entrance at the room's south edge — not the picture's
    // bottom edge (275,440) any more.
    expect(spawn).toEqual({ x: 275, y: 650 });
    expect(pointInPolygon(spawn, PRACTICE_BOUNDARY)).toBe(true);
    for (const s of solidZones(ground)) {
      expect(rectsIntersect(
        { x: spawn.x, y: spawn.y, w: 1, h: 1 },
        { x: s.x, y: s.y, w: s.w, h: s.h },
      )).toBe(false);
    }
  });

  it('has the coffee bar as an interact counter, solid, with a Bar label', () => {
    const bar = ground.zones.find((z) => z.type === 'counter');
    expect(bar).toBeDefined();
    expect(bar.interact).toBe(true);
    expect(bar.solid).toBe(true);
    expect(bar.label).toMatch(/Bar/i);
    // The painted counter's front face in the illustration, x 0.55.
    expect(bar.x).toBe(154);
    expect(bar.y).toBe(198);
    expect(bar.w).toBe(286);
    expect(bar.h).toBe(39);
  });

  it('has NO code Milo employee zone — the painted Milo is the barista (v1.3 reverts v1.2)', () => {
    // v1.3 (`sq-human-avatar-milo-v1.3`): the painted Milo is
    // back in the original image, so no code Milo NPC stands
    // at the bar — a code sprite there floated in front of the
    // counter instead of being part of the bar environment.
    // Talking to her works through the painted-Milo fallback
    // (click her face / press E near the bar).
    const employees = ground.zones.filter((z) => z.type === 'employee');
    expect(employees).toHaveLength(0);
  });

  it('has NO notice board, poster, portrait or rug zones — the picture carries them', () => {
    const types = ground.zones.map((z) => z.type);
    expect(types).not.toContain('notice_board');
    expect(types).not.toContain('poster');
    expect(types).not.toContain('portrait');
    expect(types).not.toContain('rug');
  });

  it('keeps the painted furniture solid, so the player cannot walk through it', () => {
    const solids = solidZones(ground);
    // Bar + teal couch (3 rects: the back strip below the exit
    // strip plus a flank on each side of it — Practice Sit
    // Trigger v1 shrank the couch solids to their backs so the
    // player can walk right up to the seat; the art
    // footprints are unchanged) + mustard chair (back strip
    // only) + 2 tables + tree + jukebox + plant.
    expect(solids.length).toBe(10);
    for (const s of solids) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.x + s.w).toBeLessThanOrEqual(PRACTICE_ROOM_W);
      expect(s.y + s.h).toBeLessThanOrEqual(PRACTICE_ROOM_H);
    }
  });

  it('west door exit: inside the boundary, clear of solids, goes to the patio', () => {
    const exit = ground.zones.find((z) => z.type === 'door' && z.westDoorExit);
    expect(exit).toBeDefined();
    expect(exit.toFloor).toBe(1);
    expect(exit.solid).toBe(false);
    expect(exit.x).toBe(PRACTICE_WEST_DOOR_EXIT.x);
    expect(exit.y).toBe(PRACTICE_WEST_DOOR_EXIT.y);
    expect(PRACTICE_WEST_DOOR_EXIT).toEqual({ x: 33, y: 212, w: 83, h: 25 });
    // The whole strip is walkable floor.
    expect(pointInPolygon({ x: exit.x + 10, y: exit.y + 10 }, PRACTICE_BOUNDARY)).toBe(true);
    expect(pointInPolygon({ x: exit.x + exit.w - 10, y: exit.y + exit.h - 10 }, PRACTICE_BOUNDARY)).toBe(true);
    for (const s of solidZones(ground)) {
      expect(rectsIntersect(exit, { x: s.x, y: s.y, w: s.w, h: s.h })).toBe(false);
    }
  });

  it('patio return door goes back to the ground floor', () => {
    const patio = agoraPractice.floors[1];
    const back = patio.zones.find((z) => z.type === 'door' && z.toFloor === 0);
    expect(back).toBeDefined();
    expect(back.label).toMatch(/Inside/);
  });

  it('patio is the live Agora patio, reused verbatim', () => {
    expect(agoraPractice.floors[1].zones).toBe(agora.floors[2].zones);
    expect(agoraPractice.floors[1].spawn).toBe(agora.floors[2].spawn);
  });
});

describe('painted Milo (no sprite — the illustration IS Milo)', () => {
  it('her face, talk point and panel anchor are inside the picture', () => {
    for (const p of [PRACTICE_MILO.CLICK_CENTRE, PRACTICE_MILO.TALK_POINT, PRACTICE_MILO.PANEL_ANCHOR]) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(PRACTICE_ROOM_W);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(PRACTICE_ROOM_H);
    }
    // Her face is behind the bar, up in the picture; the talk
    // point is on the floor in front of the bar.
    expect(PRACTICE_MILO.CLICK_CENTRE).toEqual({ x: 341, y: 91 });
    expect(PRACTICE_MILO.CLICK_CENTRE.y).toBeLessThan(200);
    expect(PRACTICE_MILO.TALK_POINT.y).toBeGreaterThan(200);
  });

  it('talk range reaches a player standing at the bar', () => {
    expect(isPaintedMiloTalkPoint(338, 260)).toBe(true);
    expect(isPaintedMiloTalkPoint(338, 209)).toBe(true);
    expect(isPaintedMiloTalkPoint(100, 440)).toBe(false);
  });

  it('click hits her face and misses the bar counter', () => {
    expect(isPaintedMiloClick(341, 91)).toBe(true);
    expect(isPaintedMiloClick(341, 275)).toBe(false);
    expect(isPaintedMiloClick(100, 91)).toBe(false);
  });

  it('order range matches the talk range at the bar', () => {
    expect(isPaintedMiloOrderRange(338, 260)).toBe(true);
    expect(isPaintedMiloOrderRange(100, 440)).toBe(false);
  });
});

describe('entry: picker, rooms list, open access', () => {
  it('pickLayout returns the practice layout for agora-practice', () => {
    expect(pickLayout('agora-practice', 'Agora Practice', '', '')).toBe(agoraPractice);
  });

  it('pickLayout still returns the live Agora layout for agora-houston', () => {
    expect(pickLayout('agora-houston', 'Agora', '', '')).toBe(agora);
  });

  it('is a featured room in rooms.js, near the Agora', () => {
    const room = ROOMS.find((r) => r.id === 'agora-practice');
    expect(room).toBeDefined();
    expect(room.name).toBe('Agora Practice');
    expect(getAllRooms().some((r) => r.id === 'agora-practice')).toBe(true);
    const agoraRoom = ROOMS.find((r) => r.id === 'agora-houston');
    expect(Math.abs(room.lat - agoraRoom.lat)).toBeLessThan(0.001);
    expect(room.lng).toBe(agoraRoom.lng);
  });

  it('is open-access, so ?openRoom and the landing button need no GPS', () => {
    expect(isOpenAccessRoom('agora-practice')).toBe(true);
  });
});

describe('RoomLayout draws the picture, plus the bigger painted couches (cropped, scaled)', () => {
  it('places the full reference image once, centred, at ground depth, on the ground floor', () => {
    const { layout, images, gfx } = drawLayoutWithRecorder('agora-practice', 'Agora Practice', agoraPractice, 0);
    // v1.5 (`sq-milo-sit-v1.5`): background ONLY — the v1.3/v1.4
    // table foreground overlays are deleted. Their rectangles
    // cut a seated Milo's legs mid-shin (screenshot
    // `image-2e9baae9.png`); the seats moved to real chairs
    // instead, so no occlusion is needed.
    // Practice Furniture Resize v2
    // (`sq-practice-furniture-resize-v2`, now 1.45x under
    // Practice Room Bigger v1, `sq-practice-room-bigger-v1`):
    // the picture is still the background — but the two
    // couches are bigger now: the painted couches cropped out
    // of the reference and scaled, drawn over the picture as
    // three image sprites (teal couch, mustard main body,
    // mustard east arm top) at GROUND + 2, above the image,
    // below the actors. Table overlays are still gone: the
    // furniture is couches, not table foreground copies. So
    // the draw makes FOUR images: the room picture plus the
    // three crops.
    expect(images).toHaveLength(4);
    const img = images[0];
    expect(img.key).toBe(PRACTICE_ROOM_IMAGE_KEY);
    expect(img.x).toBe(352);
    expect(img.y).toBe(235);
    expect(img.displayW).toBe(704);
    expect(img.displayH).toBe(470);
    expect(img.depth).toBe(DEPTH.GROUND + 1);
    expect(img.crop).toBeNull();
    expect(layout._practiceImage).not.toBeNull();
    expect(layout._practiceTableOverlays).toBeUndefined();
    expect(layout._practiceFurnitureImgs).toHaveLength(3);
    const crops = images.slice(1);
    expect(crops.map((c) => c.key)).toEqual([
      PRACTICE_COUCH_TEAL_CROP.key,
      PRACTICE_COUCH_MUSTARD_MAIN_CROP.key,
      PRACTICE_COUCH_MUSTARD_TOP_CROP.key,
    ]);
    // Centres, display sizes and depth of each crop sprite
    // (Bigger v1: teal (8,198,283,199), mustard main
    // (8,365,251,183), top (259,365,84,68)).
    expect([crops[0].x, crops[0].y]).toEqual([149.5, 297.5]);
    expect([crops[0].displayW, crops[0].displayH]).toEqual([283, 199]);
    expect(crops[0].depth).toBe(DEPTH.GROUND + 2);
    expect([crops[1].x, crops[1].y]).toEqual([133.5, 456.5]);
    expect([crops[1].displayW, crops[1].displayH]).toEqual([251, 183]);
    expect(crops[1].depth).toBe(DEPTH.GROUND + 2);
    expect([crops[2].x, crops[2].y]).toEqual([301, 399]);
    expect([crops[2].displayW, crops[2].displayH]).toEqual([84, 68]);
    expect(crops[2].depth).toBe(DEPTH.GROUND + 2);
    // The south floor (Bigger v1): the y470-700 strip below
    // the picture is code-drawn wood, not bare carpet — the
    // base fill covers exactly (0,470,704,230), and the
    // doormat marks the entrance at (231,660,88,24).
    const fills = gfx.calls.filter((c) => c.method === 'fillRect');
    expect(fills.some((c) => c.args[0] === 0 && c.args[1] === 470
      && c.args[2] === 704 && c.args[3] === 230)).toBe(true);
    expect(fills.some((c) => c.args[0] === 231 && c.args[1] === 660
      && c.args[2] === 88 && c.args[3] === 24)).toBe(true);
    // Diagonal plank seams, not horizontal bands (the first
    // attempt read as a brick wall).
    expect(gfx.calls.some((c) => c.method === 'lineBetween'
      && c.args[1] === 470 && c.args[3] === 700)).toBe(true);
  });

  it('registers the bar as interactable and the west door as an escalator, and nothing else', () => {
    const { layout } = drawLayoutWithRecorder('agora-practice', 'Agora Practice', agoraPractice, 0);
    expect(layout.interactZones.map((z) => z.type)).toEqual(['counter']);
    expect(layout.checkEscalator(74, 224)?.toFloor).toBe(1);
    expect(layout.checkEscalator(74, 110)).toBeNull();
    expect(layout.checkEscalator(352, 440)).toBeNull();
  });

  it('draws no zone labels over the picture — only the Outside label and the floor badge', () => {
    drawLayoutWithRecorder('agora-practice', 'Agora Practice', agoraPractice, 0);
    const texts = recordedTexts.map((t) => t.text);
    expect(texts).toContain('🌿 Outside');
    for (const t of texts) {
      expect(t).not.toMatch(/Couch|Table|Coffee Bar|Portrait|Notice Board/);
    }
  });

  it('does NOT place the practice image on the patio floor', () => {
    const { layout, images } = drawLayoutWithRecorder('agora-practice', 'Agora Practice', agoraPractice, 1);
    expect(images).toHaveLength(0);
    expect(layout._practiceImage).toBeNull();
    // The crop couches are ground-floor only too.
    expect(layout._practiceFurnitureImgs).toEqual([]);
    // The patio return door still works.
    expect(layout.checkEscalator(845, 630)?.toFloor).toBe(0);
  });

  it('live Agora still draws its wall panels, not the practice image', () => {
    const { images } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(images.map((i) => i.key)).not.toContain(PRACTICE_ROOM_IMAGE_KEY);
    expect(images.map((i) => i.key)).toContain('agora-west-wall');
    expect(images.map((i) => i.key)).toContain('agora-north-wall');
  });
});
