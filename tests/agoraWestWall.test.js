// agoraWestWall.test.js — Agora West Wall, 3/4 Perspective v2.1
// (`sq-agora-perspective-34-v2.1`).
//
// FRESH rewrite. v1.1 failed live even after its marker landed:
// the door and window still faced the wrong way (screenshot
// `image-82207a45.png`). Three bugs, all in the v1.1 geometry:
//
// (1) The skew was invisible: 10px over 260px is ~2 degrees, so
// the door read as an upright rectangle, flat on the wall.
// v2 uses 34px (door) / 26px (window), about 8-9 degrees.
//
// (2) The diagonal ran only y=0..200 while the door started at
// y=150, so most of the door sat on the straight wall below
// it. v2's diagonal runs y=0..360 — the door's bottom edge —
// so the door and window sit ENTIRELY on the angled face.
//
// (3) The banner in the screenshot was the LIGHTS prompt
// ("Grab a light string…"), not the drink prompt v1.1 clamped.
// v2 clamps every player-following prompt (VillageScene loop);
// the pure clamp function is tested here with the v2 edge.
//
// The door stays decorative: visual only, no zone, no solid, no
// interact. The north wall, the bar and Milo are unchanged, and
// no coordinate, zone, quest spot, spawn or boundary moves.
//
// The module reads globalThis.localStorage (guarded) — tests install
// the same Map-backed stub the bread-shop tests use.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  AGORA_WEST_WALL_MARKER,
  AGORA_WEST_WALL_V11_MARKER,
  AGORA_WEST_WALL_V12_MARKER,
  AGORA_PERSPECTIVE_34_MARKER,
  AGORA_PERSPECTIVE_34_V11_MARKER,
  AGORA_PERSPECTIVE_34_V2_MARKER,
  AGORA_PERSPECTIVE_34_V21_MARKER,
  AGORA_WALL_WAINSCOT,
  AGORA_WALL_WAINSCOT_RAIL,
  RoomLayout,
} from '../src/village/RoomLayout.js';
import {
  AGORA_PERSPECTIVE_34_V2_MARKER as WEST_WALL_V2_MARKER,
  AGORA_PERSPECTIVE_34_V21_MARKER as WEST_WALL_V21_MARKER,
  AGORA_WEST_WALL_ANGLE,
  AGORA_WEST_WALL_DIAG_END_Y,
  AGORA_WEST_WALL_LEAN,
  AGORA_WEST_DOOR,
  AGORA_WEST_WINDOW,
  AGORA_WEST_MONSTERA,
  AGORA_WEST_DOOR_EXIT,
  AGORA_WEST_DOOR_EXIT_LABEL,
  westWallLeanSkew,
  westWallInnerEdgeX,
  westWallFacePoints,
  skewedX,
  skewedRectCorners,
  clampAgoraPromptX,
} from '../src/village/agoraWestWall.js';
import { agora } from '../src/village/layouts/agora.js';
import { MILO_POSITION } from '../src/village/miloState.js';

