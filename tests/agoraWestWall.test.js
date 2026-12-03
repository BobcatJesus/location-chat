// agoraWestWall.test.js — Agora West Wall, image-panel version
// (`sq-agora-west-wall-image-v1`), plus the Walls image v2
// (`sq-agora-walls-image-v2`) that extends the same approach
// to the north wall, including the bar: the AGORA sign,
// posters, hanging plant and portrait are the reference image
// too now, with the code versions suppressed on the ground
// floor. v2 also fixes the v1 west panel (it floated at y=60,
// and the crop cut the door's right side).
//
// The door and window are the REFERENCE IMAGE now, not code
// shapes. Four drawn versions failed live: v1.1's skew was
// invisible (10px over 260px, ~2 degrees); v2 leaned the door
// 34px and the window 26px but the wall's diagonal was 96px
// over 360px (15 degrees), so the door still read as upright
// next to it; v2.1 gave all three one shared 15-degree lean
// and the user pushed it, and live STILL showed the door as a
// tall upright slab (screenshot `image-099ab043.png`). The
// root cause, measured from the illustration itself: the
// reference door is nearly front-on — its inner edge is only
// ~3-4 degrees from vertical — and 177px wide x 335px tall
// on screen (a 0.53 width/height ratio), while the code kept
// drawing a tall thin 60x260 slab on a steep diagonal. This
// version stops drawing: the west wall face is a panel cut
// from the reference illustration (`image-c3522aeb.png`),
// uniformly scaled so the painted door keeps the reference's
// proportions, with the trapezoid mask baked into its alpha —
// and the diagonal is gentled to 24px (~4 degrees) to match
// the reference's own inner edge. The painted door is still
// the REAL exit to the patio (walk-through zone, toFloor 2).
//
// The module reads globalThis.localStorage (guarded) — tests install
// the same Map-backed stub the bread-shop tests use.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import {
  AGORA_WEST_WALL_MARKER,
  AGORA_WEST_WALL_V11_MARKER,
  AGORA_WEST_WALL_V12_MARKER,
  AGORA_PERSPECTIVE_34_MARKER,
  AGORA_PERSPECTIVE_34_V11_MARKER,
  AGORA_PERSPECTIVE_34_V2_MARKER,
  AGORA_PERSPECTIVE_34_V21_MARKER,
  AGORA_WEST_WALL_IMAGE_MARKER,
  AGORA_WALL_WAINSCOT,
  AGORA_WALL_WAINSCOT_RAIL,
  RoomLayout,
} from '../src/village/RoomLayout.js';
import {
  AGORA_PERSPECTIVE_34_V2_MARKER as WEST_WALL_V2_MARKER,
  AGORA_PERSPECTIVE_34_V21_MARKER as WEST_WALL_V21_MARKER,
  AGORA_WEST_WALL_IMAGE_MARKER as WEST_WALL_IMAGE_MARKER,
  AGORA_WEST_WALL_ANGLE,
  AGORA_WEST_WALL_DIAG_END_Y,
  AGORA_WEST_WALL_IMAGE_KEY,
  AGORA_WEST_WALL_IMAGE_PATH,
  AGORA_WEST_WALL_IMAGE_CROP,
  AGORA_WEST_WALL_PANEL,
  AGORA_WEST_WALL_PANEL_MASK,
  AGORA_WEST_WALL_PAINTED_DOOR,
  AGORA_WEST_WALL_PAINTED_WINDOW,
  AGORA_WEST_MONSTERA,
  AGORA_WEST_DOOR_EXIT,
  AGORA_WEST_DOOR_EXIT_LABEL,
  westWallInnerEdgeX,
  westWallFacePoints,
  clampAgoraPromptX,
} from '../src/village/agoraWestWall.js';
import {
  AGORA_WALLS_IMAGE_V2_MARKER as NORTH_WALL_V2_MARKER,
  AGORA_WALLS_IMAGE_V21_MARKER as NORTH_WALL_V21_MARKER,
  AGORA_NORTH_WALL_MASK_MODE,
  AGORA_NORTH_WALL_MILO_MASK_GAME,
  AGORA_NORTH_WALL_IMAGE_KEY,
  AGORA_NORTH_WALL_IMAGE_PATH,
  AGORA_NORTH_WALL_IMAGE_CROP,
  AGORA_NORTH_WALL_PANEL,
  AGORA_NORTH_WALL_PAINTED,
} from '../src/village/agoraNorthWall.js';
import { agora } from '../src/village/layouts/agora.js';
import { MILO_POSITION, MILO_DISPLAY_HEIGHT, MILO_DISPLAY_WIDTH } from '../src/village/miloState.js';
import { LIGHTS_PROGRESS_LABEL_POS } from '../src/village/ChristmasLightsQuest.js';
import { DEPTH } from '../src/village/depth.js';

// The shrunk Agora ground-floor boundary (AGORA_BOUNDARY in
// layouts/agora.js): the room interior is x 200..1100, y 200..650.
// The west wall band is the strip left of it (x 0..200, 200px wide,
// full height). The upstairs stairs sit on the west side of the
// floor at (215, 555, 70, 95) — wall decor must keep clear of them.
// The teal couch with the orange plaid blanket is at
// (230, 330, 220, 100), on the floor south-east of the door.
const BOUNDARY = { minX: 200, maxX: 1100, minY: 200, maxY: 650 };
const WALL_YELLOW = 0xfcc960;
const WEST_TOP_X = 176; // minX - 24: the angled wall's top inner corner
const DIAG_END_Y = 360; // the diagonal meets the straight wall here
const STAIRS = { x: 215, y: 555, w: 70, h: 95 };
const COUCH = { x: 230, y: 330, w: 220, h: 100 };
// The image panel's painted door and window (world rects).
const DOOR = AGORA_WEST_WALL_PAINTED_DOOR;
const WINDOW = AGORA_WEST_WALL_PAINTED_WINDOW;
const MONSTERA_POT = AGORA_WEST_MONSTERA.pot;
// The superseded drawn layouts, for "gone" assertions.
const V1_DOOR = { x: 10, y: 30, w: 75, h: 300 };
const V1_WINDOW = { x: 95, y: 30, w: 75, h: 160 };
const V11_DOOR = { x: 12, y: 150, w: 64, h: 260, skew: 10 };
const V11_WINDOW = { x: 88, y: 150, w: 64, h: 160, skew: 8 };
const V2_DOOR = { x: 36, y: 100, w: 60, h: 260, skew: 34 };
const V2_WINDOW = { x: 104, y: 100, w: 48, h: 160, skew: 26 };
const V21_DOOR = { x: 70, y: 100, w: 60, h: 260, skew: 69 };
const V21_WINDOW = { x: 116, y: 100, w: 48, h: 160, skew: 43 };
const V12_DOOR = { x: 8, y: 45, w: 166, h: 80 };
const V12_WINDOW = { x: 8, y: 155, w: 166, h: 90 };

// Recording stand-in for a Phaser Graphics object: records every
// draw call together with the active fill / line style at the time,
// so tests can assert exactly which shapes were painted with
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

