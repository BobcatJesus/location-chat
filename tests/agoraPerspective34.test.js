// agoraPerspective34.test.js — Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`),
// as revised by v1.1 (`sq-agora-perspective-34-v1.1`) and v2
// (`sq-agora-perspective-34-v2`, fresh rewrite: the v1.1 skew was
// invisible and its diagonal ended above the door).
//
// The game was top-down, so the 3D-ish items (Milo's full-body
// sprite, the bar counter items, the door and window) looked pasted
// on — the west-wall rotations (v1, v1.1, v1.2) were workarounds
// for a perspective problem. This kit makes the Agora GROUND FLOOR
// a dollhouse, like the reference image: diagonal floor planks,
// north and west walls as vertical faces with light from above and
// a shadow where they meet the floor, the bar with a deeper
// countertop surface, and couches / cafe tables / the rug with
// fronts and height. The patio, the upstairs and every other room
// stay exactly as they are — still top-down. Rendering only: no
// zone, solid, quest spot, spawn, boundary or coordinate moves
// anywhere, and this file pins that with a full geometry regression
// guard.
//
// 3/4 Perspective v2: the west wall is ANGLED, not a straight
// vertical strip — in the reference image it recedes to the back
// (northwest), so its face points southeast, toward the viewer.
// The door and window are STRONG parallelograms ON that angled
// face (their top edges shifted west by 34px / 26px, about 8-9
// degrees), and the diagonal runs to y=360 (the door's bottom
// edge) so the whole door and window sit on it. The v1 upright
// door/window rectangles (10, 30, 75, 300) and (95, 30, 75, 160)
// are gone — the door and window stand ON the angled face now,
// facing southeast, not east. The north wall light band extends
// west to the angled corner (x=176) and the west light band is a
// quad following the diagonal.
//
// The module reads globalThis.localStorage (guarded) — tests install
// the same Map-backed stub the bread-shop tests use.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  AGORA_PERSPECTIVE_34_MARKER,
  AGORA_PERSPECTIVE_34_V11_MARKER,
  AGORA_PERSPECTIVE_34_V2_MARKER,
  AGORA_PERSPECTIVE_34_V21_MARKER,
  AGORA_WEST_WALL_IMAGE_MARKER,
  AGORA_WALL_LIGHT,
  AGORA_WALL_DARK,
  AGORA_COUCH_TEAL_DARK,
  AGORA_COUCH_MUSTARD_DARK,
  RoomLayout,
} from '../src/village/RoomLayout.js';
import {
  AGORA_WEST_WALL_IMAGE_KEY,
  AGORA_WEST_WALL_PANEL,
  AGORA_WEST_WALL_PAINTED_DOOR,
  AGORA_WEST_WALL_PAINTED_WINDOW,
} from '../src/village/agoraWestWall.js';
import { agora } from '../src/village/layouts/agora.js';
import { bar } from '../src/village/layouts/bar.js';
import { BAR_ITEM_BASE_DY } from '../src/village/barCounter.js';
import { MILO_POSITION } from '../src/village/miloState.js';
import { TREE_SPOTS, TREE_BOX_POS } from '../src/village/TrimTreeQuest.js';
import {
  LIGHTS_BOX_POS,
  LIGHTS_HANG_SPOT,
  LIGHTS_HANG_SPOTS,
} from '../src/village/ChristmasLightsQuest.js';
import { HAT_HIDE_SPOT } from '../src/village/hatState.js';
import { PRESENT_HIDE_SPOT } from '../src/village/presentState.js';