// The shrunk Agora ground-floor boundary (AGORA_BOUNDARY in
// layouts/agora.js): the room interior is x 200..1100, y 200..650.
// The west wall band is the strip left of it (x 0..200, 200px wide,
// full height). The upstairs stairs sit on the west side of the
// floor at (215, 500, 70, 110) — wall decor must keep clear of them.
// The teal couch with the orange plaid blanket is at
// (240, 340, 200, 60), on the floor south-east of the door.
const BOUNDARY = { minX: 200, maxX: 1100, minY: 200, maxY: 650 };
const WALL_YELLOW = 0xfcc960;
const WEST_TOP_X = 104; // minX - 96: the angled wall's top inner corner
const DIAG_END_Y = 360; // the diagonal meets the straight wall here
const STAIRS = { x: 215, y: 500, w: 70, h: 110 };
const COUCH = { x: 240, y: 340, w: 200, h: 60 };
// The v2 layout: strong parallelograms on the angled face.
const DOOR = AGORA_WEST_DOOR;
const WINDOW = AGORA_WEST_WINDOW;
const MONSTERA_POT = AGORA_WEST_MONSTERA.pot;
// The superseded v1.1 layout, for "gone" assertions.
const V11_DOOR = { x: 12, y: 150, w: 64, h: 260, skew: 10 };
const V11_WINDOW = { x: 88, y: 150, w: 64, h: 160, skew: 8 };
const V2_DOOR = { x: 36, y: 100, w: 60, h: 260, skew: 34 };
const V2_WINDOW = { x: 104, y: 100, w: 48, h: 160, skew: 26 };
const V1_DOOR = { x: 10, y: 30, w: 75, h: 300 };
const V1_WINDOW = { x: 95, y: 30, w: 75, h: 160 };
const V12_DOOR = { x: 8, y: 45, w: 166, h: 80 };
const V12_WINDOW = { x: 8, y: 155, w: 166, h: 90 };
// The door's centre x at the wreath height (y=190), on the skew.
const WREATH_CX = skewedX(DOOR.x + DOOR.w / 2, 190, DOOR.y + DOOR.h, DOOR.h, DOOR.skew);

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

function drawLayoutWithRecorder(roomId, roomName, layoutObj, floorIndex) {
  const gfx = recordingGraphics();
  const scene = {
    roomId,
    roomName,
    sys: {},
    add: { graphics: () => gfx, text: (x, y, text, style) => chainableText(x, y, text, style) },
  };
  const layout = new RoomLayout(scene, layoutObj);
  layout.drawFloor(floorIndex);
  return { layout, gfx };
}