// v2.1 (`sq-agora-perspective-34-v2.1`): the '🌿 Outside' label
// under the west door is a scene text, not a graphics call, so
// the recorder captures it here.
const recordedTexts = [];
function chainableText(x, y, text) {
  if (typeof text === 'string') recordedTexts.push({ x, y, text });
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

// localStorage does not exist in the node test env; install a tiny
// stub so no module in the import chain can see a missing one.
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

function fillRects(gfx, color) {
  return gfx.calls.filter((c) => c.method === 'fillRect' && c.fill === color);
}

function fillPointsCalls(gfx, color) {
  return gfx.calls.filter((c) => c.method === 'fillPoints' && c.fill === color);
}

function rectsIntersect(a, b) {
  return a.x < b.x + b.w && b.x < a.x + b.w && a.y < b.y + b.h && b.y < a.y + a.h;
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

describe('marker', () => {
  it('carries the image-panel kit marker', () => {
    expect(AGORA_WEST_WALL_IMAGE_MARKER).toBe('sq-agora-west-wall-image-v1');
    expect(WEST_WALL_IMAGE_MARKER).toBe('sq-agora-west-wall-image-v1');
  });

  it('carries the walls-image v2 marker (west fix + north panel)', () => {
    // Both wall modules export the same v2 marker — the kit
    // that fixed the west panel and added the north panel.
    expect(NORTH_WALL_V2_MARKER).toBe('sq-agora-walls-image-v2');
  });

  it('keeps the older markers so older greps still match', () => {
    expect(AGORA_PERSPECTIVE_34_V21_MARKER).toBe('sq-agora-perspective-34-v2.1');
    expect(WEST_WALL_V21_MARKER).toBe('sq-agora-perspective-34-v2.1');
    expect(AGORA_PERSPECTIVE_34_V2_MARKER).toBe('sq-agora-perspective-34-v2');
    expect(WEST_WALL_V2_MARKER).toBe('sq-agora-perspective-34-v2');
    expect(AGORA_PERSPECTIVE_34_MARKER).toBe('sq-agora-perspective-34-v1');
    expect(AGORA_PERSPECTIVE_34_V11_MARKER).toBe('sq-agora-perspective-34-v1.1');
    expect(AGORA_WEST_WALL_MARKER).toBe('sq-agora-west-wall-v1');
    expect(AGORA_WEST_WALL_V11_MARKER).toBe('sq-agora-west-wall-v1.1');
    expect(AGORA_WEST_WALL_V12_MARKER).toBe('sq-agora-west-wall-v1.2');
  });
});

describe('the angled-wall geometry (pure)', () => {
  it('the wall recedes 24px to the back, down to y=360 — a gentle angle, like the reference', () => {
    // v2/v2.1 receded 96px (15 degrees) — that steep diagonal
    // forced the lean that made every drawn door read wrong and
    // squeezed it to half its reference width. The reference's
    // own inner edge is ~4 degrees from vertical.
    expect(AGORA_WEST_WALL_ANGLE).toBe(24);
    expect(AGORA_WEST_WALL_DIAG_END_Y).toBe(360);
    expect(WEST_TOP_X).toBe(BOUNDARY.minX - AGORA_WEST_WALL_ANGLE);
    const wallDeg = (Math.atan(AGORA_WEST_WALL_ANGLE / AGORA_WEST_WALL_DIAG_END_Y) * 180) / Math.PI;
    expect(wallDeg).toBeCloseTo(3.8, 0);
  });

  it('the inner edge is diagonal to y=360 and straight below it', () => {
    expect(westWallInnerEdgeX(0)).toBe(176);
    expect(westWallInnerEdgeX(64)).toBeCloseTo(180.27, 2);
    expect(westWallInnerEdgeX(100)).toBeCloseTo(182.67, 2);
    expect(westWallInnerEdgeX(200)).toBeCloseTo(189.33, 2);
    expect(westWallInnerEdgeX(360)).toBe(200);
    expect(westWallInnerEdgeX(400)).toBe(200);
    expect(westWallInnerEdgeX(650)).toBe(200);
    // Monotone: the edge only moves east as you go south.
    for (let y = 0; y < 650; y += 10) {
      expect(westWallInnerEdgeX(y + 10)).toBeGreaterThanOrEqual(westWallInnerEdgeX(y));
    }
  });

  it('the wall face is a pentagon, narrow at the top, full at the bottom', () => {
    expect(westWallFacePoints()).toEqual([
      { x: 0, y: 0 },
      { x: 176, y: 0 },
      { x: 200, y: 360 },
      { x: 200, y: 650 },
      { x: 0, y: 650 },
    ]);
    const face = westWallFacePoints();
    // Top edge (176px) is shorter than the bottom edge (200px):
    // the face recedes to the back.
    expect(face[1].x - face[0].x).toBeLessThan(face[3].x - face[4].x);
    expect(face[1].x - face[0].x).toBe(176);
    expect(face[3].x - face[4].x).toBe(200);
  });

  it('the painted door keeps the reference door proportions', () => {
    // The reference door is 177px wide x 335px tall on screen
    // (a 0.53 ratio). The drawn doors were 60x260 (0.23) —
    // tall thin slabs. The panel's painted door is 111x202
    // (0.55) — the wider v2 crop keeps the whole door, so the
    // ratio is the reference's own, not a clipped one.
    expect(AGORA_WEST_WALL_PAINTED_DOOR).toEqual({ x: 62, y: 39, w: 111, h: 202 });
    const ratio = DOOR.w / DOOR.h;
    expect(ratio).toBeCloseTo(0.53, 1);
    expect(DOOR.w).toBeGreaterThan(100);
    expect(DOOR.h).toBeGreaterThan(DOOR.w);
    // The painted window is the illustration's left-edge window,
    // cut off by the panel edge exactly as in the illustration.
    expect(AGORA_WEST_WALL_PAINTED_WINDOW).toEqual({ x: 0, y: 0, w: 58, h: 219 });
    expect(WINDOW.x).toBe(0);
    expect(WINDOW.h).toBeGreaterThan(WINDOW.w);
  });

  it('the panel is the reference crop, uniformly scaled, masked to the face', () => {
    expect(AGORA_WEST_WALL_IMAGE_KEY).toBe('agora-west-wall');
    expect(AGORA_WEST_WALL_IMAGE_PATH).toBe('/assets/sprites/agora-west-wall.png');
    expect(AGORA_WEST_WALL_IMAGE_CROP).toEqual({ x: 0, y: 0, w: 320, h: 385 });
    expect(AGORA_WEST_WALL_PANEL).toEqual({ x: 0, y: 0, w: 200, h: 241 });
    // Uniform scale: 200/320 wide, 241/385 tall — both 0.625,
    // so nothing is warped thin. v1 was 300 wide (which cut
    // the door's right side) and floated at y=60.
    expect(AGORA_WEST_WALL_PANEL.y).toBe(0);
    const sx = AGORA_WEST_WALL_PANEL.w / AGORA_WEST_WALL_IMAGE_CROP.w;
    const sy = AGORA_WEST_WALL_PANEL.h / AGORA_WEST_WALL_IMAGE_CROP.h;
    expect(Math.abs(sx - sy)).toBeLessThan(0.05);
    // The mask's right edge IS the wall's inner edge at the
    // panel's top and bottom — the picture never hangs over
    // the floor.
    expect(AGORA_WEST_WALL_PANEL_MASK.topRightX)
      .toBeCloseTo(westWallInnerEdgeX(AGORA_WEST_WALL_PANEL.y), 0);
    expect(AGORA_WEST_WALL_PANEL_MASK.bottomRightX)
      .toBeCloseTo(westWallInnerEdgeX(AGORA_WEST_WALL_PANEL.y + AGORA_WEST_WALL_PANEL.h), 0);
    // The painted door sits inside the panel, and the panel
    // sits inside the wall band.
    expect(DOOR.x).toBeGreaterThanOrEqual(AGORA_WEST_WALL_PANEL.x);
    expect(DOOR.x + DOOR.w).toBeLessThanOrEqual(AGORA_WEST_WALL_PANEL.x + AGORA_WEST_WALL_PANEL.w);
    expect(DOOR.y).toBeGreaterThanOrEqual(AGORA_WEST_WALL_PANEL.y);
    expect(DOOR.y + DOOR.h).toBeLessThanOrEqual(AGORA_WEST_WALL_PANEL.y + AGORA_WEST_WALL_PANEL.h);
  });

  it('the monstera is a moderate potted plant now', () => {
    expect(AGORA_WEST_MONSTERA.pot).toEqual({ x: 138, y: 520, w: 30, h: 24 });
    expect(AGORA_WEST_MONSTERA.leaves).toHaveLength(5);
    // No giant leaves: the tallest leaf is 70px, not ~130px.
    for (const leaf of AGORA_WEST_MONSTERA.leaves) {
      expect(leaf.h).toBeLessThanOrEqual(70);
      expect(leaf.w).toBeLessThanOrEqual(18);
    }
    const top = Math.min(...AGORA_WEST_MONSTERA.leaves.map((l) => l.cy - l.h / 2));
    expect(top).toBe(425);
  });
});

describe('the west wall is ANGLED — it recedes to the back', () => {
  it('the wall face is a pentagon, not a straight rectangle', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const face = fillPointsCalls(gfx, WALL_YELLOW).find(
      (c) => c.args[0].length === 5 && c.args[0][0].x === 0 && c.args[0][0].y === 0,
    );
    expect(face, 'west wall face pentagon in #fcc960').toBeDefined();
    expect(face.args[0]).toEqual(westWallFacePoints());
    // The old straight strip is gone.
    const old = fillRects(gfx, WALL_YELLOW).find(
      (c) => c.args[0] === 0 && c.args[1] === 0 && c.args[2] === 200 && c.args[3] === 650,
    );
    expect(old, 'old straight west wall (0, 0, 200, 650) must not be painted').toBeUndefined();
  });

  it('the inner edge is a diagonal ink line to y=360, then straight south', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const diagonal = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 3 && c.line.color === 0x2b2118
        && c.args[0] === WEST_TOP_X && c.args[1] === 0 && c.args[2] === 200 && c.args[3] === DIAG_END_Y,
    );
    expect(diagonal, 'diagonal ink line (176, 0)-(200, 360)').toBeDefined();
    const straight = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 3 && c.line.color === 0x2b2118
        && c.args[0] === 200 && c.args[1] === DIAG_END_Y && c.args[2] === 200 && c.args[3] === 650,
    );
    expect(straight, 'straight ink line (200, 360)-(200, 650)').toBeDefined();
    // The old single vertical line (200, 0)-(200, 650) is gone.
    const old = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 3 && c.line.color === 0x2b2118
        && c.args[0] === 200 && c.args[1] === 0 && c.args[2] === 200 && c.args[3] === 650,
    );
    expect(old, 'old ink line (200, 0)-(200, 650) must not be painted').toBeUndefined();
  });

  it('the north wall extends west to the angled corner — no dimmed notch', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const north = fillRects(gfx, WALL_YELLOW).find(
      (c) => c.args[0] === WEST_TOP_X && c.args[1] === 0
        && c.args[2] === BOUNDARY.maxX - WEST_TOP_X && c.args[3] === 200,
    );
    expect(north, 'north wall fill (176, 0, 924, 200)').toBeDefined();
    // Every point of the corner square (0..200, 0..200) is covered
    // by a wall fill — the pentagon or the extended north wall.
    const face = westWallFacePoints();
    for (const [x, y] of [[0, 0], [100, 100], [199, 199], [500, 100], [100, 400]]) {
      const inRect = x >= 176 && x < 1100 && y >= 0 && y < 200;
      const inFace = pointInPolygon({ x, y }, face);
      expect(inRect || inFace, `point (${x}, ${y}) is covered by a wall fill`).toBe(true);
    }
  });

  it('light falls at the top of the angled face, following the diagonal', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const light = fillPointsCalls(gfx, 0xfcd379).find(
      (c) => c.args[0].length === 4 && c.args[0][0].x === 0 && c.args[0][0].y === 0,
    );
    expect(light, 'west light band quad').toBeDefined();
    // Top edge (176px) shorter than the bottom edge: the band
    // follows the diagonal down to (180.27, 64).
    expect(light.args[0][1]).toEqual({ x: 176, y: 0 });
    expect(light.args[0][2].x).toBeCloseTo(180.27, 1);
    expect(light.args[0][2].y).toBe(64);
    expect(light.args[0][3]).toEqual({ x: 0, y: 64 });
    // The old straight light rect is gone.
    const old = fillRects(gfx, 0xfcd379).find(
      (c) => c.args[0] === 0 && c.args[1] === 0 && c.args[2] === 200 && c.args[3] === 64,
    );
    expect(old, 'old west light rect (0, 0, 200, 64) must not be painted').toBeUndefined();
    // The north light band runs west to the angled corner too.
    const north = fillRects(gfx, 0xfcd379).find(
      (c) => c.args[0] === WEST_TOP_X && c.args[1] === 0
        && c.args[2] === BOUNDARY.maxX - WEST_TOP_X && c.args[3] === 64,
    );
    expect(north, 'north light band (176, 0, 924, 64)').toBeDefined();
  });

  it('the north wall still deepens low down, above the wainscot', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const dark = fillRects(gfx, 0xf0b13e).find(
      (c) => c.args[0] === BOUNDARY.minX && c.args[1] === 140
        && c.args[2] === BOUNDARY.maxX - BOUNDARY.minX && c.args[3] === 38,
    );
    expect(dark, 'north dark band (200, 140, 900, 38) — not extended west').toBeDefined();
  });

  it('the south and east sides stay open — no wall there', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    for (const c of fillRects(gfx, WALL_YELLOW)) {
      const [x, y, w, h] = c.args;
      expect(x + w).toBeLessThanOrEqual(BOUNDARY.maxX);
      expect(y + h).toBeLessThanOrEqual(BOUNDARY.maxY);
    }
    for (const c of fillPointsCalls(gfx, WALL_YELLOW)) {
      for (const p of c.args[0]) {
        expect(p.x).toBeLessThanOrEqual(BOUNDARY.maxX);
        expect(p.y).toBeLessThanOrEqual(BOUNDARY.maxY);
      }
    }
  });
});