// The shrunk Agora ground-floor boundary (AGORA_BOUNDARY in
// layouts/agora.js): the room interior is x 200..1100, y 200..650.
// The north wall band is the strip above it (y 0..200) and the west
// wall band is the strip left of it (x 0..200).
const BOUNDARY = { minX: 200, maxX: 1100, minY: 200, maxY: 650 };
const WALL_YELLOW = 0xfcc960;
const WEST_TOP_X = 176; // minX - 24: the angled wall's top inner corner
const PLANK_SEAM = 0xb57e3e;
const BAR = { x: 280, y: 210, w: 600, h: 64 };
// 3/4 Perspective v2.1 (`sq-agora-perspective-34-v2.1`): the door
// and window are the reference image now — a panel cut from the
// illustration (`sq-agora-west-wall-image-v1`). These are the
// PAINTED door/window rects inside that panel (for the no-solid
// guard), not code-drawn shapes.
const DOOR = { x: 67, y: 102, w: 118, h: 221 };
const WINDOW = { x: 0, y: 60, w: 62, h: 239 };
const V1_DOOR = { x: 10, y: 30, w: 75, h: 300 };
const V1_WINDOW = { x: 95, y: 30, w: 75, h: 160 };
const V12_DOOR = { x: 8, y: 45, w: 166, h: 80 };
const V12_WINDOW = { x: 8, y: 155, w: 166, h: 90 };
const GROUND_TABLES = [
  { x: 500, y: 345 },
  { x: 850, y: 345 },
  { x: 850, y: 575 },
  { x: 500, y: 575 },
];

// Recording stand-in for a Phaser Graphics object: records every
// draw call together with the active fill / line style at the time,
// so tests can assert exactly which rectangles were painted with
// which color. Chainable like the real object.
function recordingGraphics() {
  const calls = [];
  let fill = null;
  let line = null;
  const o = { calls };
  const record = (method, args) => calls.push({ method, args, fill, line });
  o.fillStyle = (color, alpha) => { fill = color; record('fillStyle', [color, alpha]); return o; };
  o.lineStyle = (width, color, alpha) => { line = { width, color }; record('lineStyle', [width, color, alpha]); return o; };
  for (const m of [
    'fillRect', 'fillCircle', 'fillPath', 'strokePath', 'lineBetween',
    'beginPath', 'moveTo', 'lineTo', 'closePath', 'strokeRect', 'strokeCircle',
    'fillEllipse', 'strokeEllipse', 'fillRoundedRect', 'strokeRoundedRect',
    'fillTriangle', 'fillPoints', 'strokePoints', 'arc', 'setDepth', 'setScrollFactor', 'setOrigin',
    'setPosition', 'setAlpha', 'setSize', 'setVisible', 'setDisplaySize',
    'setScale', 'clear', 'destroy',
  ]) {
    o[m] = (...args) => { record(m, args); return o; };
  }
  return o;
}

function chainableText() {
  const o = {};
  for (const m of ['setOrigin', 'setPosition', 'setAlpha', 'setDepth', 'setSize', 'setVisible', 'setScrollFactor', 'destroy']) o[m] = () => o;
  return o;
}

// The image panel is a scene Image, not a graphics call — the
// recorder captures its key, centre, display size and depth.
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
      // _drawShelf reads the source image size to scale the shelf
      // front texture; a dummy 100x100 stands in for any key.
      get: () => ({ getSourceImage: () => ({ width: 100, height: 100 }) }),
    },
    add: { graphics: () => gfx, text: () => chainableText(), image: (x, y, key) => chainableImage(x, y, key) },
  };
  const layout = new RoomLayout(scene, layoutObj);
  layout.drawFloor(floorIndex);
  return { layout, gfx, images: recordedImages };
}

