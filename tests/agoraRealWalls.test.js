// agoraRealWalls.test.js — Agora Shrink + Walls v1 (`sq-agora-shrink-walls-v1`),
// as revised by 3/4 Perspective v1.1 (`sq-agora-perspective-34-v1.1`).
//
// This REPLACES the v1 walls kit (`sq-agora-real-walls-v1`, thin 80px
// strips on a 1600x900 room — never extract it). The ground floor
// shrank to 1200x700 to match the reference image, and the walls
// grew with it: the north wall (behind the coffee bar) and the west
// wall (with the door) are now TALL, readable surfaces — 200px of
// layout wall yellow (#fcc960) plus a wood wainscot along the base
// edge, an ink outline where the wall meets the floor, and halftone
// dots — with the picture's wall content painted ON them: the door
// with its Christmas wreath and the window with plants on the sill
// on the west wall, the hanging plant on the north wall. The south
// and east sides stay open (no wall fill at all) — the dollhouse
// view from the reference image. The patio and the upstairs never
// get walls, other rooms never change, and the walls are visual
// only: no zone, no solid, no interact.
//
// 3/4 Perspective v2: the west wall is ANGLED, not a straight
// vertical strip — in the reference image it recedes to the back
// (northwest), so its face points southeast, toward the viewer.
// Its top inner corner sits 24px west of the room's west edge
// (x=176 at y=0) and its inner edge runs diagonally down to
// (200, 360), where it meets the room's west edge and runs straight
// south. The north wall extends west to that top corner so the two
// walls meet cleanly, and the wainscot, rail and dots follow the
// diagonal. The door and window are STRONG parallelograms ON that
// angled face. The door and window are the reference image
// itself now (`sq-agora-west-wall-image-v1`): a panel cut from
// the illustration, not code-drawn parallelograms — four drawn
// versions failed live because the reference door is nearly
// front-on and half as tall as the code kept drawing it. The
// monstera is a moderate potted plant. The wall is still 200px
// of wall band; only its shape changed.
//
// The module reads globalThis.localStorage (guarded) — tests install
// the same Map-backed stub the bread-shop tests use.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  AGORA_SHRINK_WALLS_MARKER,
  AGORA_PERSPECTIVE_34_V11_MARKER,
  AGORA_WEST_WALL_IMAGE_MARKER,
  AGORA_WALL_WAINSCOT,
  AGORA_WALL_WAINSCOT_RAIL,
  RoomLayout,
} from '../src/village/RoomLayout.js';
import {
  westWallFacePoints,
  westWallInnerEdgeX,
  AGORA_WEST_WALL_IMAGE_KEY,
  AGORA_WEST_WALL_PANEL,
  AGORA_WEST_WALL_PAINTED_DOOR,
  AGORA_WEST_WALL_PAINTED_WINDOW,
} from '../src/village/agoraWestWall.js';
import { agora } from '../src/village/layouts/agora.js';
import { bar } from '../src/village/layouts/bar.js';

// The shrunk Agora ground-floor boundary (AGORA_BOUNDARY in
// layouts/agora.js): the room interior is x 200..1100, y 200..650
// (a 900x450 walkable area inside the 1200x700 floor). The north
// wall band is the strip above it (y 0..200, 200px tall) and the
// west wall band is the strip left of it (x 0..200, 200px wide,
// full height so the north-west corner meets). 3/4 Perspective
// v2 (`sq-agora-perspective-34-v2`): the west wall's top inner
// corner is angled back to x=176 at the top (WEST_TOP_X), and its
// inner edge runs diagonally down to (200, 360).
const BOUNDARY = { minX: 200, maxX: 1100, minY: 200, maxY: 650 };
const WALL_YELLOW = 0xfcc960;
const WALL_BAND = 22; // wainscot height/depth in px along the base edge
const NORTH_WALL_HEIGHT = 200;
const WEST_WALL_WIDTH = 200;
const WEST_TOP_X = 176; // minX - 24: the angled wall's top inner corner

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