describe('the wainscot follows the angled edge', () => {
  it('the wainscot is a diagonal band to y=360, then a vertical strip', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const band = fillPointsCalls(gfx, AGORA_WALL_WAINSCOT).find(
      (c) => c.args[0].length === 4 && c.args[0][0].x === WEST_TOP_X && c.args[0][0].y === 0,
    );
    expect(band, 'diagonal wainscot band').toBeDefined();
    const [a, b, c, d] = band.args[0];
    expect(a).toEqual({ x: 176, y: 0 });
    expect(b).toEqual({ x: 200, y: 360 });
    // The band is 22px wide, measured perpendicular to the diagonal.
    const dist = Math.abs((b.x - a.x) * (a.y - c.y) - (a.x - c.x) * (b.y - a.y))
      / Math.hypot(b.x - a.x, b.y - a.y);
    expect(dist).toBeCloseTo(22, 1);
    expect(c.y).toBeGreaterThan(360);
    expect(c.x).toBeLessThan(200);
    expect(d.x).toBeCloseTo(154.05, 1);
    expect(d.y).toBeCloseTo(1.46, 1);
    const strip = fillRects(gfx, AGORA_WALL_WAINSCOT).find(
      (call) => call.args[0] === 178 && call.args[1] === 360 && call.args[2] === 22 && call.args[3] === 290,
    );
    expect(strip, 'vertical wainscot strip (178, 360, 22, 290)').toBeDefined();
    // The old full-height wainscot strip is gone.
    const old = fillRects(gfx, AGORA_WALL_WAINSCOT).find(
      (call) => call.args[0] === 178 && call.args[1] === 0 && call.args[2] === 22 && call.args[3] === 650,
    );
    expect(old, 'old wainscot strip (178, 0, 22, 650) must not be painted').toBeUndefined();
  });

  it('the rail runs diagonally to y=360, then straight down', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const diagonal = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 3 && c.line.color === AGORA_WALL_WAINSCOT_RAIL
        && Math.abs(c.args[0] - 152.55) < 0.1 && Math.abs(c.args[1] - 1.56) < 0.1
        && Math.abs(c.args[2] - 176.55) < 0.1 && Math.abs(c.args[3] - 361.56) < 0.1,
    );
    expect(diagonal, 'diagonal rail line').toBeDefined();
    const strip = fillRects(gfx, AGORA_WALL_WAINSCOT_RAIL).find(
      (c) => c.args[0] === 175 && c.args[1] === 360 && c.args[2] === 3 && c.args[3] === 290,
    );
    expect(strip, 'vertical rail strip (175, 360, 3, 290)').toBeDefined();
    const old = fillRects(gfx, AGORA_WALL_WAINSCOT_RAIL).find(
      (c) => c.args[0] === 175 && c.args[1] === 0 && c.args[2] === 3 && c.args[3] === 650,
    );
    expect(old, 'old rail strip (175, 0, 3, 650) must not be painted').toBeUndefined();
  });

  it('seams run across the diagonal band and down the strip', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // The panel seams are faint ink lines (alpha 0.25), like the
    // north wall's seams — not the rail color.
    const seamLines = gfx.calls.filter(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 1.5
        && c.line.color === 0x2b2118,
    );
    const diagonalSeams = seamLines.filter(
      (c) => c.args[1] < 360 && c.args[3] < 370 && c.args[0] !== c.args[2]
        && Math.abs(c.args[0] - westWallInnerEdgeX(c.args[1])) < 2,
    );
    expect(diagonalSeams).toHaveLength(8);
    for (const seam of diagonalSeams) {
      // Each starts on the diagonal and runs ~22px down its width.
      expect(seam.args[0]).toBeCloseTo(westWallInnerEdgeX(seam.args[1]), 1);
      const len = Math.hypot(seam.args[2] - seam.args[0], seam.args[3] - seam.args[1]);
      expect(len).toBeCloseTo(22, 1);
    }
    const verticalSeams = seamLines.filter((c) => c.args[0] === 178 && c.args[2] === 200);
    expect(verticalSeams).toHaveLength(7); // y = 380, 424, …, 644
  });

  it('the halftone dots are clipped to the angled face', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const dots = gfx.calls.filter((c) => c.method === 'fillCircle' && c.fill === 0x2b2118);
    expect(dots.length).toBeGreaterThan(0);
    // The west loop paints dots on a grid x = 18 + 36k, the north
    // loop on x = 194 + 36k — the two grids are disjoint, so each
    // dot can be told apart by its x mod 36.
    for (const dot of dots) {
      const [x, y] = dot.args;
      if ((x - 18) % 36 === 0) {
        // West dots stop at the diagonal, not inside the wainscot.
        if (y < 360) {
          expect(x).toBeLessThan(westWallInnerEdgeX(y) - 25);
        } else {
          expect(x).toBeLessThan(175);
        }
      }
      if ((x - 194) % 36 === 0 && y < 200) {
        // North-wall dots stop at the diagonal, not inside the
        // west face.
        expect(x).toBeGreaterThanOrEqual(westWallInnerEdgeX(y) + 4);
      }
    }
    // With the gentle 24px diagonal, no north dot falls inside
    // the angled face any more — the first two are both painted.
    expect(dots.some((c) => c.args[0] === 194 && c.args[1] === 18)).toBe(true);
    expect(dots.some((c) => c.args[0] === 194 && c.args[1] === 54)).toBe(true);
  });
});