// localStorage does not exist in the node test env; install a tiny
// stub so no module in the import chain can see a missing one.
let prevLocalStorage;
let prevWindow;
beforeEach(() => {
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

function fillRects(gfx, color) {
  return gfx.calls.filter((c) => c.method === 'fillRect' && c.fill === color);
}

function fillPointsCalls(gfx, color) {
  return gfx.calls.filter((c) => c.method === 'fillPoints' && c.fill === color);
}

function plankLines(gfx) {
  return gfx.calls.filter(
    (c) => c.method === 'lineBetween' && c.line && c.line.width === 2 && c.line.color === PLANK_SEAM,
  );
}

function rectsIntersect(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

describe('marker + gate', () => {
  it('carries the 3/4 perspective kit markers', () => {
    expect(AGORA_PERSPECTIVE_34_MARKER).toBe('sq-agora-perspective-34-v1');
    expect(AGORA_PERSPECTIVE_34_V11_MARKER).toBe('sq-agora-perspective-34-v1.1');
    expect(AGORA_PERSPECTIVE_34_V2_MARKER).toBe('sq-agora-perspective-34-v2');
    expect(AGORA_PERSPECTIVE_34_V21_MARKER).toBe('sq-agora-perspective-34-v2.1');
    expect(AGORA_WEST_WALL_IMAGE_MARKER).toBe('sq-agora-west-wall-image-v1');
  });

  it('the 3/4 gate is true on the Agora ground floor only', () => {
    const ground = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(ground.layout._isAgora34()).toBe(true);
    const upstairs = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 1);
    expect(upstairs.layout._isAgora34()).toBe(false);
    const patio = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 2);
    expect(patio.layout._isAgora34()).toBe(false);
    const lolas = drawLayoutWithRecorder('lolas-depot', "Lola's Depot", bar, 0);
    expect(lolas.layout._isAgora34()).toBe(false);
  });

  it('_diagonalSegments clips a diagonal line to a polygon', () => {
    const { layout } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const square = [
      { x: 200, y: 200 }, { x: 1100, y: 200 },
      { x: 1100, y: 650 }, { x: 200, y: 650 },
    ];
    // The line x - y = 0 (y = x) enters at the north-west corner
    // and leaves at the south edge, x = 650.
    expect(layout._diagonalSegments(0, square)).toEqual([
      [{ x: 200, y: 200 }, { x: 650, y: 650 }],
    ]);
    // A line that misses the room entirely has no segments.
    expect(layout._diagonalSegments(2000, square)).toEqual([]);
  });
});

describe('the floor planks run diagonally on the ground floor', () => {
  it('the ground floor has diagonal plank seams and no horizontal ones', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const lines = plankLines(gfx);
    // Diagonal seams: slope +1 (down-right), x and y grow together.
    const diagonal = lines.filter((c) => (c.args[2] - c.args[0]) === (c.args[3] - c.args[1]) && c.args[2] > c.args[0]);
    expect(diagonal.length, 'diagonal plank seams').toBeGreaterThan(0);
    // No horizontal plank lines at all — the old scanline floor is gone.
    const horizontal = lines.filter((c) => c.args[1] === c.args[3]);
    expect(horizontal, 'horizontal plank lines must not be painted').toHaveLength(0);
  });

  it('the upstairs keeps its horizontal planks — it is not in 3/4', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 1);
    const lines = plankLines(gfx);
    const horizontal = lines.filter((c) => c.args[1] === c.args[3]);
    expect(horizontal.length, 'horizontal plank lines upstairs').toBeGreaterThan(0);
    const diagonal = lines.filter((c) => (c.args[2] - c.args[0]) === (c.args[3] - c.args[1]) && c.args[2] > c.args[0]);
    expect(diagonal, 'no diagonal plank seams upstairs').toHaveLength(0);
  });

  it('the patio has no wood floor at all', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 2);
    expect(plankLines(gfx), 'no plank seams on the patio').toHaveLength(0);
  });
});