function lineBetweens(gfx, width, color) {
  return gfx.calls.filter(
    (c) => c.method === 'lineBetween' && c.line && c.line.width === width && c.line.color === color,
  );
}

describe('marker + wall color source', () => {
  it('carries the kit marker', () => {
    expect(AGORA_SHRINK_WALLS_MARKER).toBe('sq-agora-shrink-walls-v1');
    expect(AGORA_PERSPECTIVE_34_V11_MARKER).toBe('sq-agora-perspective-34-v1.1');
    expect(AGORA_WEST_WALL_IMAGE_MARKER).toBe('sq-agora-west-wall-image-v1');
  });

  it('the ground floor wall color comes from the layout data', () => {
    expect(agora.floors[0].wallColor).toBe(WALL_YELLOW);
    const { layout } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(layout._getWallFillColor(agora.floors[0])).toBe(WALL_YELLOW);
  });

  it('_getWallFillColor falls back to the wall zone color, then null', () => {
    const { layout } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(layout._getWallFillColor({ zones: [{ type: 'wall', color: 0x123456 }] })).toBe(0x123456);
    expect(layout._getWallFillColor({ zones: [] })).toBeNull();
    expect(layout._getWallFillColor({})).toBeNull();
    expect(layout._getWallFillColor(null)).toBeNull();
  });
});

describe('north and west walls are TALL', () => {
  it('the walls are substantial — 200px, not a thin strip', () => {
    expect(NORTH_WALL_HEIGHT).toBeGreaterThanOrEqual(200);
    expect(WEST_WALL_WIDTH).toBeGreaterThanOrEqual(200);
    // And they match the shrunk room: the north wall is as tall as
    // the west wall is wide, and both are a real share of the floor.
    expect(NORTH_WALL_HEIGHT).toBe(WEST_WALL_WIDTH);
    expect(NORTH_WALL_HEIGHT / 700).toBeGreaterThanOrEqual(0.25);
  });

  it('paints the north wall with the layout wall yellow above the room', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // 3/4 Perspective v2 (`sq-agora-perspective-34-v2`): the
    // north wall extends west to the angled corner (x=176).
    const north = fillRects(gfx, WALL_YELLOW).find(
      (c) => c.args[0] === WEST_TOP_X && c.args[1] === 0
        && c.args[2] === BOUNDARY.maxX - WEST_TOP_X && c.args[3] === NORTH_WALL_HEIGHT,
    );
    expect(north, 'north wall fill (x 176, y 0, w 924, h 200) in #fcc960').toBeDefined();
  });

  it('paints the west wall as an angled pentagon, not a straight strip', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // 3/4 Perspective v2 (`sq-agora-perspective-34-v2`): the
    // west wall face is a pentagon — its top inner corner at
    // (176, 0), receding to the back, so the face points southeast.
    const face = fillPointsCalls(gfx, WALL_YELLOW).find(
      (c) => c.args[0].length === 5 && c.args[0][0].x === 0 && c.args[0][0].y === 0,
    );
    expect(face, 'west wall face pentagon in #fcc960').toBeDefined();
    expect(face.args[0]).toEqual(westWallFacePoints());
    const old = fillRects(gfx, WALL_YELLOW).find(
      (c) => c.args[0] === 0 && c.args[1] === 0
        && c.args[2] === WEST_WALL_WIDTH && c.args[3] === BOUNDARY.maxY,
    );
    expect(old, 'old straight west wall (x 0, y 0, w 200, h 650) must not be painted').toBeUndefined();
  });

  it('the walls meet at the north-west corner — no dimmed notch', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // The union of the north yellow rect and the west wall
    // pentagon covers the top strip (x 0..1100, y 0..200) and the
    // left strip (x 0..200, y 200..650): every point of the corner
    // square (0..200, 0..200) is inside one.
    const yellow = fillRects(gfx, WALL_YELLOW);
    const face = westWallFacePoints();
    for (const [x, y] of [[0, 0], [100, 100], [199, 199], [500, 100], [100, 400]]) {
      const covered = yellow.some(
        (c) => x >= c.args[0] && x < c.args[0] + c.args[2]
          && y >= c.args[1] && y < c.args[1] + c.args[3],
      ) || pointInPolygon({ x, y }, face);
      expect(covered, `point (${x}, ${y}) is covered by a wall fill`).toBe(true);
    }
  });
});

