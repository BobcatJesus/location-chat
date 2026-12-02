// agoraPracticeRoom.test.js — Agora Practice Room v1
// (`sq-practice-room-v1`).
//
// The practice room is a separate room that IS the user's
// reference illustration (`image-c3522aeb.png`): the whole
// 1280x854 picture as the ground-floor background, 1:1, with
// invisible zones measured from the illustration for solids,
// the bar, Milo and the west-door exit. The live Agora ground
// floor is untouched by this kit — these tests pin that the
// practice room exists and works, and that pickLayout still
// returns the live Agora layout for 'agora-houston'.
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
  PRACTICE_ROOM_W,
  PRACTICE_ROOM_H,
  PRACTICE_MILO,
  PRACTICE_WEST_DOOR_EXIT,
  PRACTICE_BOUNDARY,
  isPaintedMiloTalkPoint,
  isPaintedMiloClick,
  isPaintedMiloOrderRange,
  agoraPractice,
} from '../src/village/layouts/agoraPractice.js';
import { agora } from '../src/village/layouts/agora.js';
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
  const o = { x, y, key, displayW: null, displayH: null, depth: null, destroyed: false };
  o.setOrigin = () => o;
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
    expect(PRACTICE_ROOM_MARKER).toBe('sq-practice-room-v1');
    expect(PRACTICE_ROOM_V1_MARKER).toBe('sq-practice-room-v1');
    expect(agoraPractice.marker).toBe('sq-practice-room-v1');
  });

  it('is its own room, not the live Agora', () => {
    expect(PRACTICE_ROOM_ID).toBe('agora-practice');
    expect(PRACTICE_ROOM_NAME).toBe('Agora Practice');
    expect(agoraPractice.id).toBe('agora-practice');
    expect(agoraPractice.id).not.toBe(agora.id);
    expect(agora.id).toBe('agora-houston');
  });

  it('is a full-image room: 1280x854, the reference size, 1:1', () => {
    expect(PRACTICE_ROOM_W).toBe(1280);
    expect(PRACTICE_ROOM_H).toBe(854);
    expect(agoraPractice.floors[0].width).toBe(1280);
    expect(agoraPractice.floors[0].height).toBe(854);
    expect(PRACTICE_ROOM_IMAGE_KEY).toBe('agora-practice-room');
    expect(PRACTICE_ROOM_IMAGE_PATH).toBe('/assets/sprites/agora-practice-room.jpg');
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

describe('ground floor geometry (measured from the reference)', () => {
  const ground = agoraPractice.floors[0];

  it('has two floors: ground + patio', () => {
    expect(agoraPractice.floors).toHaveLength(2);
    expect(agoraPractice.floors[1].id).toBe('patio');
    expect(agoraPractice.floors[1].outdoor).toBe(true);
  });

  it('spawns inside the walkable boundary, on open floor', () => {
    const spawn = agoraPractice.spawnF1;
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
    // The painted counter's front face in the illustration.
    expect(bar.x).toBe(280);
    expect(bar.y).toBe(360);
    expect(bar.w).toBe(520);
    expect(bar.h).toBe(70);
  });

  it('has NO employee zone — Milo is the painted Milo, not a sprite', () => {
    expect(ground.zones.some((z) => z.type === 'employee')).toBe(false);
    expect(ground.zones.some((z) => z.label === 'Milo')).toBe(false);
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
    // Bar + 2 couches + 2 tables + tree + jukebox + plant.
    expect(solids.length).toBe(8);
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
    expect(PRACTICE_MILO.CLICK_CENTRE.y).toBeLessThan(300);
    expect(PRACTICE_MILO.TALK_POINT.y).toBeGreaterThan(300);
  });

  it('talk range reaches a player standing at the bar', () => {
    expect(isPaintedMiloTalkPoint(615, 470)).toBe(true);
    expect(isPaintedMiloTalkPoint(615, 380)).toBe(true);
    expect(isPaintedMiloTalkPoint(100, 800)).toBe(false);
  });

  it('click hits her face and misses the bar counter', () => {
    expect(isPaintedMiloClick(620, 165)).toBe(true);
    expect(isPaintedMiloClick(620, 500)).toBe(false);
    expect(isPaintedMiloClick(100, 165)).toBe(false);
  });

  it('order range matches the talk range at the bar', () => {
    expect(isPaintedMiloOrderRange(615, 470)).toBe(true);
    expect(isPaintedMiloOrderRange(100, 800)).toBe(false);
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

describe('RoomLayout draws the picture, not code art', () => {
  it('places the full reference image once, centred, at ground depth, on the ground floor', () => {
    const { layout, images } = drawLayoutWithRecorder('agora-practice', 'Agora Practice', agoraPractice, 0);
    expect(images).toHaveLength(1);
    const img = images[0];
    expect(img.key).toBe(PRACTICE_ROOM_IMAGE_KEY);
    expect(img.x).toBe(640);
    expect(img.y).toBe(427);
    expect(img.displayW).toBe(1280);
    expect(img.displayH).toBe(854);
    expect(img.depth).toBe(DEPTH.GROUND + 1);
    expect(layout._practiceImage).not.toBeNull();
  });

  it('registers the bar as interactable and the west door as an escalator, and nothing else', () => {
    const { layout } = drawLayoutWithRecorder('agora-practice', 'Agora Practice', agoraPractice, 0);
    expect(layout.interactZones.map((z) => z.type)).toEqual(['counter']);
    expect(layout.checkEscalator(135, 410)?.toFloor).toBe(1);
    expect(layout.checkEscalator(135, 200)).toBeNull();
    expect(layout.checkEscalator(640, 800)).toBeNull();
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