describe('the walls are vertical faces', () => {
  it('light falls at the top of both walls', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(AGORA_WALL_LIGHT).toBe(0xfcd379);
    // 3/4 Perspective v2 (`sq-agora-perspective-34-v2`): the
    // north light band extends west to the angled corner (x=176),
    // and the west light band is a quad following the diagonal.
    const north = fillRects(gfx, AGORA_WALL_LIGHT).find(
      (c) => c.args[0] === WEST_TOP_X && c.args[1] === 0
        && c.args[2] === BOUNDARY.maxX - WEST_TOP_X && c.args[3] === 64,
    );
    expect(north, 'north wall light band (176, 0, 924, 64)').toBeDefined();
    const west = fillPointsCalls(gfx, AGORA_WALL_LIGHT).find(
      (c) => c.args[0].length === 4 && c.args[0][0].x === 0 && c.args[0][0].y === 0,
    );
    expect(west, 'west wall light band quad').toBeDefined();
    expect(west.args[0][1]).toEqual({ x: 176, y: 0 });
    expect(west.args[0][2].x).toBeCloseTo(180.27, 1);
    expect(west.args[0][2].y).toBe(64);
    expect(west.args[0][3]).toEqual({ x: 0, y: 64 });
    const oldWest = fillRects(gfx, AGORA_WALL_LIGHT).find(
      (c) => c.args[0] === 0 && c.args[1] === 0
        && c.args[2] === BOUNDARY.minX && c.args[3] === 64,
    );
    expect(oldWest, 'old west light band rect (0, 0, 200, 64) must not be painted').toBeUndefined();
  });

  it('the north wall deepens low down, above the wainscot', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(AGORA_WALL_DARK).toBe(0xf0b13e);
    const dark = fillRects(gfx, AGORA_WALL_DARK).find(
      (c) => c.args[0] === BOUNDARY.minX && c.args[1] === 140
        && c.args[2] === BOUNDARY.maxX - BOUNDARY.minX && c.args[3] === 38,
    );
    expect(dark, 'north wall dark band (200, 140, 900, 38)').toBeDefined();
  });

  it('the walls cast a soft shadow onto the floor where they meet it', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const north = fillRects(gfx, 0x2b2118).find(
      (c) => c.args[0] === BOUNDARY.minX && c.args[1] === BOUNDARY.minY
        && c.args[2] === BOUNDARY.maxX - BOUNDARY.minX && c.args[3] === 14,
    );
    expect(north, 'north floor shadow (200, 200, 900, 14)').toBeDefined();
    const west = fillRects(gfx, 0x2b2118).find(
      (c) => c.args[0] === BOUNDARY.minX && c.args[1] === BOUNDARY.minY
        && c.args[2] === 14 && c.args[3] === BOUNDARY.maxY - BOUNDARY.minY,
    );
    expect(west, 'west floor shadow (200, 200, 14, 450)').toBeDefined();
    // Soft: painted at alpha 0.10, not a hard black strip.
    const soft = gfx.calls.find(
      (c) => c.method === 'fillStyle' && c.args[0] === 0x2b2118 && c.args[1] === 0.10,
    );
    expect(soft, 'shadow fillStyle at alpha 0.10').toBeDefined();
  });

  it('the south and east sides stay open — no wall there', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    for (const color of [WALL_YELLOW, AGORA_WALL_LIGHT]) {
      const south = fillRects(gfx, color).filter((c) => c.args[1] >= BOUNDARY.maxY);
      expect(south, `no wall fill south of y=650 in ${color.toString(16)}`).toHaveLength(0);
      const east = fillRects(gfx, color).filter((c) => c.args[0] >= BOUNDARY.maxX);
      expect(east, `no wall fill east of x=1100 in ${color.toString(16)}`).toHaveLength(0);
      for (const c of fillPointsCalls(gfx, color)) {
        for (const p of c.args[0]) {
          expect(p.y, `no wall fill south of y=650 in ${color.toString(16)}`).toBeLessThanOrEqual(BOUNDARY.maxY);
          expect(p.x, `no wall fill east of x=1100 in ${color.toString(16)}`).toBeLessThanOrEqual(BOUNDARY.maxX);
        }
      }
    }
  });

  it('the upstairs has no walls at all', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 1);
    expect(fillRects(gfx, WALL_YELLOW), 'no yellow wall fill upstairs').toHaveLength(0);
    expect(fillPointsCalls(gfx, WALL_YELLOW), 'no yellow wall polygon upstairs').toHaveLength(0);
    expect(fillRects(gfx, AGORA_WALL_LIGHT), 'no wall light band upstairs').toHaveLength(0);
    expect(fillPointsCalls(gfx, AGORA_WALL_LIGHT), 'no wall light polygon upstairs').toHaveLength(0);
  });
});