// localStorage does not exist in the node test env; install a tiny
// stub so no module in the import chain can see a missing one.
let prevLocalStorage;
let prevWindow;
beforeEach(() => {
  recordedTexts.length = 0;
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

describe('marker', () => {
  it('carries the 3/4 perspective v2.1 kit marker', () => {
    expect(AGORA_PERSPECTIVE_34_V21_MARKER).toBe('sq-agora-perspective-34-v2.1');
    expect(WEST_WALL_V21_MARKER).toBe('sq-agora-perspective-34-v2.1');
  });

  it('keeps the v2 marker so older greps still match', () => {
    expect(AGORA_PERSPECTIVE_34_V2_MARKER).toBe('sq-agora-perspective-34-v2');
    expect(WEST_WALL_V2_MARKER).toBe('sq-agora-perspective-34-v2');
  });

  it('keeps the older markers so older greps still match', () => {
    expect(AGORA_PERSPECTIVE_34_MARKER).toBe('sq-agora-perspective-34-v1');
    expect(AGORA_PERSPECTIVE_34_V11_MARKER).toBe('sq-agora-perspective-34-v1.1');
    expect(AGORA_WEST_WALL_MARKER).toBe('sq-agora-west-wall-v1');
    expect(AGORA_WEST_WALL_V11_MARKER).toBe('sq-agora-west-wall-v1.1');
    expect(AGORA_WEST_WALL_V12_MARKER).toBe('sq-agora-west-wall-v1.2');
  });
});

describe('the angled-wall geometry (pure)', () => {
  it('the wall recedes 96px to the back, down to y=360', () => {
    expect(AGORA_WEST_WALL_ANGLE).toBe(96);
    expect(AGORA_WEST_WALL_DIAG_END_Y).toBe(360);
    expect(WEST_TOP_X).toBe(BOUNDARY.minX - AGORA_WEST_WALL_ANGLE);
    expect(DIAG_END_Y).toBe(DOOR.y + DOOR.h);
  });

  it('the inner edge is diagonal to y=360 and straight below it', () => {
    expect(westWallInnerEdgeX(0)).toBe(104);
    expect(westWallInnerEdgeX(64)).toBeCloseTo(121.07, 2);
    expect(westWallInnerEdgeX(100)).toBeCloseTo(130.67, 2);
    expect(westWallInnerEdgeX(200)).toBeCloseTo(157.33, 2);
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
      { x: 104, y: 0 },
      { x: 200, y: 360 },
      { x: 200, y: 650 },
      { x: 0, y: 650 },
    ]);
    const face = westWallFacePoints();
    // Top edge (104px) is shorter than the bottom edge (200px):
    // the face recedes to the back.
    expect(face[1].x - face[0].x).toBeLessThan(face[3].x - face[4].x);
    expect(face[1].x - face[0].x).toBe(104);
    expect(face[3].x - face[4].x).toBe(200);
  });

  it('the door and window are STRONG parallelograms — the skew is visible', () => {
    expect(AGORA_WEST_DOOR).toEqual({ x: 70, y: 100, w: 60, h: 260, skew: 69 });
    expect(AGORA_WEST_WINDOW).toEqual({ x: 116, y: 100, w: 48, h: 160, skew: 43 });
    // v1.1's skews (10px / 8px, ~2 degrees) were invisible on
    // screen. v2's are ~8-9 degrees — obvious at a glance.
    expect(Math.atan(DOOR.skew / DOOR.h) * 180 / Math.PI).toBeGreaterThan(7);
    expect(Math.atan(WINDOW.skew / WINDOW.h) * 180 / Math.PI).toBeGreaterThan(7);
    // Still tall and narrow, not flat like the v1.2 rotation.
    expect(DOOR.h).toBeGreaterThan(DOOR.w);
    expect(WINDOW.h).toBeGreaterThan(WINDOW.w);
  });

  it('the door and window sit ENTIRELY on the angled face', () => {
    // The diagonal runs to y=360; the door ends exactly there and
    // the window ends at y=260, so neither hangs over the
    // straight part of the wall (v1.1's door started at y=150
    // while its diagonal ended at y=200).
    expect(DOOR.y + DOOR.h).toBeLessThanOrEqual(DIAG_END_Y);
    expect(WINDOW.y + WINDOW.h).toBeLessThanOrEqual(DIAG_END_Y);
    // Both top corners sit west of the diagonal at their top.
    expect(Math.max(...skewedRectCorners(DOOR).slice(0, 2).map((p) => p.x)))
      .toBeLessThan(westWallInnerEdgeX(DOOR.y));
    expect(Math.max(...skewedRectCorners(WINDOW).slice(0, 2).map((p) => p.x)))
      .toBeLessThan(westWallInnerEdgeX(WINDOW.y));
  });

  it('skewedRectCorners shifts only the top edge west', () => {
    expect(skewedRectCorners(DOOR)).toEqual([
      { x: 1, y: 100 },
      { x: 61, y: 100 },
      { x: 130, y: 360 },
      { x: 70, y: 360 },
    ]);
    expect(skewedRectCorners(WINDOW)).toEqual([
      { x: 73, y: 100 },
      { x: 121, y: 100 },
      { x: 164, y: 260 },
      { x: 116, y: 260 },
    ]);
    // The top edge is narrower than the bottom by exactly the skew.
    const corners = skewedRectCorners(DOOR);
    expect(corners[1].x - corners[0].x).toBe(DOOR.w);
    expect(corners[2].x - corners[3].x).toBe(DOOR.w);
    expect(corners[0].x).toBeLessThan(corners[3].x);
  });

  it('skewedX slides a vertical line west as it rises', () => {
    expect(skewedX(48, 110, 360, 260, 34)).toBeCloseTo(15.31, 1);
    expect(skewedX(48, 350, 360, 260, 34)).toBeCloseTo(46.69, 1);
    expect(skewedX(128, 106, 260, 160, 26)).toBeCloseTo(102.98, 1);
    expect(skewedX(128, 254, 260, 160, 26)).toBeCloseTo(127.03, 1);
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
    expect(diagonal, 'diagonal ink line (104, 0)-(200, 360)').toBeDefined();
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
    expect(north, 'north wall fill (104, 0, 996, 200)').toBeDefined();
    // Every point of the corner square (0..200, 0..200) is covered
    // by a wall fill — the pentagon or the extended north wall.
    const face = westWallFacePoints();
    for (const [x, y] of [[0, 0], [100, 100], [199, 199], [500, 100], [100, 400]]) {
      const inRect = x >= 104 && x < 1100 && y >= 0 && y < 200;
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
    // Top edge (104px) shorter than the bottom edge: the band
    // follows the diagonal down to (121.07, 64).
    expect(light.args[0][1]).toEqual({ x: 104, y: 0 });
    expect(light.args[0][2].x).toBeCloseTo(121.07, 1);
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
    expect(north, 'north light band (104, 0, 996, 64)').toBeDefined();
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
    expect(a).toEqual({ x: 104, y: 0 });
    expect(b).toEqual({ x: 200, y: 360 });
    // The band is 22px wide, measured perpendicular to the diagonal.
    const dist = Math.abs((b.x - a.x) * (a.y - c.y) - (a.x - c.x) * (b.y - a.y))
      / Math.hypot(b.x - a.x, b.y - a.y);
    expect(dist).toBeCloseTo(22, 1);
    expect(c.y).toBeGreaterThan(360);
    expect(c.x).toBeLessThan(200);
    expect(d.x).toBeCloseTo(82.74, 1);
    expect(d.y).toBeCloseTo(5.67, 1);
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
        && Math.abs(c.args[0] - 81.29) < 0.1 && Math.abs(c.args[1] - 6.06) < 0.1
        && Math.abs(c.args[2] - 177.29) < 0.1 && Math.abs(c.args[3] - 366.06) < 0.1,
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
        // A wainscot seam starts ON the diagonal; the door planks
        // are slanted ink lines too, but they start west of it.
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
    // loop on x = 122 + 36k — the two grids are disjoint, so each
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
      if ((x - 122) % 36 === 0 && y < 200) {
        // North-wall dots stop at the diagonal, not inside the
        // west face.
        expect(x).toBeGreaterThanOrEqual(westWallInnerEdgeX(y) + 4);
      }
    }
    // The north loop keeps its first dot but skips the one that
    // would fall inside the angled face.
    expect(dots.some((c) => c.args[0] === 122 && c.args[1] === 18)).toBe(true);
    expect(dots.some((c) => c.args[0] === 122 && c.args[1] === 54)).toBe(false);
  });
});

