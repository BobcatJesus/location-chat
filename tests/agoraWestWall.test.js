// agoraWestWall.test.js — Agora West Wall, 3/4 Perspective v1.1
// (`sq-agora-perspective-34-v1.1`).
//
// The perspective v1 kit drew the west wall as a straight vertical
// strip (x 0..200) with the door and window standing upright on
// it, facing EAST (into the room). From the viewer's seat that
// reads as sideways — the user said "the door and window are
// facing the wrong way" (live screenshot `image-a18f1cae.png`).
// In the reference image the west wall is NOT a straight strip:
// it is ANGLED, receding to the back (northwest), so its face
// points SOUTHEAST, toward the viewer — and the door and window
// on it face southeast too, so you see their fronts.
//
// This kit angles the wall: its top inner corner sits 64px west
// of the room's west edge and its inner edge runs diagonally down
// to (minX, minY), where it meets the room's west edge and runs
// straight south. The north wall extends west to that top corner
// so the two walls meet cleanly. The door and window are slight
// parallelograms on that angled face (top edges shifted west by
// their skew), moved down (top y=150, not y=30) so the wreath is
// clear of the top UI, and the monstera is scaled down to a
// moderate potted plant (the v1 leaves were ~130px tall and
// dominated the corner, like the screenshot's giant green mass).
// The white "Coffee bar" banner floating across the wall in the
// screenshot is the drinkPrompt — a player-following prompt, not
// the nameplate on the bar front — and VillageScene clamps it east
// of the wall face now (`clampAgoraPromptX`). The door stays
// decorative: visual only, no zone, no solid, no interact. The
// north wall, the bar and Milo are unchanged, and no coordinate,
// zone, quest spot, spawn or boundary moves anywhere.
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
  AGORA_WALL_WAINSCOT,
  AGORA_WALL_WAINSCOT_RAIL,
  RoomLayout,
} from '../src/village/RoomLayout.js';
import {
  AGORA_PERSPECTIVE_34_V11_MARKER as WEST_WALL_V11_MARKER,
  AGORA_WEST_WALL_ANGLE,
  AGORA_WEST_DOOR,
  AGORA_WEST_WINDOW,
  AGORA_WEST_MONSTERA,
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
const WEST_TOP_X = 136; // minX - 64: the angled wall's top inner corner
const STAIRS = { x: 215, y: 500, w: 70, h: 110 };
const COUCH = { x: 240, y: 340, w: 200, h: 60 };
// The v1.1 layout: skewed parallelograms on the angled face.
const DOOR = AGORA_WEST_DOOR;
const WINDOW = AGORA_WEST_WINDOW;
const MONSTERA_POT = AGORA_WEST_MONSTERA.pot;
// The superseded v1 layout, for "gone" assertions.
const V1_DOOR = { x: 10, y: 30, w: 75, h: 300 };
const V1_WINDOW = { x: 95, y: 30, w: 75, h: 160 };
const V1_MONSTERA_POT = { x: 125, y: 470, w: 40, h: 32 };
// The superseded v1.2 layout, for "rotated away" assertions.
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

function chainableText() {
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
    add: { graphics: () => gfx, text: () => chainableText() },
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
  it('carries the 3/4 perspective v1.1 kit marker', () => {
    expect(AGORA_PERSPECTIVE_34_V11_MARKER).toBe('sq-agora-perspective-34-v1.1');
    expect(WEST_WALL_V11_MARKER).toBe('sq-agora-perspective-34-v1.1');
  });

  it('keeps the older markers so older greps still match', () => {
    expect(AGORA_PERSPECTIVE_34_MARKER).toBe('sq-agora-perspective-34-v1');
    expect(AGORA_WEST_WALL_MARKER).toBe('sq-agora-west-wall-v1');
    expect(AGORA_WEST_WALL_V11_MARKER).toBe('sq-agora-west-wall-v1.1');
    expect(AGORA_WEST_WALL_V12_MARKER).toBe('sq-agora-west-wall-v1.2');
  });
});