describe('the bar has a deeper countertop front', () => {
  it('the tile band is 30px deep now', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const tile = fillRects(gfx, 0xfdfdf6).find(
      (c) => c.args[0] === BAR.x + 4 && c.args[1] === BAR.y + 4
        && c.args[2] === BAR.w - 8 && c.args[3] === 30,
    );
    expect(tile, 'white tile band (284, 214, 592, 30)').toBeDefined();
  });

  it('the front panel moved down with the deeper tile band', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const panel = fillRects(gfx, 0xf6b649).find(
      (c) => c.args[0] === BAR.x + 70 && c.args[1] === BAR.y + 40
        && c.args[2] === BAR.w - 140 && c.args[3] === 22,
    );
    expect(panel, 'yellow panel (350, 250, 460, 22)').toBeDefined();
  });

  it('the counter items sit on the new surface line, still below the wall line', () => {
    expect(BAR_ITEM_BASE_DY).toBe(34);
    expect(BAR.y + BAR_ITEM_BASE_DY - 32).toBe(212);
    expect(BAR.y + BAR_ITEM_BASE_DY - 32).toBeGreaterThanOrEqual(201);
  });

  it('the bar zone itself is untouched', () => {
    const barZone = (agora.floors[0]?.zones || []).find((z) => z.type === 'counter');
    expect(barZone).toMatchObject({ x: 280, y: 210, w: 600, h: 64, label: '☕ Coffee Bar', solid: true, interact: true });
  });
});

describe('couches have fronts on the ground floor, flat upstairs', () => {
  it('each ground-floor couch has a seat top and a darker front face', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(AGORA_COUCH_TEAL_DARK).toBe(0x35636b);
    expect(AGORA_COUCH_MUSTARD_DARK).toBe(0xd99a2e);
    const seatTeal = fillRects(gfx, 0x457e86).find(
      (c) => c.args[0] === 230 && c.args[1] === 330 && c.args[2] === 220 && c.args[3] === 80,
    );
    expect(seatTeal, 'teal seat top (230, 330, 220, 80)').toBeDefined();
    const frontTeal = fillRects(gfx, AGORA_COUCH_TEAL_DARK).find(
      (c) => c.args[0] === 230 && c.args[1] === 410 && c.args[2] === 220 && c.args[3] === 20,
    );
    expect(frontTeal, 'teal front face (230, 410, 220, 20)').toBeDefined();
    const seatMustard = fillRects(gfx, 0xf6b649).find(
      (c) => c.args[0] === 230 && c.args[1] === 450 && c.args[2] === 220 && c.args[3] === 80,
    );
    expect(seatMustard, 'mustard seat top (230, 450, 220, 80)').toBeDefined();
    const frontMustard = fillRects(gfx, AGORA_COUCH_MUSTARD_DARK).find(
      (c) => c.args[0] === 230 && c.args[1] === 530 && c.args[2] === 220 && c.args[3] === 20,
    );
    expect(frontMustard, 'mustard front face (230, 530, 220, 20)').toBeDefined();
    // No flat full-height slab on the ground floor.
    const flatTeal = fillRects(gfx, 0x457e86).find(
      (c) => c.args[0] === 230 && c.args[1] === 330 && c.args[2] === 220 && c.args[3] === 100,
    );
    expect(flatTeal, 'flat teal slab (230, 330, 220, 100) must not be painted').toBeUndefined();
  });

  it('the upstairs couches are still flat slabs', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 1);
    const flatTeal = fillRects(gfx, 0x457e86).find(
      (c) => c.args[0] === 960 && c.args[1] === 360 && c.args[2] === 200 && c.args[3] === 60,
    );
    expect(flatTeal, 'flat teal couch upstairs (960, 360, 200, 60)').toBeDefined();
    const flatMustard = fillRects(gfx, 0xf6b649).find(
      (c) => c.args[0] === 960 && c.args[1] === 600 && c.args[2] === 200 && c.args[3] === 60,
    );
    expect(flatMustard, 'flat mustard couch upstairs (960, 600, 200, 60)').toBeDefined();
    expect(fillRects(gfx, AGORA_COUCH_TEAL_DARK), 'no teal front upstairs').toHaveLength(0);
    expect(fillRects(gfx, AGORA_COUCH_MUSTARD_DARK), 'no mustard front upstairs').toHaveLength(0);
  });
});