describe('south and east stay open — no wall fill there', () => {
  it('no wall-yellow fill ever touches the south or east sides', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    for (const c of fillRects(gfx, WALL_YELLOW)) {
      const [x, y, w, h] = c.args;
      expect(x + w, `wall fill reaches east of x=1100: ${JSON.stringify(c.args)}`).toBeLessThanOrEqual(BOUNDARY.maxX);
      expect(y + h, `wall fill reaches south of y=650: ${JSON.stringify(c.args)}`).toBeLessThanOrEqual(BOUNDARY.maxY);
    }
    for (const c of fillPointsCalls(gfx, WALL_YELLOW)) {
      for (const p of c.args[0]) {
        expect(p.x).toBeLessThanOrEqual(BOUNDARY.maxX);
        expect(p.y).toBeLessThanOrEqual(BOUNDARY.maxY);
      }
    }
  });

  it('no wainscot fill ever touches the south or east sides', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    for (const c of fillRects(gfx, AGORA_WALL_WAINSCOT)) {
      const [x, y, w, h] = c.args;
      expect(x + w).toBeLessThanOrEqual(BOUNDARY.maxX);
      expect(y + h).toBeLessThanOrEqual(BOUNDARY.maxY);
    }
    for (const c of fillPointsCalls(gfx, AGORA_WALL_WAINSCOT)) {
      for (const p of c.args[0]) {
        expect(p.x).toBeLessThanOrEqual(BOUNDARY.maxX);
        expect(p.y).toBeLessThanOrEqual(BOUNDARY.maxY);
      }
    }
  });
});