describe('the west wall is the reference image, not a drawing', () => {
  it('the panel image is placed once, at its panel rect, at wall depth', () => {
    const { images } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const panel = images.filter((i) => i.key === AGORA_WEST_WALL_IMAGE_KEY);
    expect(panel, 'exactly one west-wall panel image').toHaveLength(1);
    expect(panel[0].x).toBe(AGORA_WEST_WALL_PANEL.x + AGORA_WEST_WALL_PANEL.w / 2);
    expect(panel[0].y).toBe(AGORA_WEST_WALL_PANEL.y + AGORA_WEST_WALL_PANEL.h / 2);
    expect(panel[0].displayW).toBe(AGORA_WEST_WALL_PANEL.w);
    expect(panel[0].displayH).toBe(AGORA_WEST_WALL_PANEL.h);
    // Same depth as the wall graphics: above the floor, below
    // every player, pet and piece of furniture.
    expect(panel[0].depth).toBe(DEPTH.GROUND + 1);
  });

  it('no code-drawn door or window is painted any more', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // The drawn door body (warm brown parallelograms) and the
    // drawn window frame (cream parallelograms) are gone — the
    // panel carries the door and window now.
    expect(fillPointsCalls(gfx, 0x7a4a28)).toHaveLength(0);
    expect(fillPointsCalls(gfx, 0xfdf3d8)).toHaveLength(0);
    // No drawn wreath (green ring), bow, knob, clouds or sill.
    expect(gfx.calls.filter((c) => c.method === 'fillCircle' && c.fill === 0x166534)).toHaveLength(0);
    expect(gfx.calls.filter((c) => c.method === 'fillCircle' && c.fill === 0xffffff
      && c.args[0] >= 70 && c.args[0] <= 190 && c.args[1] >= 100 && c.args[1] <= 260)).toHaveLength(0);
    // The old drawn door/window rectangles are gone too.
    for (const [name, r, color] of [
      ['v1 door', V1_DOOR, 0x7a4a28],
      ['v1.1 door', V11_DOOR, 0x7a4a28],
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

  it('the panel only shows on the Agora ground floor', () => {
    const upstairs = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 1);
    expect(upstairs.images.filter((i) => i.key === AGORA_WEST_WALL_IMAGE_KEY)).toHaveLength(0);
    const patio = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 2);
    expect(patio.images.filter((i) => i.key === AGORA_WEST_WALL_IMAGE_KEY)).toHaveLength(0);
  });

  it('redrawing the floor does not stack panels', () => {
    const { layout, images } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(images.filter((i) => i.key === AGORA_WEST_WALL_IMAGE_KEY)).toHaveLength(1);
    const first = images.find((i) => i.key === AGORA_WEST_WALL_IMAGE_KEY);
    layout.drawFloor(0);
    expect(first.destroyed, 'the first panel is destroyed on redraw').toBe(true);
    expect(images.filter((i) => i.key === AGORA_WEST_WALL_IMAGE_KEY)).toHaveLength(2);
  });
});

describe('the monstera is a moderate plant on the floor', () => {
  it('a small terracotta pot with five short leaves', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const pot = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === MONSTERA_POT.x && c.args[1] === MONSTERA_POT.y
        && c.args[2] === MONSTERA_POT.w && c.args[3] === MONSTERA_POT.h,
    );
    expect(pot, 'monstera pot (138, 520, 30, 24)').toBeDefined();
    const leaves = gfx.calls.filter(
      (c) => c.method === 'fillEllipse' && c.fill === 0x15803d
        && c.args[0] >= 135 && c.args[0] <= 170 && c.args[1] >= 420 && c.args[1] <= 520,
    );
    expect(leaves).toHaveLength(5);
    for (const leaf of leaves) {
      expect(leaf.args[3]).toBeLessThanOrEqual(70);
    }
    // The old oversized pot and leaves are gone.
    const oldPot = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === 125 && c.args[1] === 470
        && c.args[2] === 40 && c.args[3] === 32,
    );
    expect(oldPot, 'v1 monstera pot (125, 470, 40, 32) must not be painted').toBeUndefined();
    const giantLeaves = gfx.calls.filter(
      (c) => c.method === 'fillEllipse' && c.fill === 0x15803d && c.args[3] >= 100,
    );
    expect(giantLeaves).toHaveLength(0);
  });

  it('the monstera sits on the floor below the window, inside the wall band', () => {
    const top = Math.min(...AGORA_WEST_MONSTERA.leaves.map((l) => l.cy - l.h / 2));
    expect(top).toBeGreaterThan(WINDOW.y + WINDOW.h);
    expect(MONSTERA_POT.x + MONSTERA_POT.w).toBeLessThan(178);
    expect(MONSTERA_POT.y).toBeGreaterThan(DOOR.y + DOOR.h);
    expect(MONSTERA_POT.y + MONSTERA_POT.h).toBeLessThanOrEqual(BOUNDARY.maxY);
  });
});