describe('cafe tables are pedestal tables on the ground floor, flat upstairs', () => {
  it('each ground-floor table has an elliptical top, a stem and a base', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    for (const t of GROUND_TABLES) {
      const top = gfx.calls.find(
        (c) => c.method === 'fillEllipse' && c.fill === 0xd9a05b
          && c.args[0] === t.x && c.args[1] === t.y - 8 && c.args[2] === 84 && c.args[3] === 46,
      );
      expect(top, `table top ellipse at (${t.x}, ${t.y - 8}, 84, 46)`).toBeDefined();
      const stem = fillRects(gfx, 0x6b4423).find(
        (c) => c.args[0] === t.x - 3 && c.args[1] === t.y + 10 && c.args[2] === 6 && c.args[3] === 18,
      );
      expect(stem, `table stem at (${t.x - 3}, ${t.y + 10}, 6, 18)`).toBeDefined();
      const base = gfx.calls.find(
        (c) => c.method === 'fillEllipse' && c.fill === 0x6b4423
          && c.args[0] === t.x && c.args[1] === t.y + 30 && c.args[2] === 36 && c.args[3] === 12,
      );
      expect(base, `table base ellipse at (${t.x}, ${t.y + 30}, 36, 12)`).toBeDefined();
    }
    // No flat circle on the ground floor.
    const flat = gfx.calls.filter(
      (c) => c.method === 'fillCircle' && c.fill === 0xd9a05b && c.args[2] === 30,
    );
    expect(flat, 'flat table circles must not be painted on the ground floor').toHaveLength(0);
  });

  it('the upstairs tables are still flat circles', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 1);
    for (const t of [{ x: 300, y: 300 }, { x: 420, y: 620 }]) {
      const flat = gfx.calls.find(
        (c) => c.method === 'fillCircle' && c.fill === 0xd9a05b
          && c.args[0] === t.x && c.args[1] === t.y && c.args[2] === 30,
      );
      expect(flat, `flat table circle at (${t.x}, ${t.y}, r 30)`).toBeDefined();
    }
    const tops = gfx.calls.filter(
      (c) => c.method === 'fillEllipse' && c.fill === 0xd9a05b && c.args[2] === 60,
    );
    expect(tops, 'no pedestal table tops upstairs').toHaveLength(0);
  });
});

describe('the rug carries the reference pattern on the ground floor', () => {
  it('a cream diamond medallion sits in the middle of the rug', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // The filled diamond at the rug's centre (650, 425).
    const filled = gfx.calls.find((c) => c.method === 'fillPath' && c.fill === 0xfdf3d8);
    expect(filled, 'filled centre diamond on the rug').toBeDefined();
    // The diamond outlines: the centre medallion starts at its
    // top point (650, 385) and a corner diamond at (520, 365).
    const centre = gfx.calls.find((c) => c.method === 'moveTo' && c.args[0] === 650 && c.args[1] === 385);
    expect(centre, 'centre diamond top point (650, 385)').toBeDefined();
    const corner = gfx.calls.find((c) => c.method === 'moveTo' && c.args[0] === 520 && c.args[1] === 365);
    expect(corner, 'corner diamond top point (520, 365)').toBeDefined();
  });

  it('the upstairs rug is still plain', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 1);
    const filled = gfx.calls.filter((c) => c.method === 'fillPath' && c.fill === 0xfdf3d8);
    expect(filled, 'no diamond medallion on the upstairs rug').toHaveLength(0);
  });
});