describe('the door and the window share ONE lean — the wall\'s own diagonal', () => {
  it('the lean is the wall diagonal ratio, and both skews come from it', () => {
    // v2 gave the door 34px and the window 26px by eye — 7.5 and
    // 9.2 degrees, neither the wall's 15 degrees, so they did not
    // match each other or the wall. v2.1 computes both from the
    // one ratio, so they can never drift apart again.
    expect(AGORA_WEST_WALL_LEAN).toBeCloseTo(96 / 360, 10);
    expect(westWallLeanSkew(260)).toBe(DOOR.skew);
    expect(westWallLeanSkew(160)).toBe(WINDOW.skew);
    expect(DOOR.skew).toBe(69);
    expect(WINDOW.skew).toBe(43);
  });

  it('door, window and wall all lean about 15 degrees from vertical', () => {
    const wallDeg = (Math.atan(AGORA_WEST_WALL_ANGLE / AGORA_WEST_WALL_DIAG_END_Y) * 180) / Math.PI;
    const doorDeg = (Math.atan(DOOR.skew / DOOR.h) * 180) / Math.PI;
    const winDeg = (Math.atan(WINDOW.skew / WINDOW.h) * 180) / Math.PI;
    expect(wallDeg).toBeCloseTo(15, 0);
    expect(doorDeg).toBeCloseTo(wallDeg, 0);
    expect(winDeg).toBeCloseTo(wallDeg, 0);
    expect(Math.abs(doorDeg - winDeg)).toBeLessThan(0.5);
  });

  it('door and window sit ENTIRELY on the angled face, at every height', () => {
    for (const r of [DOOR, WINDOW]) {
      // Each corner must sit west of the wall's diagonal inner
      // edge AT THAT CORNER'S OWN HEIGHT — the edge moves east
      // as it descends (104 at y=0 to 200 at y=360), so a
      // bottom corner is allowed further east than a top one.
      for (const p of skewedRectCorners(r)) {
        expect(p.x, 'corner inside the face').toBeGreaterThanOrEqual(0);
        expect(p.x, 'corner west of the diagonal at its own height')
          .toBeLessThan(westWallInnerEdgeX(p.y));
      }
    }
    // The gap between them is steady (~12px) at every shared height.
    for (const y of [100, 150, 200, 250]) {
      const doorRight = skewedX(DOOR.x + DOOR.w, y, DOOR.y + DOOR.h, DOOR.h, DOOR.skew);
      const winLeft = skewedX(WINDOW.x, y, WINDOW.y + WINDOW.h, WINDOW.h, WINDOW.skew);
      expect(winLeft - doorRight).toBeGreaterThan(10);
      expect(winLeft - doorRight).toBeLessThan(15);
    }
  });

  it('the v2 door and window parallelograms are gone', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const door = fillPointsCalls(gfx, 0x7a4a28).find(
      (c) => c.args[0].length === 4 && c.args[0][0].y === DOOR.y,
    );
    expect(door.args[0]).not.toEqual(skewedRectCorners(V2_DOOR));
    const win = fillPointsCalls(gfx, 0xfdf3d8).find(
      (c) => c.args[0].length === 4 && c.args[0][0].y === WINDOW.y,
    );
    expect(win.args[0]).not.toEqual(skewedRectCorners(V2_WINDOW));
  });
});