describe('no prompt floats across the angled wall', () => {
  it('clampAgoraPromptX moves a prompt east of the wall face', () => {
    // A wide prompt centred on a player at the bar's west end.
    expect(clampAgoraPromptX(280, 380, 240)).toBe(390);
    // A prompt already east of the wall is untouched.
    expect(clampAgoraPromptX(580, 380, 240)).toBe(580);
    // Higher up, the diagonal edge is further west — less clamping.
    expect(clampAgoraPromptX(280, 380, 150)).toBe(384);
    // Below the diagonal the edge is the straight wall.
    expect(clampAgoraPromptX(200, 380, 650)).toBe(398);
    // A prompt already over the wall is pushed east of it.
    expect(clampAgoraPromptX(100, 100, 240)).toBe(250);
    // Zero width: the centre itself must clear the wall.
    expect(clampAgoraPromptX(100, 0, 240)).toBe(200);
    // A centre already east of the wall is untouched.
    expect(clampAgoraPromptX(200, 0, 240)).toBe(200);
  });

  it('the clamp only grows as you go south, never shrinks', () => {
    for (let y = 0; y < 650; y += 50) {
      expect(clampAgoraPromptX(200, 380, y + 50))
        .toBeGreaterThanOrEqual(clampAgoraPromptX(200, 380, y));
    }
  });

  it('the clamp is the same function the lights prompt goes through', () => {
    // v1.1 clamped only the drink prompt, so the lights prompt
    // ("Grab a light string…") still floated across the door in
    // the screenshot. The v2 clamp is prompt-agnostic: any
    // player-following prompt centred west of the wall is pushed
    // east — including a narrow lights prompt at the lights box.
    expect(clampAgoraPromptX(240, 220, 300)).toBeGreaterThan(240);
    expect(clampAgoraPromptX(240, 220, 300)).toBe(176 + 24 * 300 / 360 + 8 + 110);
  });
});

describe('the west door is a REAL exit to the patio', () => {
  it('the layout carries the west exit zone, same pattern as the south door', () => {
    const exit = agora.floors[0].zones.find((z) => z.westDoorExit === true);
    expect(exit, 'west door exit zone').toBeDefined();
    expect(exit).toMatchObject(AGORA_WEST_DOOR_EXIT);
    expect(exit.type).toBe('door');
    expect(exit.toFloor).toBe(2);
    expect(exit.solid).toBe(false);
    // Two functional doors on the ground floor now: the south
    // patio door and the west door, both to the patio.
    const doors = agora.floors[0].zones.filter((z) => z.type === 'door');
    expect(doors).toHaveLength(2);
    const south = doors.find((z) => z.label === '🌿 Patio');
    expect(south).toMatchObject({ x: 800, y: 615, w: 90, h: 35, toFloor: 2 });
  });

  it('the exit strip is walkable floor, clear of every solid', () => {
    const e = AGORA_WEST_DOOR_EXIT;
    // Inside the walkable boundary, clear of the bar (x >= 280),
    // the teal couch (y >= 340) and the stairs (y >= 500).
    expect(e.x).toBeGreaterThanOrEqual(200);
    expect(e.y).toBeGreaterThanOrEqual(200);
    expect(e.x + e.w).toBeLessThanOrEqual(1100);
    expect(e.y + e.h).toBeLessThanOrEqual(650);
    const { layout } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(layout.isPointInsideRoom(e.x + e.w / 2, e.y + e.h / 2, 18)).toBe(true);
    expect(layout.collidesWithSolid(e.x + e.w / 2, e.y + e.h / 2, 18)).toBe(false);
    for (const zone of agora.floors[0].zones) {
      if (zone.type === 'wall' || zone.type === 'wall_polygon' || zone === agora.floors[0].zones.find((z) => z.westDoorExit)) continue;
      if (!zone.solid) continue;
      expect(rectsIntersect(zone, e), `solid zone ${zone.label} must not block the exit strip`).toBe(false);
    }
  });

  it('the exit strip sits in front of the painted door', () => {
    const e = AGORA_WEST_DOOR_EXIT;
    // The strip is the floor in front of the painted door's
    // lower half: it starts inside the door's y-range (v2's
    // door foot is at y=241, and the strip runs y 210..330,
    // so it overlaps the door's lower half and continues onto
    // the floor below it), just east of the wall face.
    expect(e.y).toBeGreaterThanOrEqual(DOOR.y);
    expect(e.y).toBeLessThan(DOOR.y + DOOR.h);
    expect(e.y + e.h).toBeGreaterThan(DOOR.y + DOOR.h);
    expect(e.x).toBeGreaterThanOrEqual(200);
    expect(e.x).toBeLessThan(DOOR.x + DOOR.w + 100);
  });

  it('stepping on the strip switches to the patio; standing elsewhere does not', () => {
    const { layout } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(layout.escalatorZones.filter((z) => z.type === 'door')).toHaveLength(2);
    const west = layout.escalatorZones.find((z) => z.x === AGORA_WEST_DOOR_EXIT.x);
    expect(west).toMatchObject({ x: 200, y: 210, w: 70, h: 120, toFloor: 2 });
    expect(layout.checkEscalator(235, 270)).toMatchObject({ toFloor: 2 });
    expect(layout.checkEscalator(235, 200)).toBeNull();
    expect(layout.checkEscalator(600, 560)).toBeNull();
  });

  it('no fake second door is painted on the floor in front of the real one', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // The generic 'door' case paints a lit gold rect (x+6, y+6,
    // w-12, h-12) — for the west exit that rect would sit on the
    // floor at (206, 216, 58, 108). It must not be painted: the
    // painted door on the wall IS the door.
    const fake = gfx.calls.find(
      (c) => c.method === 'fillRect' && c.fill === 0xfbbf24
        && c.args[0] === 206 && c.args[1] === 216 && c.args[2] === 58 && c.args[3] === 108,
    );
    expect(fake, 'no lit gold floor rect for the west exit').toBeUndefined();
    // The south door keeps its lit opening.
    const south = gfx.calls.find(
      (c) => c.method === 'fillRect' && c.fill === 0xfbbf24
        && c.args[0] === 806 && c.args[1] === 621 && c.args[2] === 78 && c.args[3] === 23,
    );
    expect(south, 'south patio door keeps its lit opening').toBeDefined();
  });

  it("the '🌿 Outside' label is painted under the door on the wall", () => {
    drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const label = recordedTexts.find((t) => t.text === '🌿 Outside');
    expect(label, "'🌿 Outside' label").toBeDefined();
    expect(label.x).toBe(AGORA_WEST_DOOR_EXIT_LABEL.x);
    expect(label.y).toBe(AGORA_WEST_DOOR_EXIT_LABEL.y);
    expect(AGORA_WEST_DOOR_EXIT_LABEL).toEqual({ x: 118, y: 258 });
  });

  it('the patio lands the player by the south door, which leads back inside', () => {
    expect(agora.floors[2].spawn).toEqual({ x: 845, y: 570 });
    const back = agora.floors[2].zones.find((z) => z.type === 'door');
    expect(back).toMatchObject({ x: 800, y: 615, w: 90, h: 35, label: '🚪 Inside', toFloor: 0 });
  });

  it('no interact or solid zone intersects the painted door', () => {
    const doorBox = { x: DOOR.x, y: DOOR.y, w: DOOR.w, h: DOOR.h };
    for (const zone of agora.floors[0].zones) {
      // The 'wall' zone is a layout marker covering the whole
      // floor, not a real zone — it overlaps everything by design.
      // The exit strip is floor in front of the door, not on it.
      if (zone.type === 'wall' || zone.type === 'wall_polygon' || zone.westDoorExit) continue;
      expect(rectsIntersect(zone, doorBox), `zone ${zone.label} must not overlap the door`).toBe(false);
    }
  });
});