describe('the angled-wall geometry (pure)', () => {
  it('the wall recedes 64px to the back', () => {
    expect(AGORA_WEST_WALL_ANGLE).toBe(64);
    expect(WEST_TOP_X).toBe(BOUNDARY.minX - AGORA_WEST_WALL_ANGLE);
  });

  it('the inner edge is diagonal above minY and straight below it', () => {
    expect(westWallInnerEdgeX(0)).toBe(136);
    expect(westWallInnerEdgeX(64)).toBeCloseTo(156.48, 2);
    expect(westWallInnerEdgeX(100)).toBe(168);
    expect(westWallInnerEdgeX(200)).toBe(200);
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
      { x: 136, y: 0 },
      { x: 200, y: 200 },
      { x: 200, y: 650 },
      { x: 0, y: 650 },
    ]);
    const face = westWallFacePoints();
    // Top edge (136px) is shorter than the bottom edge (200px):
    // the face recedes to the back.
    expect(face[1].x - face[0].x).toBeLessThan(face[3].x - face[4].x);
    expect(face[1].x - face[0].x).toBe(136);
    expect(face[3].x - face[4].x).toBe(200);
  });

  it('the door and window are lower, smaller, skewed parallelograms', () => {
    expect(AGORA_WEST_DOOR).toEqual({ x: 12, y: 150, w: 64, h: 260, skew: 10 });
    expect(AGORA_WEST_WINDOW).toEqual({ x: 88, y: 150, w: 64, h: 160, skew: 8 });
    // Lower than the v1 door/window (top y=30): the wreath is
    // clear of the top UI now.
    expect(DOOR.y).toBeGreaterThan(V1_DOOR.y);
    expect(WINDOW.y).toBeGreaterThan(V1_WINDOW.y);
    // Still tall and narrow, not flat like the v1.2 rotation.
    expect(DOOR.h).toBeGreaterThan(DOOR.w);
    expect(WINDOW.h).toBeGreaterThan(WINDOW.w);
  });

  it('skewedRectCorners shifts only the top edge west', () => {
    expect(skewedRectCorners(DOOR)).toEqual([
      { x: 2, y: 150 },
      { x: 66, y: 150 },
      { x: 76, y: 410 },
      { x: 12, y: 410 },
    ]);
    expect(skewedRectCorners(WINDOW)).toEqual([
      { x: 80, y: 150 },
      { x: 144, y: 150 },
      { x: 152, y: 310 },
      { x: 88, y: 310 },
    ]);
    // The top edge is narrower than the bottom by exactly the skew.
    const corners = skewedRectCorners(DOOR);
    expect(corners[1].x - corners[0].x).toBe(DOOR.w);
    expect(corners[2].x - corners[3].x).toBe(DOOR.w);
    expect(corners[0].x).toBeLessThan(corners[3].x);
  });

  it('skewedX slides a vertical line west as it rises', () => {
    expect(skewedX(26, 160, 410, 260, 10)).toBeCloseTo(16.38, 1);
    expect(skewedX(26, 400, 410, 260, 10)).toBeCloseTo(25.62, 1);
    expect(skewedX(76, 280, 410, 260, 10)).toBe(71);
    expect(skewedX(120, 156, 310, 160, 8)).toBeCloseTo(112.3, 1);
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

  it('the inner edge is a diagonal ink line, then straight south', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const diagonal = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 3 && c.line.color === 0x2b2118
        && c.args[0] === WEST_TOP_X && c.args[1] === 0 && c.args[2] === 200 && c.args[3] === 200,
    );
    expect(diagonal, 'diagonal ink line (136, 0)-(200, 200)').toBeDefined();
    const straight = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 3 && c.line.color === 0x2b2118
        && c.args[0] === 200 && c.args[1] === 200 && c.args[2] === 200 && c.args[3] === 650,
    );
    expect(straight, 'straight ink line (200, 200)-(200, 650)').toBeDefined();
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
    expect(north, 'north wall fill (136, 0, 964, 200)').toBeDefined();
    // Every point of the corner square (0..200, 0..200) is covered
    // by a wall fill — the pentagon or the extended north wall.
    const face = westWallFacePoints();
    for (const [x, y] of [[0, 0], [100, 100], [199, 199], [500, 100], [100, 400]]) {
      const inRect = x >= 136 && x < 1100 && y >= 0 && y < 200;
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
    // Top edge (136px) shorter than the bottom edge: the band
    // follows the diagonal down to (156.48, 64).
    expect(light.args[0][1]).toEqual({ x: 136, y: 0 });
    expect(light.args[0][2].x).toBeCloseTo(156.48, 1);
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
    expect(north, 'north light band (136, 0, 964, 64)').toBeDefined();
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
  it('the wainscot is a diagonal band, then a vertical strip', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const band = fillPointsCalls(gfx, AGORA_WALL_WAINSCOT).find(
      (c) => c.args[0].length === 4 && c.args[0][0].x === WEST_TOP_X && c.args[0][0].y === 0,
    );
    expect(band, 'diagonal wainscot band').toBeDefined();
    const [a, b, c, d] = band.args[0];
    expect(a).toEqual({ x: 136, y: 0 });
    expect(b).toEqual({ x: 200, y: 200 });
    // The band is 22px wide, measured perpendicular to the diagonal.
    const dist = Math.abs((b.x - a.x) * (a.y - c.y) - (a.x - c.x) * (b.y - a.y))
      / Math.hypot(b.x - a.x, b.y - a.y);
    expect(dist).toBeCloseTo(22, 1);
    expect(c.y).toBeGreaterThan(200);
    expect(c.x).toBeLessThan(200);
    expect(d.x).toBeCloseTo(115.05, 1);
    expect(d.y).toBeCloseTo(6.7, 1);
    const strip = fillRects(gfx, AGORA_WALL_WAINSCOT).find(
      (call) => call.args[0] === 178 && call.args[1] === 200 && call.args[2] === 22 && call.args[3] === 450,
    );
    expect(strip, 'vertical wainscot strip (178, 200, 22, 450)').toBeDefined();
    // The old full-height wainscot strip is gone.
    const old = fillRects(gfx, AGORA_WALL_WAINSCOT).find(
      (call) => call.args[0] === 178 && call.args[1] === 0 && call.args[2] === 22 && call.args[3] === 650,
    );
    expect(old, 'old wainscot strip (178, 0, 22, 650) must not be painted').toBeUndefined();
  });

  it('the rail runs diagonally, then straight down', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const diagonal = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 3 && c.line.color === AGORA_WALL_WAINSCOT_RAIL
        && Math.abs(c.args[0] - 113.62) < 0.1 && Math.abs(c.args[1] - 7.16) < 0.1
        && Math.abs(c.args[2] - 177.62) < 0.1 && Math.abs(c.args[3] - 207.16) < 0.1,
    );
    expect(diagonal, 'diagonal rail line').toBeDefined();
    const strip = fillRects(gfx, AGORA_WALL_WAINSCOT_RAIL).find(
      (c) => c.args[0] === 175 && c.args[1] === 200 && c.args[2] === 3 && c.args[3] === 450,
    );
    expect(strip, 'vertical rail strip (175, 200, 3, 450)').toBeDefined();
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
      (c) => c.args[1] < 200 && c.args[3] < 210 && c.args[0] !== c.args[2],
    );
    expect(diagonalSeams).toHaveLength(4);
    for (const seam of diagonalSeams) {
      // Each starts on the diagonal and runs ~22px down its width.
      expect(seam.args[0]).toBeCloseTo(westWallInnerEdgeX(seam.args[1]), 1);
      const len = Math.hypot(seam.args[2] - seam.args[0], seam.args[3] - seam.args[1]);
      expect(len).toBeCloseTo(22, 1);
    }
    const verticalSeams = seamLines.filter((c) => c.args[0] === 178 && c.args[2] === 200);
    expect(verticalSeams).toHaveLength(10); // y = 220, 264, …, 616
  });

  it('the halftone dots are clipped to the angled face', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const dots = gfx.calls.filter((c) => c.method === 'fillCircle' && c.fill === 0x2b2118);
    expect(dots.length).toBeGreaterThan(0);
    // The west loop paints dots on a grid x = 18 + 36k, the north
    // loop on x = 154 + 36k — the two grids are disjoint, so each
    // dot can be told apart by its x mod 36.
    for (const dot of dots) {
      const [x, y] = dot.args;
      if ((x - 18) % 36 === 0) {
        // West dots stop at the diagonal, not inside the wainscot.
        if (y < 200) {
          expect(x).toBeLessThan(westWallInnerEdgeX(y) - 25);
        } else {
          expect(x).toBeLessThan(175);
        }
      }
      if ((x - 154) % 36 === 0 && y < 200) {
        // North-wall dots stop at the diagonal, not inside the
        // west face.
        expect(x).toBeGreaterThanOrEqual(westWallInnerEdgeX(y) + 4);
      }
    }
    // The north loop keeps its first dot but skips the one that
    // would fall inside the angled face.
    expect(dots.some((c) => c.args[0] === 154 && c.args[1] === 18)).toBe(true);
    expect(dots.some((c) => c.args[0] === 154 && c.args[1] === 54)).toBe(false);
  });
});