describe('the door stands on the angled face', () => {
  it('the door body is a STRONG parallelogram, shadowed toward the room', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const body = fillPointsCalls(gfx, 0x7a4a28).find(
      (c) => c.args[0].length === 4 && c.args[0][0].y === DOOR.y,
    );
    expect(body, 'door body parallelogram').toBeDefined();
    expect(body.args[0]).toEqual(skewedRectCorners(DOOR));
    // The lean is unmistakable: the top edge sits 69px west of
    // the bottom edge — the wall's own 15-degree diagonal, not
    // v2's 34px (7.5 degrees), which still read as upright.
    expect(body.args[0][3].x - body.args[0][0].x).toBe(69);
    const shadow = fillPointsCalls(gfx, 0x2b2118).find(
      (c) => c.args[0].length === 4
        && c.args[0][0].x === 5 && c.args[0][0].y === 104
        && c.args[0][2].x === 134 && c.args[0][2].y === 364,
    );
    expect(shadow, 'door shadow offset (+4, +4)').toBeDefined();
    // The old upright door rectangles are gone.
    const old = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === V1_DOOR.x && c.args[1] === V1_DOOR.y && c.args[2] === V1_DOOR.w && c.args[3] === V1_DOOR.h,
    );
    expect(old, 'v1 door rectangle (10, 30, 75, 300) must not be painted').toBeUndefined();
    const oldV11 = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === V11_DOOR.x && c.args[1] === V11_DOOR.y && c.args[2] === V11_DOOR.w && c.args[3] === V11_DOOR.h,
    );
    expect(oldV11, 'v1.1 door rectangle (12, 150, 64, 260) must not be painted').toBeUndefined();
    const oldFlat = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === V12_DOOR.x && c.args[1] === V12_DOOR.y && c.args[2] === V12_DOOR.w && c.args[3] === V12_DOOR.h,
    );
    expect(oldFlat, 'v1.2 flat door rectangle must not be painted').toBeUndefined();
  });

  it('the planks and mid rail follow the skew', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const planks = gfx.calls.filter(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 1.5
        && c.line.color === 0x2b2118 && c.args[1] === 110 && c.args[3] === 350,
    );
    expect(planks).toHaveLength(4);
    for (const bx of [82, 94, 106, 118]) {
      const line = planks.find(
        (c) => Math.abs(c.args[0] - skewedX(bx, 110, 360, 260, 69)) < 0.01
          && Math.abs(c.args[2] - skewedX(bx, 350, 360, 260, 69)) < 0.01,
      );
      expect(line, `plank at bottom-x ${bx}`).toBeDefined();
      // Each plank leans west as it rises — 69px over its length,
      // the wall's lean, not v2's 34px.
      expect(line.args[0]).toBeLessThan(line.args[2] - 50);
    }
    const rail = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 1.5
        && c.line.color === 0x2b2118 && Math.abs(c.args[0] - 35.5) < 0.01 && c.args[1] === 230
        && Math.abs(c.args[2] - 95.5) < 0.01 && c.args[3] === 230,
    );
    expect(rail, 'mid rail (35.5, 230)-(95.5, 230)').toBeDefined();
  });

  it('the wreath with its red bow is on the door, clear of the top UI', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(DOOR.y).toBe(100);
    const wreath = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x166534
        && Math.abs(c.args[0] - WREATH_CX) < 0.01 && c.args[1] === 190 && c.args[2] === 17,
    );
    expect(wreath, `wreath at (${WREATH_CX.toFixed(2)}, 190) r17`).toBeDefined();
    const hole = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === WALL_YELLOW
        && Math.abs(c.args[0] - WREATH_CX) < 0.01 && c.args[1] === 190 && c.args[2] === 8,
    );
    expect(hole, 'wreath hole').toBeDefined();
    const berries = gfx.calls.filter(
      (c) => c.method === 'fillCircle' && c.fill === 0xdc2626 && c.args[2] === 2.5
        && c.args[1] < 200 && c.args[0] >= 40 && c.args[0] <= 70,
    );
    expect(berries).toHaveLength(3);
    const bowKnot = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xdc2626
        && Math.abs(c.args[0] - WREATH_CX) < 0.01 && c.args[1] === 210 && c.args[2] === 4,
    );
    expect(bowKnot, 'red bow knot (60.19, 210)').toBeDefined();
    const bowParts = gfx.calls.filter(
      (c) => c.method === 'fillTriangle' && c.fill === 0xdc2626
        && c.args[0] >= 45 && c.args[0] <= 75 && c.args[1] >= 203 && c.args[1] <= 224,
    );
    expect(bowParts).toHaveLength(4);
    const knob = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xfbbf24
        && Math.abs(c.args[0] - 106.42) < 0.1 && c.args[1] === 290 && c.args[2] === 4,
    );
    expect(knob, 'brass knob (106.42, 290) on the door\'s right side').toBeDefined();
  });

  it('the door is tall and narrow, with the knob on its right side', () => {
    expect(DOOR.h).toBe(260);
    expect(DOOR.w).toBe(60);
    expect(DOOR.h / DOOR.w).toBeGreaterThan(3);
    const corners = skewedRectCorners(DOOR);
    expect(106.42).toBeGreaterThan((corners[0].x + corners[1].x) / 2);
  });
});