describe('the couch sits below the door, on the floor', () => {
  it('the teal couch is unchanged and clear of the door', () => {
    const couch = agora.floors[0].zones.find((z) => z.type === 'couch' && z.x === COUCH.x && z.y === COUCH.y);
    expect(couch, 'couch at (230, 330)').toBeDefined();
    expect(couch.w).toBe(COUCH.w);
    expect(couch.h).toBe(COUCH.h);
    expect(couch.solid).toBe(true);
    // The door's bounding box is west of the couch — they never meet.
    const doorBox = { x: DOOR.x, y: DOOR.y, w: DOOR.w, h: DOOR.h };
    expect(rectsIntersect(couch, doorBox)).toBe(false);
    // The door starts north of the couch (its top is above the couch).
    expect(DOOR.y).toBeLessThan(COUCH.y);
  });
});

describe('the north wall, bar and Milo are unchanged', () => {
  it('the poster zones stay in the layout — their drawing is the north panel now', () => {
    // Walls image v2 (`sq-agora-walls-image-v2`): the four
    // posters are painted in the north panel, so the code boards
    // are NOT drawn on the ground floor any more. The layout
    // zones stay — they are the record of what hangs where.
    const posters = agora.floors[0].zones.filter((z) => z.type === 'poster');
    expect(posters).toHaveLength(4);
    const byLabel = Object.fromEntries(posters.map((p) => [p.label, p]));
    expect(byLabel['AGORA']).toMatchObject({ x: 400, y: 70, w: 400, h: 30 });
    expect(byLabel['LIVE MUSIC FRIDAY — 6PM!']).toMatchObject({ x: 240, y: 85, w: 150, h: 40 });
    expect(byLabel['OPEN 8AM–8PM']).toMatchObject({ x: 810, y: 85, w: 110, h: 30 });
    expect(byLabel["TODAY'S SPECIAL: GINGERBREAD LATTE!"]).toMatchObject({ x: 700, y: 130, w: 170, h: 40 });
    // None of the four code poster boards is painted.
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    for (const p of posters) {
      const board = fillRects(gfx, 0x7a4a28).find(
        (c) => c.args[0] === p.x && c.args[1] === p.y && c.args[2] === p.w && c.args[3] === p.h,
      );
      expect(board, `code poster board for '${p.label}' must not be painted`).toBeUndefined();
    }
    // No code poster label floats over the panel either.
    for (const p of posters) {
      expect(recordedTexts.find((t) => t.text === p.label), `no '${p.label}' text`).toBeUndefined();
    }
  });

  it('the portrait zone stays in the layout — its drawing is the north panel now', () => {
    const portrait = agora.floors[0].zones.find((z) => z.type === 'portrait');
    expect(portrait, 'portrait zone').toBeDefined();
    expect(portrait).toMatchObject({ x: 980, y: 60, w: 100, h: 60 });
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const frame = fillRects(gfx, 0x4a2f1d).find(
      (c) => c.args[0] === portrait.x && c.args[1] === portrait.y
        && c.args[2] === portrait.w && c.args[3] === portrait.h,
    );
    expect(frame, 'code portrait frame must not be painted').toBeUndefined();
    expect(recordedTexts.find((t) => t.text === 'Portrait'), "no 'Portrait' label").toBeUndefined();
  });

  it('the bar zone and Milo are exactly where v1 left them', () => {
    const bar = agora.floors[0].zones.find((z) => z.label === '☕ Coffee Bar');
    expect(bar).toMatchObject({ x: 280, y: 210, w: 600, h: 64 });
    expect(MILO_POSITION).toEqual({ x: 580, y: 300 });
  });

  it('the code hanging plant is gone from the ground floor — it is painted in the north panel', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const pot = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === 905 && c.args[1] === 12 && c.args[2] === 50 && c.args[3] === 22,
    );
    expect(pot, 'code hanging-plant pot (905, 12, 50, 22) must not be painted').toBeUndefined();
    // The monstera pot is a different pot and still paints.
    const monstera = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === 138 && c.args[1] === 520 && c.args[2] === 30 && c.args[3] === 24,
    );
    expect(monstera, 'monstera pot (138, 520, 30, 24) still paints').toBeDefined();
  });
});