describe('the west wall is the reference image, not a drawing', () => {
  it('the panel image is placed once, at its panel rect', () => {
    const { images } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const panel = images.filter((i) => i.key === AGORA_WEST_WALL_IMAGE_KEY);
    expect(panel, 'exactly one west-wall panel image').toHaveLength(1);
    expect(panel[0].x).toBe(AGORA_WEST_WALL_PANEL.x + AGORA_WEST_WALL_PANEL.w / 2);
    expect(panel[0].y).toBe(AGORA_WEST_WALL_PANEL.y + AGORA_WEST_WALL_PANEL.h / 2);
    expect(panel[0].displayW).toBe(AGORA_WEST_WALL_PANEL.w);
    expect(panel[0].displayH).toBe(AGORA_WEST_WALL_PANEL.h);
  });

  it('no code-drawn door or window is painted any more', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // The drawn door body (warm brown parallelograms) and the
    // drawn window frame (cream parallelograms) are gone — the
    // panel carries the door and window now.
    expect(fillPointsCalls(gfx, 0x7a4a28)).toHaveLength(0);
    expect(fillPointsCalls(gfx, 0xfdf3d8)).toHaveLength(0);
    // The old drawn door/window rectangles are gone too.
    for (const [name, r, color] of [
      ['v1 door', V1_DOOR, 0x7a4a28],
      ['v1.2 door', V12_DOOR, 0x7a4a28],
      ['v1 window', V1_WINDOW, 0xfdf3d8],
      ['v1.2 window', V12_WINDOW, 0xfdf3d8],
    ]) {
      const old = fillRects(gfx, color).find(
        (c) => c.args[0] === r.x && c.args[1] === r.y && c.args[2] === r.w && c.args[3] === r.h,
      );
      expect(old, `${name} rectangle must not be painted`).toBeUndefined();
    }
  });
});