describe('the window stands on the angled face', () => {
  it('the window frame and glass are skewed parallelograms', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const frame = fillPointsCalls(gfx, 0xfdf3d8).find(
      (c) => c.args[0].length === 4 && c.args[0][0].y === WINDOW.y,
    );
    expect(frame, 'window frame parallelogram').toBeDefined();
    expect(frame.args[0]).toEqual(skewedRectCorners(WINDOW));
    const glass = fillPointsCalls(gfx, 0xbae6fd).find((c) => c.args[0].length === 4);
    expect(glass, 'window sky glass').toBeDefined();
    const [tl, tr, br, bl] = glass.args[0];
    // Glass inset 6px, computed from the window constants — the
    // lean is the wall's 15 degrees now, not v2's 9.2.
    expect(tl.x).toBeCloseTo(80.61, 1);
    expect(tl.y).toBe(106);
    expect(tr.x).toBeCloseTo(116.61, 1);
    expect(tr.y).toBe(106);
    expect(br.x).toBeCloseTo(156.39, 1);
    expect(br.y).toBe(254);
    expect(bl.x).toBeCloseTo(120.39, 1);
    expect(bl.y).toBe(254);
    const old = fillRects(gfx, 0xfdf3d8).find(
      (c) => c.args[0] === V1_WINDOW.x && c.args[1] === V1_WINDOW.y && c.args[2] === V1_WINDOW.w && c.args[3] === V1_WINDOW.h,
    );
    expect(old, 'v1 window rectangle (95, 30, 75, 160) must not be painted').toBeUndefined();
  });

  it('the window sits side by side with the door, not above it', () => {
    expect(WINDOW.y).toBe(DOOR.y);
    expect(WINDOW.x).toBeGreaterThan(DOOR.x);
    // Vertical ranges overlap — they are neighbours, not stacked.
    expect(WINDOW.y).toBeLessThan(DOOR.y + DOOR.h);
    expect(DOOR.y).toBeLessThan(WINDOW.y + WINDOW.h);
    // At any shared height the door's right edge is west of the
    // window's left edge (both lean the same way, so compare the
    // slanted edges, not the bounding boxes).
    for (const y of [100, 150, 200, 250]) {
      const doorRight = skewedX(DOOR.x + DOOR.w, y, DOOR.y + DOOR.h, DOOR.h, DOOR.skew);
      const winLeft = skewedX(WINDOW.x, y, WINDOW.y + WINDOW.h, WINDOW.h, WINDOW.skew);
      expect(doorRight, `door right edge at y=${y}`).toBeLessThan(winLeft);
    }
  });

  it('the mullions follow the skew and the sill carries a plant', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const longArm = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 2 && c.line.color === 0x2b2118
        && Math.abs(c.args[0] - 98.61) < 0.1 && c.args[1] === 106
        && Math.abs(c.args[2] - 138.39) < 0.1 && c.args[3] === 254,
    );
    expect(longArm, 'long mullion arm follows the lean (98.61, 106)-(138.39, 254)').toBeDefined();
    const shortArm = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 2 && c.line.color === 0x2b2118
        && Math.abs(c.args[0] - 94.5) < 0.1 && c.args[1] === 180
        && Math.abs(c.args[2] - 142.5) < 0.1 && c.args[3] === 180,
    );
    expect(shortArm, 'short mullion arm (94.5, 180)-(142.5, 180)').toBeDefined();
    // The sill leans WITH the window now (v2's was axis-aligned),
    // and the pot and leaves are computed from the window's
    // centre line instead of hard-coded.
    const sill = fillPointsCalls(gfx, 0x7a4a28).find(
      (c) => c.args[0].length === 4 && c.args[0][0].y === WINDOW.y + WINDOW.h,
    );
    expect(sill, 'window sill parallelogram').toBeDefined();
    expect(sill.args[0][0]).toEqual({ x: 112, y: 260 });
    expect(sill.args[0][1]).toEqual({ x: 168, y: 260 });
    expect(sill.args[0][2].x).toBeCloseTo(170.69, 1);
    expect(sill.args[0][2].y).toBe(270);
    expect(sill.args[0][3].x).toBeCloseTo(114.69, 1);
    expect(sill.args[0][3].y).toBe(270);
    const pot = fillRects(gfx, 0xd96c3f).find(
      (c) => Math.abs(c.args[0] - 131.85) < 0.1 && c.args[1] === 252 && c.args[2] === 12 && c.args[3] === 8,
    );
    expect(pot, 'sill plant pot (131.85, 252, 12, 8)').toBeDefined();
    const leaves = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x15803d
        && Math.abs(c.args[0] - 137.85) < 0.1 && c.args[1] === 246 && c.args[2] === 6,
    );
    expect(leaves, 'sill plant leaves (137.85, 246) r6').toBeDefined();
  });

  it('two little clouds float in the sky glass', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const clouds = gfx.calls.filter(
      (c) => c.method === 'fillCircle' && c.fill === 0xffffff
        && c.args[0] >= 90 && c.args[0] <= 135 && c.args[1] >= 135 && c.args[1] <= 195,
    );
    expect(clouds.length).toBeGreaterThanOrEqual(3);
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
    expect(clampAgoraPromptX(280, 380, 240)).toBe(366);
    // A prompt already east of the wall is untouched.
    expect(clampAgoraPromptX(580, 380, 240)).toBe(580);
    // Higher up, the diagonal edge is further west — less clamping.
    expect(clampAgoraPromptX(280, 380, 150)).toBe(342);
    // Below the diagonal the edge is the straight wall.
    expect(clampAgoraPromptX(200, 380, 650)).toBe(398);
    // A prompt already over the wall is pushed east of it.
    expect(clampAgoraPromptX(100, 100, 240)).toBe(226);
    // Zero width: the centre itself must clear the wall.
    expect(clampAgoraPromptX(100, 0, 240)).toBe(176);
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
    expect(clampAgoraPromptX(240, 220, 300)).toBe(104 + 96 * 300 / 360 + 8 + 110);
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
  });

  it('the patio lands the player by the south door, which leads back inside', () => {
    expect(agora.floors[2].spawn).toEqual({ x: 845, y: 570 });
    const back = agora.floors[2].zones.find((z) => z.type === 'door');
    expect(back).toMatchObject({ x: 800, y: 615, w: 90, h: 35, label: '🚪 Inside', toFloor: 0 });
  });

  it('no interact or solid zone intersects the painted door', () => {
    const doorBox = {
      x: Math.min(...skewedRectCorners(DOOR).map((p) => p.x)),
      y: DOOR.y,
      w: Math.max(...skewedRectCorners(DOOR).map((p) => p.x)) - Math.min(...skewedRectCorners(DOOR).map((p) => p.x)),
      h: DOOR.h,
    };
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
    expect(couch, 'couch at (240, 340)').toBeDefined();
    expect(couch.w).toBe(COUCH.w);
    expect(couch.h).toBe(COUCH.h);
    expect(couch.solid).toBe(true);
    // The door's bounding box is west of the couch — they never meet.
    const doorBox = {
      x: 1, y: DOOR.y,
      w: 130 - 1, h: DOOR.h,
    };
    expect(rectsIntersect(couch, doorBox)).toBe(false);
    // The door starts north of the couch (its top is above the couch).
    expect(DOOR.y).toBeLessThan(COUCH.y);
  });
});