describe('the north wall is the reference image too', () => {
  it('the north panel is the reference crop, uniformly scaled', () => {
    expect(AGORA_NORTH_WALL_IMAGE_KEY).toBe('agora-north-wall');
    expect(AGORA_NORTH_WALL_IMAGE_PATH).toBe('/assets/sprites/agora-north-wall.png');
    expect(AGORA_NORTH_WALL_IMAGE_CROP).toEqual({ x: 285, y: 0, w: 995, h: 260 });
    expect(AGORA_NORTH_WALL_PANEL).toEqual({ x: 255, y: 0, w: 765, h: 200 });
    // Uniform scale: 765/995 wide, 200/260 tall — both 0.769.
    const sx = AGORA_NORTH_WALL_PANEL.w / AGORA_NORTH_WALL_IMAGE_CROP.w;
    const sy = AGORA_NORTH_WALL_PANEL.h / AGORA_NORTH_WALL_IMAGE_CROP.h;
    expect(Math.abs(sx - sy)).toBeLessThan(0.01);
    // The panel starts just east of the west wall's inner edge
    // and runs to the room's east edge; its bottom is the
    // wall/floor line, 10px above the bar zone's top.
    expect(AGORA_NORTH_WALL_PANEL.x).toBeGreaterThanOrEqual(200);
    expect(AGORA_NORTH_WALL_PANEL.x + AGORA_NORTH_WALL_PANEL.w).toBeLessThanOrEqual(BOUNDARY.maxX);
    expect(AGORA_NORTH_WALL_PANEL.y + AGORA_NORTH_WALL_PANEL.h).toBe(BOUNDARY.minY);
  });

  it('every painted element sits inside the north panel', () => {
    const panel = AGORA_NORTH_WALL_PANEL;
    expect(AGORA_NORTH_WALL_PAINTED).toEqual({
      sign: { x: 470, y: 8, w: 200, h: 73 },
      liveMusic: { x: 324, y: 8, w: 85, h: 77 },
      open: { x: 682, y: 88, w: 46, h: 39 },
      special: { x: 686, y: 127, w: 46, h: 50 },
      hangingPlant: { x: 743, y: 0, w: 93, h: 142 },
      portrait: { x: 847, y: 42, w: 89, h: 112 },
      guitar: { x: 451, y: 77, w: 46, h: 54 },
    });
    for (const [name, r] of Object.entries(AGORA_NORTH_WALL_PAINTED)) {
      expect(r.x, `${name} inside panel`).toBeGreaterThanOrEqual(panel.x);
      expect(r.x + r.w, `${name} inside panel`).toBeLessThanOrEqual(panel.x + panel.w);
      expect(r.y, `${name} inside panel`).toBeGreaterThanOrEqual(panel.y);
      expect(r.y + r.h, `${name} inside panel`).toBeLessThanOrEqual(panel.y + panel.h);
    }
    // The painted sign is where the code AGORA poster zone was,
    // and the painted portrait where the code portrait zone was —
    // the panel carries what the suppression removed.
    expect(AGORA_NORTH_WALL_PAINTED.sign.x).toBeGreaterThanOrEqual(400);
    expect(AGORA_NORTH_WALL_PAINTED.portrait.x).toBeGreaterThanOrEqual(847);
  });

  it('the north panel image is placed once, at its panel rect, at wall depth', () => {
    const { images } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const panel = images.filter((i) => i.key === AGORA_NORTH_WALL_IMAGE_KEY);
    expect(panel, 'exactly one north-wall panel image').toHaveLength(1);
    expect(panel[0].x).toBe(AGORA_NORTH_WALL_PANEL.x + AGORA_NORTH_WALL_PANEL.w / 2);
    expect(panel[0].y).toBe(AGORA_NORTH_WALL_PANEL.y + AGORA_NORTH_WALL_PANEL.h / 2);
    expect(panel[0].displayW).toBe(AGORA_NORTH_WALL_PANEL.w);
    expect(panel[0].displayH).toBe(AGORA_NORTH_WALL_PANEL.h);
    expect(panel[0].depth).toBe(DEPTH.GROUND + 1);
    // Both panels are placed, at the same depth.
    const west = images.filter((i) => i.key === AGORA_WEST_WALL_IMAGE_KEY);
    expect(west).toHaveLength(1);
    expect(west[0].depth).toBe(DEPTH.GROUND + 1);
  });

  it('the north panel only shows on the Agora ground floor', () => {
    const upstairs = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 1);
    expect(upstairs.images.filter((i) => i.key === AGORA_NORTH_WALL_IMAGE_KEY)).toHaveLength(0);
    const patio = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 2);
    expect(patio.images.filter((i) => i.key === AGORA_NORTH_WALL_IMAGE_KEY)).toHaveLength(0);
  });

  it('redrawing the floor does not stack either panel', () => {
    const { layout, images } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(images.filter((i) => i.key === AGORA_NORTH_WALL_IMAGE_KEY)).toHaveLength(1);
    const first = images.find((i) => i.key === AGORA_NORTH_WALL_IMAGE_KEY);
    layout.drawFloor(0);
    expect(first.destroyed, 'the first north panel is destroyed on redraw').toBe(true);
    expect(images.filter((i) => i.key === AGORA_NORTH_WALL_IMAGE_KEY)).toHaveLength(2);
    expect(images.filter((i) => i.key === AGORA_WEST_WALL_IMAGE_KEY)).toHaveLength(2);
  });

  it('the bar still works with the north panel in place', () => {
    const { layout } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // The bar counter is an interact zone: walking up to it and
    // pressing E buys coffee, same as before the panel.
    const bar = layout.interactZones.find((z) => z.label === '☕ Coffee Bar');
    expect(bar, 'bar counter is an interact zone').toBeDefined();
    expect(bar).toMatchObject({ x: 280, y: 210, w: 600, h: 64 });
    // The bar counter is solid and drawn under the panel's
    // bottom edge: the code countertop (y ~212) sits where the
    // painted countertop was masked out, and the panel's bottom
    // (y=200) never overlaps the counter (y 210..274).
    expect(bar.y).toBeGreaterThanOrEqual(AGORA_NORTH_WALL_PANEL.y + AGORA_NORTH_WALL_PANEL.h);
    const counter = layout.currentZones.find((z) => z.label === '☕ Coffee Bar');
    expect(counter?.solid).toBe(true);
    // The '☕ AGORA COFFEE BAR' sign is a 'sign' zone, not a
    // poster, so it still draws under the panel.
    expect(recordedTexts.find((t) => t.text === '☕ AGORA COFFEE BAR'), "'☕ AGORA COFFEE BAR' sign text").toBeDefined();
    // Milo's position is unchanged, and she stands in front of
    // the panel's transparent Milo mask (head top y180, in the
    // mask's game rect) — not under the panel's bottom edge.
    expect(MILO_POSITION).toEqual({ x: 580, y: 300 });
    expect(MILO_POSITION.y).toBeGreaterThan(AGORA_NORTH_WALL_PANEL.y + AGORA_NORTH_WALL_PANEL.h);
  });
});

describe('everything stays on the wall, clear of the stairs and floor', () => {
  it('panel, painted door and window all end inside the wall band', () => {
    expect(AGORA_WEST_WALL_PANEL.x + AGORA_WEST_WALL_PANEL.w).toBeLessThanOrEqual(200);
    expect(DOOR.x + DOOR.w).toBeLessThanOrEqual(200);
    expect(WINDOW.x + WINDOW.w).toBeLessThan(178);
    expect(MONSTERA_POT.x + MONSTERA_POT.w).toBeLessThan(178);
  });

  it('no wall decor intersects the stairs or the floor interior', () => {
    const decor = [
      { x: DOOR.x, y: DOOR.y, w: DOOR.w, h: DOOR.h }, // painted door bounding box
      { x: WINDOW.x, y: WINDOW.y, w: WINDOW.w, h: WINDOW.h }, // painted window bounding box
      { x: 138, y: 425, w: 40, h: 119 }, // monstera bounding box
    ];
    for (const item of decor) {
      expect(rectsIntersect(item, STAIRS), `decor at (${item.x}, ${item.y}) must not touch the stairs`).toBe(false);
      expect(item.x + item.w).toBeLessThanOrEqual(BOUNDARY.minX);
    }
  });
});

describe('the patio, upstairs and Lola\'s are NOT angled', () => {
  it('the Agora patio keeps its grass and no wall at all', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 2);
    expect(fillRects(gfx, WALL_YELLOW)).toHaveLength(0);
    expect(fillPointsCalls(gfx, WALL_YELLOW)).toHaveLength(0);
    expect(fillRects(gfx, AGORA_WALL_WAINSCOT)).toHaveLength(0);
  });

  it('the Agora upstairs keeps its wood floor and no wall at all', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 1);
    expect(fillRects(gfx, WALL_YELLOW)).toHaveLength(0);
    expect(fillPointsCalls(gfx, WALL_YELLOW)).toHaveLength(0);
    expect(fillRects(gfx, AGORA_WALL_WAINSCOT)).toHaveLength(0);
  });

  it("Lola's keeps its old walls — no angled face, no wainscot", async () => {
    const { bar } = await import('../src/village/layouts/bar.js');
    const { gfx } = drawLayoutWithRecorder('lolas-depot', "Lola's Depot", bar, 0);
    expect(fillRects(gfx, WALL_YELLOW)).toHaveLength(0);
    expect(fillPointsCalls(gfx, WALL_YELLOW)).toHaveLength(0);
    expect(fillRects(gfx, AGORA_WALL_WAINSCOT)).toHaveLength(0);
  });
});