describe('wainscot, rail and ink outline', () => {
  it('a wood wainscot runs along the base edge of each wall', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(AGORA_WALL_WAINSCOT).toBe(0x9c6b30);
    // 3/4 Perspective v2 (`sq-agora-perspective-34-v2`): the
    // north wainscot extends west to the angled corner (x=176).
    const north = fillRects(gfx, AGORA_WALL_WAINSCOT).find(
      (c) => c.args[0] === WEST_TOP_X && c.args[1] === BOUNDARY.minY - WALL_BAND
        && c.args[2] === BOUNDARY.maxX - WEST_TOP_X && c.args[3] === WALL_BAND,
    );
    expect(north, 'north wainscot (x 176, y 178, w 924, h 22)').toBeDefined();
    // The west wainscot follows the diagonal down, then runs
    // straight: a parallelogram band plus a vertical strip.
    const band = fillPointsCalls(gfx, AGORA_WALL_WAINSCOT).find(
      (c) => c.args[0].length === 4 && c.args[0][0].x === WEST_TOP_X && c.args[0][0].y === 0,
    );
    expect(band, 'diagonal west wainscot band').toBeDefined();
    expect(band.args[0][1]).toEqual({ x: 200, y: 360 });
    const dist = Math.abs((200 - WEST_TOP_X) * (0 - band.args[0][2].y) - (WEST_TOP_X - band.args[0][2].x) * (360 - 0))
      / Math.hypot(200 - WEST_TOP_X, 360 - 0);
    expect(dist).toBeCloseTo(22, 1);
    const strip = fillRects(gfx, AGORA_WALL_WAINSCOT).find(
      (c) => c.args[0] === BOUNDARY.minX - WALL_BAND && c.args[1] === 360
        && c.args[2] === WALL_BAND && c.args[3] === BOUNDARY.maxY - 360,
    );
    expect(strip, 'west wainscot strip (x 178, y 360, w 22, h 290)').toBeDefined();
    const old = fillRects(gfx, AGORA_WALL_WAINSCOT).find(
      (c) => c.args[0] === BOUNDARY.minX - WALL_BAND && c.args[1] === 0
        && c.args[2] === WALL_BAND && c.args[3] === BOUNDARY.maxY,
    );
    expect(old, 'old west wainscot (x 178, y 0, w 22, h 650) must not be painted').toBeUndefined();
  });

  it('a dark rail sits above the wainscot on each wall', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(AGORA_WALL_WAINSCOT_RAIL).toBe(0x6b4423);
    const north = fillRects(gfx, AGORA_WALL_WAINSCOT_RAIL).find(
      (c) => c.args[0] === WEST_TOP_X && c.args[1] === BOUNDARY.minY - WALL_BAND - 3
        && c.args[2] === BOUNDARY.maxX - WEST_TOP_X && c.args[3] === 3,
    );
    expect(north, 'north rail (x 176, y 175, w 924, h 3)').toBeDefined();
    // The west rail runs diagonally above the band, then straight
    // down as a 3px strip.
    const diagonal = lineBetweens(gfx, 3, AGORA_WALL_WAINSCOT_RAIL).find(
      (c) => Math.abs(c.args[0] - 152.55) < 0.1 && Math.abs(c.args[1] - 1.56) < 0.1
        && Math.abs(c.args[2] - 176.55) < 0.1 && Math.abs(c.args[3] - 361.56) < 0.1,
    );
    expect(diagonal, 'diagonal west rail line').toBeDefined();
    const strip = fillRects(gfx, AGORA_WALL_WAINSCOT_RAIL).find(
      (c) => c.args[0] === BOUNDARY.minX - WALL_BAND - 3 && c.args[1] === 360
        && c.args[2] === 3 && c.args[3] === BOUNDARY.maxY - 360,
    );
    expect(strip, 'west rail strip (x 175, y 360, w 3, h 290)').toBeDefined();
    const old = fillRects(gfx, AGORA_WALL_WAINSCOT_RAIL).find(
      (c) => c.args[0] === BOUNDARY.minX - WALL_BAND - 3 && c.args[1] === 0
        && c.args[2] === 3 && c.args[3] === BOUNDARY.maxY,
    );
    expect(old, 'old west rail (x 175, y 0, w 3, h 650) must not be painted').toBeUndefined();
  });

  it('an ink outline runs where each wall meets the floor', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const ink = 0x2b2118;
    const north = lineBetweens(gfx, 3, ink).find(
      (c) => c.args[0] === WEST_TOP_X && c.args[1] === BOUNDARY.minY
        && c.args[2] === BOUNDARY.maxX && c.args[3] === BOUNDARY.minY,
    );
    expect(north, 'ink line along the north wall base (y=200)').toBeDefined();
    // 3/4 Perspective v2 (`sq-agora-perspective-34-v2`): the
    // west ink outline is a diagonal from the angled corner down
    // to (200, 360), then straight south along the room edge.
    const diagonal = lineBetweens(gfx, 3, ink).find(
      (c) => c.args[0] === WEST_TOP_X && c.args[1] === 0
        && c.args[2] === BOUNDARY.minX && c.args[3] === 360,
    );
    expect(diagonal, 'ink line along the diagonal (176, 0)-(200, 360)').toBeDefined();
    const west = lineBetweens(gfx, 3, ink).find(
      (c) => c.args[0] === BOUNDARY.minX && c.args[1] === 360
        && c.args[2] === BOUNDARY.minX && c.args[3] === BOUNDARY.maxY,
    );
    expect(west, 'ink line along the west wall base (x=200, y 360..650)').toBeDefined();
  });
});