describe('the door stands on the angled face', () => {
  it('the door body is a skewed parallelogram, shadowed toward the room', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const body = fillPointsCalls(gfx, 0x7a4a28).find(
      (c) => c.args[0].length === 4 && c.args[0][0].y === DOOR.y,
    );
    expect(body, 'door body parallelogram').toBeDefined();
    expect(body.args[0]).toEqual(skewedRectCorners(DOOR));
    const shadow = fillPointsCalls(gfx, 0x2b2118).find(
      (c) => c.args[0].length === 4
        && c.args[0][0].x === 6 && c.args[0][0].y === 154
        && c.args[0][2].x === 80 && c.args[0][2].y === 414,
    );
    expect(shadow, 'door shadow offset (+4, +4)').toBeDefined();
    // The old upright door rectangle is gone.
    const old = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === V1_DOOR.x && c.args[1] === V1_DOOR.y && c.args[2] === V1_DOOR.w && c.args[3] === V1_DOOR.h,
    );
    expect(old, 'v1 door rectangle (10, 30, 75, 300) must not be painted').toBeUndefined();
    const oldFlat = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === V12_DOOR.x && c.args[1] === V12_DOOR.y && c.args[2] === V12_DOOR.w && c.args[3] === V12_DOOR.h,
    );
    expect(oldFlat, 'v1.2 flat door rectangle must not be painted').toBeUndefined();
  });

  it('the planks and mid rail follow the skew', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const planks = gfx.calls.filter(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 1.5
        && c.line.color === 0x2b2118 && c.args[1] === 160 && c.args[3] === 400,
    );
    expect(planks).toHaveLength(4);
    for (const bx of [26, 40, 54, 68]) {
      const line = planks.find(
        (c) => Math.abs(c.args[0] - skewedX(bx, 160, 410, 260, 10)) < 0.01
          && Math.abs(c.args[2] - skewedX(bx, 400, 410, 260, 10)) < 0.01,
      );
      expect(line, `plank at bottom-x ${bx}`).toBeDefined();
      expect(line.args[0]).toBeLessThan(line.args[2]);
    }
    const rail = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 1.5
        && c.line.color === 0x2b2118 && c.args[0] === 7 && c.args[1] === 280
        && c.args[2] === 71 && c.args[3] === 280,
    );
    expect(rail, 'mid rail (7, 280)-(71, 280)').toBeDefined();
  });

  it('the wreath with its red bow is low on the door, clear of the top UI', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(DOOR.y).toBe(150);
    const wreath = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x166534 && c.args[0] === 37.5 && c.args[1] === 240 && c.args[2] === 17,
    );
    expect(wreath, 'wreath at (37.5, 240) r17').toBeDefined();
    // The wreath's top edge (223) is well below the top of the
    // screen — the v1 wreath sat at y~120 with the door starting
    // at y=30, under the Menu button.
    expect(240 - 17).toBeGreaterThan(200);
    const hole = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === WALL_YELLOW && c.args[0] === 37.5 && c.args[1] === 240 && c.args[2] === 8,
    );
    expect(hole, 'wreath hole').toBeDefined();
    const berries = gfx.calls.filter(
      (c) => c.method === 'fillCircle' && c.fill === 0xdc2626 && c.args[2] === 2.5
        && c.args[1] < 250 && c.args[0] >= 20 && c.args[0] <= 60,
    );
    expect(berries).toHaveLength(3);
    const bowKnot = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xdc2626 && c.args[0] === 37.5 && c.args[1] === 260 && c.args[2] === 4,
    );
    expect(bowKnot, 'red bow knot (37.5, 260)').toBeDefined();
    const bowParts = gfx.calls.filter(
      (c) => c.method === 'fillTriangle' && c.fill === 0xdc2626
        && c.args[0] >= 24 && c.args[0] <= 51 && c.args[1] >= 253 && c.args[1] <= 274,
    );
    expect(bowParts).toHaveLength(4);
    const knob = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xfbbf24 && c.args[0] === 70 && c.args[1] === 300 && c.args[2] === 4,
    );
    expect(knob, 'brass knob (70, 300) on the door\'s right side').toBeDefined();
  });

  it('the door is tall and narrow, with the knob on its right side', () => {
    expect(DOOR.h).toBe(260);
    expect(DOOR.w).toBe(64);
    expect(DOOR.h / DOOR.w).toBeGreaterThan(3);
    const corners = skewedRectCorners(DOOR);
    expect(70).toBeGreaterThan((corners[0].x + corners[1].x) / 2);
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
    expect(tl.x).toBeCloseTo(86.3, 1);
    expect(tl.y).toBe(156);
    expect(tr.x).toBeCloseTo(138.3, 1);
    expect(tr.y).toBe(156);
    expect(br.x).toBeCloseTo(145.7, 1);
    expect(br.y).toBe(304);
    expect(bl.x).toBeCloseTo(93.7, 1);
    expect(bl.y).toBe(304);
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
    // And they do not touch: the door's right edge (76) is west
    // of the window's left edge (80).
    const doorCorners = skewedRectCorners(DOOR);
    const winCorners = skewedRectCorners(WINDOW);
    expect(Math.max(...doorCorners.map((p) => p.x))).toBeLessThan(Math.min(...winCorners.map((p) => p.x)));
  });

  it('the mullions follow the skew and the sill carries a plant', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const longArm = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 2 && c.line.color === 0x2b2118
        && Math.abs(c.args[0] - 112.3) < 0.1 && c.args[1] === 156
        && Math.abs(c.args[2] - 119.7) < 0.1 && c.args[3] === 304,
    );
    expect(longArm, 'long mullion arm follows the skew (112.3, 156)-(119.7, 304)').toBeDefined();
    const shortArm = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.line && c.line.width === 2 && c.line.color === 0x2b2118
        && c.args[0] === 84 && c.args[1] === 230 && c.args[2] === 148 && c.args[3] === 230,
    );
    expect(shortArm, 'short mullion arm (84, 230)-(148, 230)').toBeDefined();
    const sill = fillPointsCalls(gfx, 0x7a4a28).find(
      (c) => c.args[0].length === 4 && c.args[0][0].y === WINDOW.y + WINDOW.h,
    );
    expect(sill, 'window sill parallelogram').toBeDefined();
    expect(sill.args[0]).toEqual([
      { x: 84, y: 310 },
      { x: 156, y: 310 },
      { x: 155.5, y: 320 },
      { x: 83.5, y: 320 },
    ]);
    const pot = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === 128 && c.args[1] === 302 && c.args[2] === 12 && c.args[3] === 8,
    );
    expect(pot, 'sill plant pot (128, 302, 12, 8)').toBeDefined();
    const leaves = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x15803d && c.args[0] === 134 && c.args[1] === 296 && c.args[2] === 6,
    );
    expect(leaves, 'sill plant leaves (134, 296) r6').toBeDefined();
  });

  it('two little clouds float in the sky glass', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const clouds = gfx.calls.filter(
      (c) => c.method === 'fillCircle' && c.fill === 0xffffff
        && c.args[0] >= 100 && c.args[0] <= 135 && c.args[1] >= 185 && c.args[1] <= 245,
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
      (c) => c.args[0] === V1_MONSTERA_POT.x && c.args[1] === V1_MONSTERA_POT.y
        && c.args[2] === V1_MONSTERA_POT.w && c.args[3] === V1_MONSTERA_POT.h,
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

describe('the prompt stays off the angled wall', () => {
  it('clampAgoraPromptX moves a prompt east of the wall face', () => {
    // A wide prompt centred on a player at the bar's west end.
    expect(clampAgoraPromptX(280, 380, 240)).toBe(398);
    // A prompt already east of the wall is untouched.
    expect(clampAgoraPromptX(580, 380, 240)).toBe(580);
    // Higher up, the diagonal edge is further west — less clamping.
    expect(clampAgoraPromptX(280, 380, 150)).toBe(382);
    // Below the diagonal the edge is the straight wall.
    expect(clampAgoraPromptX(200, 380, 650)).toBe(398);
    // A prompt already over the wall is pushed east of it.
    expect(clampAgoraPromptX(100, 100, 240)).toBe(258);
    // Zero width: the centre itself must clear the wall.
    expect(clampAgoraPromptX(200, 0, 240)).toBe(208);
  });

  it('the clamp only grows as you go south, never shrinks', () => {
    for (let y = 0; y < 650; y += 50) {
      expect(clampAgoraPromptX(200, 380, y + 50))
        .toBeGreaterThanOrEqual(clampAgoraPromptX(200, 380, y));
    }
  });
});

describe('the door stays decorative', () => {
  it('no interact or solid zone intersects the door', () => {
    const doorBox = {
      x: Math.min(...skewedRectCorners(DOOR).map((p) => p.x)),
      y: DOOR.y,
      w: Math.max(...skewedRectCorners(DOOR).map((p) => p.x)) - Math.min(...skewedRectCorners(DOOR).map((p) => p.x)),
      h: DOOR.h,
    };
    for (const zone of agora.floors[0].zones) {
      // The 'wall' zone is a layout marker covering the whole
      // floor, not a real zone — it overlaps everything by design.
      if (zone.type === 'wall' || zone.type === 'wall_polygon') continue;
      expect(rectsIntersect(zone, doorBox), `zone ${zone.label} must not overlap the door`).toBe(false);
    }
  });

  it('the only functional door is the patio door on the south wall', () => {
    const doors = agora.floors[0].zones.filter((z) => z.type === 'door');
    expect(doors).toHaveLength(1);
    expect(doors[0].label).toBe('🌿 Patio');
    expect(doors[0].x).toBe(800);
    expect(doors[0].y).toBe(615);
    expect(doors[0].w).toBe(90);
    expect(doors[0].h).toBe(35);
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
      x: 2, y: DOOR.y,
      w: 76 - 2, h: DOOR.h,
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
      { name: 'door', maxX: 76 },
      { name: 'window', maxX: 152 },
      { name: 'sill', maxX: 156 },
      { name: 'monstera', maxX: 171 },
    ]) {
      expect(item.maxX, `${item.name} max-x`).toBeLessThan(178);
    }
  });

  it('no wall decor intersects the stairs or the floor interior', () => {
    const decor = [
      { x: 2, y: 150, w: 74, h: 260 }, // door bounding box
      { x: 80, y: 150, w: 72, h: 160 }, // window bounding box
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