describe('walls image v2.1 — the north panel is a wall again, not an orange band', () => {
  // v2.1 (`sq-agora-walls-image-v2.1`): the user sent screenshot
  // `image-830fb287.png` — "not looking great". Measured causes:
  // (1) the v2 masks were filled FLAT orange (238,168,89) over
  // most of the panel below y~80, and the code bar (counter y210)
  // and Milo's head sit BELOW the panel, so nothing filled the
  // band; (2) the Christmas Lights progress label is a FIXED text
  // at (500, 165), across the panel, and the v2 prompt clamp only
  // covers player-following prompts, never it; (3) at 96px tall
  // Milo's head top was y204, a 4px sliver under the panel.
  // Fixes: masks transparent, label moved off the wall, Milo 120.

  // Minimal PNG decoder, same shape as the Milo sprite tests:
  // 8-bit, colour type 6 (RGBA), non-interlaced.
  function decodePngRgba8(buf) {
    let pos = 8;
    let width; let height; let bitDepth; let colorType; let interlace;
    const idat = [];
    while (pos < buf.length) {
      const len = buf.readUInt32BE(pos);
      const type = buf.toString('ascii', pos + 4, pos + 8);
      const data = buf.subarray(pos + 8, pos + 8 + len);
      if (type === 'IHDR') {
        width = data.readUInt32BE(0); height = data.readUInt32BE(4);
        bitDepth = data[8]; colorType = data[9]; interlace = data[12];
      } else if (type === 'IDAT') idat.push(data);
      pos += 12 + len;
    }
    expect(bitDepth).toBe(8);
    expect(colorType).toBe(6);
    expect(interlace).toBe(0);
    const raw = inflateSync(Buffer.concat(idat));
    const stride = width * 4;
    const out = Buffer.alloc(width * height * 4);
    let p = 0;
    for (let y = 0; y < height; y++) {
      const filter = raw[p++];
      const row = raw.subarray(p, p + stride);
      p += stride;
      const prev = y === 0 ? null : out.subarray((y - 1) * stride, y * stride);
      const cur = out.subarray(y * stride, (y + 1) * stride);
      for (let x = 0; x < stride; x++) {
        const a = x >= 4 ? cur[x - 4] : 0;
        const b = prev ? prev[x] : 0;
        const c = prev && x >= 4 ? prev[x - 4] : 0;
        const v = row[x];
        let recon;
        switch (filter) {
          case 0: recon = v; break;
          case 1: recon = (v + a) & 0xff; break;
          case 2: recon = (v + b) & 0xff; break;
          case 3: recon = (v + ((a + b) >> 1)) & 0xff; break;
          case 4: {
            const pa = Math.abs(b - c); const pb = Math.abs(a - c); const pc = Math.abs(a + b - 2 * c);
            const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
            recon = (v + pr) & 0xff; break;
          }
          default: throw new Error(`unknown PNG filter ${filter}`);
        }
        cur[x] = recon;
      }
    }
    return { width, height, data: out };
  }

  function northPanelPng() {
    const path = fileURLToPath(new URL('../public/assets/sprites/agora-north-wall.png', import.meta.url));
    return decodePngRgba8(readFileSync(path));
  }
  const pxAt = (img, x, y) => {
    const i = (y * img.width + x) * 4;
    return { r: img.data[i], g: img.data[i + 1], b: img.data[i + 2], a: img.data[i + 3] };
  };

  it('carries the v2.1 marker', () => {
    expect(NORTH_WALL_V21_MARKER).toBe('sq-agora-walls-image-v2.1');
    expect(AGORA_NORTH_WALL_MASK_MODE).toBe('transparent');
  });

  it('the masks are transparent in the PNG — no flat orange fill anywhere', () => {
    const img = northPanelPng();
    expect(img.width).toBe(765);
    expect(img.height).toBe(200);
    // The v2 flat fill (238,168,89,255) must be gone: exactly one
    // pixel of that colour exists in the reference illustration
    // itself (a genuine wall pixel), and no more.
    let flat = 0;
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const p = pxAt(img, x, y);
        if (p.r === 238 && p.g === 168 && p.b === 89 && p.a === 255) flat++;
      }
    }
    expect(flat, 'flat-orange fill pixels must be <= 1 (the illustration has one)').toBeLessThanOrEqual(1);
    // Mask centres are fully transparent, so the code wall shows.
    expect(pxAt(img, 115, 140).a, 'espresso mask centre').toBe(0);
    expect(pxAt(img, 305, 150).a, 'Milo mask centre').toBe(0);
    expect(pxAt(img, 505, 173).a, 'jukebox arch centre').toBe(0);
    expect(pxAt(img, 695, 157).a, 'tree top centre').toBe(0);
    expect(pxAt(img, 100, 194).a, 'countertop sliver').toBe(0);
  });

  it('the painted signs are still opaque in the PNG', () => {
    const img = northPanelPng();
    expect(pxAt(img, 315, 45).a, 'AGORA sign').toBe(255);
    expect(pxAt(img, 111, 46).a, 'LIVE MUSIC poster').toBe(255);
    expect(pxAt(img, 445, 140).a, "TODAY'S SPECIAL board").toBe(255);
    expect(pxAt(img, 636, 98).a, 'portrait').toBe(255);
    expect(pxAt(img, 534, 70).a, 'hanging plant').toBe(255);
    // The wall/floor ink line is baked into the panel's bottom edge.
    expect(pxAt(img, 400, 198), 'ink line at panel bottom').toMatchObject({ r: 43, g: 33, b: 24, a: 255 });
    expect(pxAt(img, 100, 198).a, 'ink line, west end').toBe(255);
  });

  it('Milo stands in front of the transparent mask — the panel cannot cover her', () => {
    expect(MILO_DISPLAY_HEIGHT).toBe(120);
    expect(MILO_DISPLAY_WIDTH).toBe(Math.round((120 * 260) / 768));
    const headTop = MILO_POSITION.y - MILO_DISPLAY_HEIGHT;
    expect(headTop, 'Milo head top').toBe(180);
    // Her head (x 559..601, y 180..300) overlaps the transparent
    // Milo mask's game rect, and her feet never moved.
    const mask = AGORA_NORTH_WALL_MILO_MASK_GAME;
    expect(MILO_POSITION.x).toBeGreaterThanOrEqual(mask.x);
    expect(MILO_POSITION.x).toBeLessThanOrEqual(mask.x + mask.w);
    expect(headTop).toBeGreaterThanOrEqual(mask.y);
    expect(headTop).toBeLessThan(mask.y + mask.h);
    expect(MILO_POSITION).toEqual({ x: 580, y: 300 });
    // Her name label rides above her head, clear of the counter.
    const labelY = MILO_POSITION.y - (MILO_DISPLAY_HEIGHT + 8);
    expect(labelY, 'Milo label y').toBe(172);
    expect(labelY).toBeLessThan(210);
  });

  it('the bar counter is below the panel, never under it', () => {
    const bar = agora.floors[0].zones.find((z) => z.label === '☕ Coffee Bar');
    expect(bar).toMatchObject({ x: 280, y: 210, w: 600, h: 64 });
    // Panel bottom (200) is above the counter top (210) and above
    // every counter item's top (countertop surface 244 - 32 = 212).
    expect(AGORA_NORTH_WALL_PANEL.y + AGORA_NORTH_WALL_PANEL.h).toBeLessThanOrEqual(bar.y);
    expect(AGORA_NORTH_WALL_PANEL.y + AGORA_NORTH_WALL_PANEL.h).toBeLessThanOrEqual(212);
  });

  it('the Christmas Lights label is off the wall, on the floor by the bar', () => {
    // Fixed label, not a player prompt: it used to sit at
    // (500, 165), across the north panel. Now it is south of
    // the bar front (counter ends y274), north of the rug
    // (top y345) and of Table 1's top (y~337) — on open floor.
    expect(LIGHTS_PROGRESS_LABEL_POS).toEqual({ x: 500, y: 292 });
    expect(LIGHTS_PROGRESS_LABEL_POS.y).toBeGreaterThan(AGORA_NORTH_WALL_PANEL.y + AGORA_NORTH_WALL_PANEL.h);
    expect(LIGHTS_PROGRESS_LABEL_POS.y).toBeGreaterThan(274);
    expect(LIGHTS_PROGRESS_LABEL_POS.y).toBeLessThan(337);
    expect(LIGHTS_PROGRESS_LABEL_POS.x).toBeGreaterThanOrEqual(280);
    expect(LIGHTS_PROGRESS_LABEL_POS.x).toBeLessThanOrEqual(880);
  });

  it('the west door still exits to the patio', () => {
    const exit = agora.floors[0].zones.find((z) => z.westDoorExit === true);
    expect(exit, 'west door exit zone').toBeDefined();
    expect(exit).toMatchObject({ toFloor: 2, solid: false });
    const { layout } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(layout.checkEscalator(235, 270)).toMatchObject({ toFloor: 2 });
  });
});