describe('wall content sits ON the walls', () => {
  it('the reference-image panel is placed once, at its panel rect', () => {
    const { images } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const panel = images.filter((i) => i.key === AGORA_WEST_WALL_IMAGE_KEY);
    expect(panel, 'exactly one west-wall panel image').toHaveLength(1);
    expect(panel[0].x).toBe(AGORA_WEST_WALL_PANEL.x + AGORA_WEST_WALL_PANEL.w / 2);
    expect(panel[0].y).toBe(AGORA_WEST_WALL_PANEL.y + AGORA_WEST_WALL_PANEL.h / 2);
    expect(panel[0].displayW).toBe(AGORA_WEST_WALL_PANEL.w);
    expect(panel[0].displayH).toBe(AGORA_WEST_WALL_PANEL.h);
  });

  it('no code-drawn door, window, wreath or sill plant is painted any more', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // The drawn door body (warm brown parallelograms) and the
    // drawn window frame (cream parallelograms) are gone — the
    // panel carries the door and window now, wreath, bow, knob,
    // clouds and sill plants included.
    expect(fillPointsCalls(gfx, 0x7a4a28)).toHaveLength(0);
    expect(fillPointsCalls(gfx, 0xfdf3d8)).toHaveLength(0);
    expect(gfx.calls.filter((c) => c.method === 'fillCircle' && c.fill === 0x166534)).toHaveLength(0);
    expect(gfx.calls.filter((c) => c.method === 'fillCircle' && c.fill === 0x15803d && c.args[1] === 246)).toHaveLength(0);
  });

  it('the code hanging plant is gone — it is painted in the north wall panel now', () => {
    // Walls image v2 (`sq-agora-walls-image-v2`): the hanging
    // plant is in the north panel (AGORA_NORTH_WALL_PAINTED.
    // hangingPlant), so the code pot (905, 12, 50, 22) is NOT
    // drawn on the ground floor any more — it would double it.
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const pot = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === 905 && c.args[1] === 12 && c.args[2] === 50 && c.args[3] === 22,
    );
    expect(pot, 'code hanging-plant pot (905, 12, 50, 22) must not be painted').toBeUndefined();
  });

  it('the four posters sit on the north wall surface', () => {
    const posters = (agora.floors[0]?.zones || []).filter((z) => z.type === 'poster');
    expect(posters).toHaveLength(4);
    for (const p of posters) {
      // Fully on the north wall band (y + h <= 200) and inside the floor.
      expect(p.y + p.h).toBeLessThanOrEqual(BOUNDARY.minY);
      expect(p.x).toBeGreaterThanOrEqual(BOUNDARY.minX);
      expect(p.x + p.w).toBeLessThanOrEqual(BOUNDARY.maxX);
    }
  });
});

describe('the floor interior is untouched', () => {
  it('the wood floor still paints inside the room polygon', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const wood = gfx.calls.find((c) => c.method === 'fillPath' && c.fill === 0xd9a05b);
    expect(wood, 'wood floor fillPath in #d9a05b').toBeDefined();
  });

  it('the carpet base still fills the whole canvas underneath', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const base = fillRects(gfx, 0xc98f4e).find(
      (c) => c.args[0] === 0 && c.args[1] === 0 && c.args[2] === 1200 && c.args[3] === 700,
    );
    expect(base, 'carpet base fillRect (0, 0, 1200, 700) in #c98f4e').toBeDefined();
  });

  it('the four graphic-novel posters and the palette are intact', () => {
    const posters = (agora.floors[0]?.zones || []).filter((z) => z.type === 'poster');
    expect(posters.map((p) => p.label)).toEqual([
      'AGORA',
      'LIVE MUSIC FRIDAY — 6PM!',
      'OPEN 8AM–8PM',
      "TODAY'S SPECIAL: GINGERBREAD LATTE!",
    ]);
    expect(agora.floors[0].carpet).toBe(0xc98f4e);
    expect(agora.floors[0].wallColor).toBe(WALL_YELLOW);
  });
});