describe('nothing moved — the geometry regression guard', () => {
  it('the walkable boundary is still (200,200)-(1100,650)', () => {
    const { layout } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(layout.roomBoundary).toEqual({
      type: 'polygon',
      points: [
        { x: 200, y: 200 }, { x: 1100, y: 200 },
        { x: 1100, y: 650 }, { x: 200, y: 650 },
      ],
    });
  });

  it('the ground-floor spawn is still just inside the entrance', () => {
    expect(agora.spawnF1).toEqual({ x: 600, y: 560 });
  });

  it('every ground-floor zone is exactly where it was', () => {
    const zones = agora.floors[0]?.zones || [];
    const key = (z) => [z.type, z.x ?? null, z.y ?? null, z.w ?? null, z.h ?? null].join('|');
    const actual = zones
      .filter((z) => z.type !== 'wall_polygon')
      .map(key)
      .sort();
    const expected = [
      ['wall', 0, 0, 1200, 700],
      ['entry', 520, 615, 160, 30],
      ['notice_board', 250, 610, 150, 35],
      ['counter', 280, 210, 600, 64],
      ['sign', 410, 282, 340, 20],
      ['employee', 580, 300, 40, 56],
      ['portrait', 980, 60, 100, 60],
      ['trash_can', 890, 222, 36, 36],
      ['plant', 940, 215, 48, 48],
      ['plant', 300, 570, 48, 48],
      ['plant', 730, 595, 48, 48],
      ['rug', 490, 345, 320, 160],
      ['couch', 230, 330, 220, 100],
      ['couch', 230, 450, 220, 100],
      ['cafe_table', 500, 345, null, null],
      ['cafe_table', 850, 345, null, null],
      ['cafe_table', 850, 575, null, null],
      ['cafe_table', 500, 575, null, null],
      ['stairs', 215, 555, 70, 95],
      ['door', 800, 615, 90, 35],
      ['door', 200, 210, 70, 120],
      ['poster', 400, 70, 400, 30],
      ['poster', 240, 85, 150, 40],
      ['poster', 810, 85, 110, 30],
      ['poster', 700, 130, 170, 40],
    ].map(([type, x, y, w, h]) => [type, x, y, w, h].join('|')).sort();
    expect(actual).toEqual(expected);
  });

  it('the bar, the notice board and the trash can still join the interact zones', () => {
    const { layout } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const barZone = layout.interactZones.find((z) => z.type === 'counter');
    expect(barZone).toMatchObject({ x: 280, y: 210, w: 600, h: 64 });
    const board = layout.interactZones.find((z) => z.type === 'notice_board');
    expect(board).toMatchObject({ x: 250, y: 610, w: 150, h: 35 });
    const trash = layout.interactZones.find((z) => z.type === 'trash_can');
    expect(trash).toMatchObject({ x: 890, y: 222, w: 36, h: 36 });
  });

  it('the bar is still solid, and no solid touches the west-wall door', () => {
    const { layout } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const barSolid = layout.staticSolidZones.find(
      (s) => s.left === 280 && s.top === 210 && s.right === 880 && s.bottom === 274,
    );
    expect(barSolid, 'bar solid box (280, 210)-(880, 274)').toBeDefined();
    for (const s of layout.staticSolidZones) {
      const r = { x: s.left, y: s.top, w: s.right - s.left, h: s.bottom - s.top };
      expect(rectsIntersect(DOOR, r), `solid zone ${JSON.stringify(s)} touches the door`).toBe(false);
    }
  });

  it('every quest spot is exactly where it was', () => {
    expect(TREE_SPOTS).toEqual([{ x: 990, y: 430 }, { x: 980, y: 580 }]);
    expect(TREE_BOX_POS).toEqual({ x: 720, y: 610 });
    expect(LIGHTS_BOX_POS).toEqual({ x: 1010, y: 610 });
    expect(LIGHTS_HANG_SPOT).toEqual({ x: 600, y: 290 });
    expect(LIGHTS_HANG_SPOTS).toEqual([
      { x: 600, y: 290 },
      { x: 250, y: 230 },
      { x: 1070, y: 280 },
      { x: 1060, y: 480 },
      { x: 240, y: 625 },
    ]);
    expect(HAT_HIDE_SPOT).toEqual({ x: 990, y: 380 });
    expect(PRESENT_HIDE_SPOT).toEqual({ x: 500, y: 575 });
  });

  it('Milo is still behind the bar at (580, 300)', () => {
    expect(MILO_POSITION).toEqual({ x: 580, y: 300 });
  });

  it('the four north-wall posters are untouched', () => {
    const posters = (agora.floors[0]?.zones || []).filter((z) => z.type === 'poster');
    expect(posters.map((p) => p.label)).toEqual([
      'AGORA',
      'LIVE MUSIC FRIDAY — 6PM!',
      'OPEN 8AM–8PM',
      "TODAY'S SPECIAL: GINGERBREAD LATTE!",
    ]);
  });

  it("Lola's is untouched — no Agora perspective there", () => {
    const { gfx } = drawLayoutWithRecorder('lolas-depot', "Lola's Depot", bar, 0);
    expect(fillRects(gfx, WALL_YELLOW), "no Agora yellow wall at Lola's").toHaveLength(0);
    expect(fillPointsCalls(gfx, WALL_YELLOW), "no Agora yellow wall polygon at Lola's").toHaveLength(0);
    expect(fillRects(gfx, AGORA_WALL_LIGHT), "no wall light band at Lola's").toHaveLength(0);
    expect(fillPointsCalls(gfx, AGORA_WALL_LIGHT), "no wall light polygon at Lola's").toHaveLength(0);
    expect(plankLines(gfx), "no diagonal planks at Lola's").toHaveLength(0);
  });
});