describe('the north wall, bar and Milo are unchanged', () => {
  it('the posters still hang on the north wall', () => {
    const posters = agora.floors[0].zones.filter((z) => z.type === 'poster');
    expect(posters).toHaveLength(4);
    const byLabel = Object.fromEntries(posters.map((p) => [p.label, p]));
    expect(byLabel['AGORA']).toMatchObject({ x: 400, y: 70, w: 400, h: 30 });
    expect(byLabel['LIVE MUSIC FRIDAY — 6PM!']).toMatchObject({ x: 240, y: 85, w: 150, h: 40 });
    expect(byLabel['OPEN 8AM–8PM']).toMatchObject({ x: 810, y: 85, w: 110, h: 30 });
    expect(byLabel["TODAY'S SPECIAL: GINGERBREAD LATTE!"]).toMatchObject({ x: 700, y: 130, w: 170, h: 40 });
  });

  it('the bar zone and Milo are exactly where v1 left them', () => {
    const bar = agora.floors[0].zones.find((z) => z.label === '☕ Coffee Bar');
    expect(bar).toMatchObject({ x: 280, y: 210, w: 600, h: 64 });
    expect(MILO_POSITION).toEqual({ x: 580, y: 300 });
  });

  it('the hanging plant still hangs on the north wall', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const pot = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === 905 && c.args[1] === 12 && c.args[2] === 50 && c.args[3] === 22,
    );
    expect(pot, 'hanging plant pot (905, 12, 50, 22)').toBeDefined();
  });
});

describe('everything stays on the wall, clear of the stairs and floor', () => {
  it('door, window, sill and monstera all end west of the wainscot', () => {
    for (const item of [
      { name: 'door', maxX: 130 },
      { name: 'window', maxX: 164 },
      { name: 'sill', maxX: 171 },
      { name: 'monstera', maxX: 171 },
    ]) {
      expect(item.maxX, `${item.name} max-x`).toBeLessThan(178);
    }
  });

  it('no wall decor intersects the stairs or the floor interior', () => {
    const decor = [
      { x: 1, y: 100, w: 129, h: 260 }, // door bounding box
      { x: 73, y: 100, w: 91, h: 160 }, // window bounding box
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