describe('walls are visual only — no blocking', () => {
  it('no wall-fill zone, no wall solid, no wall interact zone', () => {
    const { layout } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(layout.currentZones.some((z) => z.type === 'wall_fill')).toBe(false);
    expect(layout.interactZones.some((z) => z.type === 'wall' || z.type === 'wall_fill')).toBe(false);
    // Every registered solid sits inside the room boundary — the
    // walls live outside it (x < 200 or y < 200), so none of them
    // can be a wall.
    for (const s of layout.staticSolidZones) {
      expect(s.left).toBeGreaterThanOrEqual(BOUNDARY.minX);
      expect(s.top).toBeGreaterThanOrEqual(BOUNDARY.minY);
      expect(s.right).toBeLessThanOrEqual(BOUNDARY.maxX);
      expect(s.bottom).toBeLessThanOrEqual(BOUNDARY.maxY);
    }
  });

  it('the ground floor still draws without throwing', () => {
    expect(() => drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0)).not.toThrow();
  });
});

describe('patio and upstairs get no walls', () => {
  it('the patio keeps its grass and gets no wall fill', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 2);
    expect(fillRects(gfx, WALL_YELLOW)).toHaveLength(0);
    expect(fillPointsCalls(gfx, WALL_YELLOW)).toHaveLength(0);
    expect(fillRects(gfx, AGORA_WALL_WAINSCOT)).toHaveLength(0);
    expect(fillPointsCalls(gfx, AGORA_WALL_WAINSCOT)).toHaveLength(0);
    const grass = fillRects(gfx, 0x8bd77a).find(
      (c) => c.args[0] === 0 && c.args[1] === 0 && c.args[2] === 1600 && c.args[3] === 900,
    );
    expect(grass, 'grass base fillRect (0, 0, 1600, 900) in #8bd77a').toBeDefined();
  });

  it('the upstairs gets no wall fill', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 1);
    expect(fillRects(gfx, WALL_YELLOW)).toHaveLength(0);
    expect(fillPointsCalls(gfx, WALL_YELLOW)).toHaveLength(0);
    expect(fillRects(gfx, AGORA_WALL_WAINSCOT)).toHaveLength(0);
    expect(fillPointsCalls(gfx, AGORA_WALL_WAINSCOT)).toHaveLength(0);
  });

  it('_drawAgoraWalls is not called for the patio or the upstairs', () => {
    for (const floorIndex of [1, 2]) {
      const gfx = recordingGraphics();
      const scene = {
        roomId: 'agora-houston', roomName: 'Agora', sys: {},
        add: { graphics: () => gfx, text: () => chainableText() },
      };
      const layout = new RoomLayout(scene, agora);
      let painted = false;
      layout._drawAgoraWalls = () => { painted = true; };
      layout.drawFloor(floorIndex);
      expect(painted, `floor ${floorIndex} must not paint walls`).toBe(false);
    }
  });
});

describe('other rooms are unchanged', () => {
  it('a non-Agora room gets no wall fill at all', () => {
    const { gfx } = drawLayoutWithRecorder('lolas-depot', "Lola's Depot", bar, 0);
    expect(fillRects(gfx, WALL_YELLOW)).toHaveLength(0);
    expect(fillPointsCalls(gfx, WALL_YELLOW)).toHaveLength(0);
    expect(fillRects(gfx, AGORA_WALL_WAINSCOT)).toHaveLength(0);
    expect(fillPointsCalls(gfx, AGORA_WALL_WAINSCOT)).toHaveLength(0);
  });

  it('_drawAgoraWalls is not called for a non-Agora room', () => {
    const gfx = recordingGraphics();
    const scene = {
      roomId: 'lolas-depot', roomName: "Lola's Depot", sys: {},
      add: { graphics: () => gfx, text: () => chainableText() },
    };
    const layout = new RoomLayout(scene, bar);
    let painted = false;
    layout._drawAgoraWalls = () => { painted = true; };
    layout.drawFloor(0);
    expect(painted).toBe(false);
  });

  it('the bar layout still draws without throwing', () => {
    expect(() => drawLayoutWithRecorder('lolas-depot', "Lola's Depot", bar, 0)).not.toThrow();
  });
});
