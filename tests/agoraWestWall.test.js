// agoraWestWall.test.js — Agora West Wall v1.2 (`sq-agora-west-wall-v1.2`).
//
// The v1.1 kit landed (marker True) but the user reports NO
// observable change — the tall vertical door and window lie flat
// on the left wall band where they read as thin stripes. His
// direction, confirmed: face them TOWARDS THE VIEWER. The door
// goes HORIZONTAL instead of vertical and the window rotates 90
// degrees towards the room, so both read left-to-right like the
// north-wall posters instead of lying flat on the west wall. A
// literal full-size rotation (a 300x75 door) cannot fit the
// 200px-wide west band without crossing the wainscot, the floor
// and the coffee bar, so the assemblies are rotated 90 degrees
// clockwise and scaled to fit the band (door 166x80, window
// 166x90), every element rotating with them: the planks go
// horizontal, the mid rail goes vertical, the wreath moves to the
// door's right end with its bow below it, the knob lands on the
// door's bottom edge at its centre, the window's mullions swap so
// the long arm is horizontal, and the sill plant sits on the
// window's bottom edge. A soft drop shadow offset toward the room
// (southeast) makes both read as standing proud of the wall,
// facing you. The monstera moves down so its leaves clear the
// wider window. The teal couch with the orange plaid blanket sits
// below (south of) the door, like the close-up. All inside the
// west wall band (x < 200), clear of the wainscot, the stairs and
// the floor. The door stays decorative: visual only, no zone, no
// solid, no interact, exactly as before. The north wall, the bar
// and Milo are unchanged.
//
// The module reads globalThis.localStorage (guarded) — tests install
// the same Map-backed stub the bread-shop tests use.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  AGORA_WEST_WALL_MARKER,
  AGORA_WEST_WALL_V11_MARKER,
  AGORA_WEST_WALL_V12_MARKER,
  AGORA_WALL_WAINSCOT,
  RoomLayout,
} from '../src/village/RoomLayout.js';
import { agora } from '../src/village/layouts/agora.js';
import { MILO_POSITION } from '../src/village/miloState.js';

// The shrunk Agora ground-floor boundary (AGORA_BOUNDARY in
// layouts/agora.js): the room interior is x 200..1100, y 200..650.
// The west wall band is the strip left of it (x 0..200, 200px wide,
// full height). The upstairs stairs sit on the west side of the
// floor at (215, 500, 70, 110) — wall decor must keep clear of them.
// The teal couch with the orange plaid blanket is at
// (240, 340, 200, 60), just south of the door.
const BOUNDARY = { minX: 200, maxX: 1100, minY: 200, maxY: 650 };
const WALL_YELLOW = 0xfcc960;
const WEST_WALL_WIDTH = 200;
const WAINSCOT_X = 178;
const STAIRS = { x: 215, y: 500, w: 70, h: 110 };
const COUCH = { x: 240, y: 340, w: 200, h: 60 };
// The v1.1 layout, for "rotated away" assertions.
const V11_DOOR = { x: 10, y: 30, w: 75, h: 300 };
const V11_WINDOW = { x: 95, y: 30, w: 75, h: 160 };
// The v1.2 layout: rotated 90 degrees clockwise, scaled to fit.
const DOOR = { x: 8, y: 45, w: 166, h: 80 };
const WINDOW = { x: 8, y: 155, w: 166, h: 90 };
const SILL = { x: 4, y: 245, w: 170, h: 10 };
const MONSTERA_POT = { x: 125, y: 525, w: 40, h: 32 };
const OLD_MONSTERA_POT = { x: 125, y: 470, w: 40, h: 32 };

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
    'fillTriangle', 'arc', 'setDepth', 'setScrollFactor', 'setOrigin',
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

function rectsIntersect(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

describe('marker', () => {
  it('carries the v1.2 kit marker', () => {
    expect(AGORA_WEST_WALL_V12_MARKER).toBe('sq-agora-west-wall-v1.2');
  });

  it('keeps the v1 and v1.1 markers so older greps still match', () => {
    expect(AGORA_WEST_WALL_MARKER).toBe('sq-agora-west-wall-v1');
    expect(AGORA_WEST_WALL_V11_MARKER).toBe('sq-agora-west-wall-v1.1');
  });
});

describe('the door is HORIZONTAL now — rotated 90 degrees to face the viewer', () => {
  it('the door body is 166x80 — wider than it is tall', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const door = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === DOOR.x && c.args[1] === DOOR.y && c.args[2] === DOOR.w && c.args[3] === DOOR.h,
    );
    expect(door, 'door body (8, 45, 166, 80) in #7a4a28').toBeDefined();
    // Horizontal: more than twice as wide as it is tall — the
    // opposite of the v1.1 door (75x300, four times taller than
    // wide). It reads left-to-right, facing the viewer.
    expect(DOOR.w).toBeGreaterThan(DOOR.h);
    expect(DOOR.w / DOOR.h).toBeGreaterThan(2);
    expect(DOOR.w).toBeGreaterThan(V11_DOOR.w);
    expect(DOOR.h).toBeLessThan(V11_DOOR.h);
  });

  it('the old tall vertical door is gone', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const old = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === V11_DOOR.x && c.args[1] === V11_DOOR.y
        && c.args[2] === V11_DOOR.w && c.args[3] === V11_DOOR.h,
    );
    expect(old, 'old door (10, 30, 75, 300) must not be painted').toBeUndefined();
  });

  it('the planks run horizontally now, and the mid rail is vertical', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // Four horizontal plank lines across the door.
    const planks = gfx.calls.filter(
      (c) => c.method === 'lineBetween' && c.args[1] === c.args[3]
        && c.args[0] === 18 && c.args[2] === 164
        && [65, 78, 91, 104].includes(c.args[1]),
    );
    expect(planks.length, 'four horizontal plank lines').toBe(4);
    // The mid rail: a vertical line down the door at x=91.
    const rail = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.args[0] === 91 && c.args[1] === 52
        && c.args[2] === 91 && c.args[3] === 118,
    );
    expect(rail, 'mid rail down the door at x=91').toBeDefined();
  });

  it('the old vertical plank lines are gone', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const old = gfx.calls.filter(
      (c) => c.method === 'lineBetween' && c.args[0] === c.args[2]
        && [29, 44, 59, 74].includes(c.args[0])
        && c.args[1] === 40 && c.args[3] === 320,
    );
    expect(old, 'old vertical plank lines must not be painted').toHaveLength(0);
  });

  it('the brass knob rotated with the door — bottom edge, centre', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const knob = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xfbbf24 && c.args[0] === 91 && c.args[1] === 118,
    );
    expect(knob, 'brass knob at (91, 118)').toBeDefined();
    // The 90-degree clockwise rotation moves the knob from the
    // door's right side at middle height to its bottom edge at
    // middle width (door centre x=91, bottom edge y=125).
    expect(91).toBe(DOOR.x + DOOR.w / 2);
    expect(118).toBeGreaterThan(DOOR.y + DOOR.h / 2);
    expect(118).toBeLessThanOrEqual(DOOR.y + DOOR.h);
    // The old knob on the right side is gone.
    const oldKnob = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xfbbf24 && c.args[0] === 78 && c.args[1] === 180,
    );
    expect(oldKnob, 'old knob at (78, 180) must not be painted').toBeUndefined();
  });

  it('the door has a drop shadow offset toward the room', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const shadow = fillRects(gfx, 0x2b2118).find(
      (c) => c.args[0] === 12 && c.args[1] === 50 && c.args[2] === 162 && c.args[3] === 80,
    );
    expect(shadow, 'door drop shadow (12, 50, 162, 80) in ink').toBeDefined();
    // Offset southeast of the door frame (8, 45) — toward the
    // room, so the door reads as standing proud of the wall.
    expect(12).toBeGreaterThan(DOOR.x);
    expect(50).toBeGreaterThan(DOOR.y);
  });
});

describe('the window is rotated 90 degrees towards the room', () => {
  it('the window frame is 166x90 — wider than it is tall', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const win = fillRects(gfx, 0xfdf3d8).find(
      (c) => c.args[0] === WINDOW.x && c.args[1] === WINDOW.y && c.args[2] === WINDOW.w && c.args[3] === WINDOW.h,
    );
    expect(win, 'window frame (8, 155, 166, 90) in #fdf3d8').toBeDefined();
    expect(WINDOW.w).toBeGreaterThan(WINDOW.h);
    expect(WINDOW.w).toBeGreaterThan(V11_WINDOW.w);
    expect(WINDOW.h).toBeLessThan(V11_WINDOW.h);
  });

  it('the old tall vertical window is gone', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const old = fillRects(gfx, 0xfdf3d8).find(
      (c) => c.args[0] === V11_WINDOW.x && c.args[1] === V11_WINDOW.y
        && c.args[2] === V11_WINDOW.w && c.args[3] === V11_WINDOW.h,
    );
    expect(old, 'old window (95, 30, 75, 160) must not be painted').toBeUndefined();
  });

  it('the window is framed with sky glass and its mullions swapped', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const frame = gfx.calls.find(
      (c) => c.method === 'strokeRect' && c.args[0] === WINDOW.x && c.args[1] === WINDOW.y
        && c.args[2] === WINDOW.w && c.args[3] === WINDOW.h,
    );
    expect(frame, 'ink frame around the window').toBeDefined();
    const glass = fillRects(gfx, 0xbae6fd).find(
      (c) => c.args[0] === 14 && c.args[1] === 161 && c.args[2] === 154 && c.args[3] === 78,
    );
    expect(glass, 'sky glass (14, 161, 154, 78) in #bae6fd').toBeDefined();
    // The mullion cross rotated with the window: the LONG arm is
    // horizontal now (154px), the short arm vertical (78px). In
    // v1.1 it was the reverse (vertical 148, horizontal 63).
    const vertical = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.args[0] === 91 && c.args[1] === 161
        && c.args[2] === 91 && c.args[3] === 239,
    );
    const horizontal = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.args[0] === 14 && c.args[1] === 200
        && c.args[2] === 168 && c.args[3] === 200,
    );
    expect(vertical, 'vertical mullion (91, 161)-(91, 239)').toBeDefined();
    expect(horizontal, 'horizontal mullion (14, 200)-(168, 200)').toBeDefined();
    expect(168 - 14).toBeGreaterThan(239 - 161);
  });

  it('one small plant sits on the window sill, on its bottom edge', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const sill = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === SILL.x && c.args[1] === SILL.y && c.args[2] === SILL.w && c.args[3] === SILL.h,
    );
    expect(sill, 'sill (4, 245, 170, 10) in #7a4a28').toBeDefined();
    const plant = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x15803d && c.args[0] === 136 && c.args[1] === 229,
    );
    expect(plant, 'sill plant leaves at (136, 229)').toBeDefined();
    const pot = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === 130 && c.args[1] === 237 && c.args[2] === 12 && c.args[3] === 8,
    );
    expect(pot, 'sill plant pot (130, 237, 12, 8)').toBeDefined();
    // The old sill and plant are gone.
    const oldSill = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === 90 && c.args[1] === 190 && c.args[2] === 85 && c.args[3] === 10,
    );
    expect(oldSill, 'old sill (90, 190, 85, 10) must not be painted').toBeUndefined();
    const oldPlant = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x15803d && c.args[0] === 150 && c.args[1] === 176,
    );
    expect(oldPlant, 'old sill plant at (150, 176) must not be painted').toBeUndefined();
  });

  it('the window has a drop shadow offset toward the room', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const shadow = fillRects(gfx, 0x2b2118).find(
      (c) => c.args[0] === 12 && c.args[1] === 160 && c.args[2] === 162 && c.args[3] === 85,
    );
    expect(shadow, 'window drop shadow (12, 160, 162, 85) in ink').toBeDefined();
    expect(12).toBeGreaterThan(WINDOW.x);
    expect(160).toBeGreaterThan(WINDOW.y);
  });
});

describe('the wreath rotated with the door — right end, bow below it', () => {
  it('the wreath ring is on the door’s right end', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const wreath = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x166534 && c.args[0] === 124 && c.args[1] === 85,
    );
    expect(wreath, 'wreath green circle at (124, 85)').toBeDefined();
    // Right of the door's centre (x=91): the clockwise rotation
    // moves the wreath from the door's top to its right end.
    expect(124).toBeGreaterThan(DOOR.x + DOOR.w / 2);
    // The old wreath on the door's upper part is gone.
    const oldWreath = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x166534 && c.args[0] === 47 && c.args[1] === 120,
    );
    expect(oldWreath, 'old wreath at (47, 120) must not be painted').toBeUndefined();
  });

  it('the bow is drawn as red triangles — two loops and two tails — with a knot', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const redTris = gfx.calls.filter(
      (c) => c.method === 'fillTriangle' && c.fill === 0xdc2626,
    );
    // Two loops + two tails.
    expect(redTris.length).toBeGreaterThanOrEqual(4);
    // Loops flank the knot at (124, 101): one triangle reaches
    // left of it, one reaches right of it.
    const xs = redTris.flatMap((c) => [c.args[0], c.args[2], c.args[4]]);
    expect(Math.min(...xs)).toBeLessThan(124);
    expect(Math.max(...xs)).toBeGreaterThan(124);
    // The knot: a red circle at (124, 101), below the wreath
    // ring (centre 124, 85, r 16).
    const knot = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xdc2626 && c.args[0] === 124 && c.args[1] === 101,
    );
    expect(knot, 'bow knot circle at (124, 101)').toBeDefined();
    // The old knot is gone.
    const oldKnot = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xdc2626 && c.args[0] === 47 && c.args[1] === 142,
    );
    expect(oldKnot, 'old bow knot at (47, 142) must not be painted').toBeUndefined();
  });
});

describe('the monstera moved down, clear of the wider window', () => {
  it('a terracotta pot sits below the window, clear of the wainscot', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const pot = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === MONSTERA_POT.x && c.args[1] === MONSTERA_POT.y
        && c.args[2] === MONSTERA_POT.w && c.args[3] === MONSTERA_POT.h,
    );
    expect(pot, 'monstera pot (125, 525, 40, 32) in #d96c3f').toBeDefined();
    // Below the window sill (sill bottom y=255).
    expect(525).toBeGreaterThan(SILL.y + SILL.h);
    // The old pot is gone.
    const old = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === OLD_MONSTERA_POT.x && c.args[1] === OLD_MONSTERA_POT.y
        && c.args[2] === OLD_MONSTERA_POT.w && c.args[3] === OLD_MONSTERA_POT.h,
    );
    expect(old, 'old monstera pot (125, 470, 40, 32) must not be painted').toBeUndefined();
  });

  it('big green leaves rise below the window sill, inside the wall band', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // Monstera leaves only: green ellipses on the west wall
    // (centre x < 200, centre y >= 295 — the bar's plant is at
    // x ~720 and the sill plant is a circle, not an ellipse).
    const leaves = gfx.calls.filter(
      (c) => c.method === 'fillEllipse' && c.fill === 0x15803d && c.args[0] < 200 && c.args[1] >= 295,
    );
    expect(leaves.length).toBeGreaterThanOrEqual(5);
    for (const leaf of leaves) {
      const [cx, cy, w, h] = leaf.args;
      expect(cx + w / 2, 'leaf stays inside the west wall band').toBeLessThanOrEqual(WEST_WALL_WIDTH);
      expect(cx - w / 2).toBeGreaterThanOrEqual(0);
      expect(cy, 'leaf is below the window sill').toBeGreaterThanOrEqual(SILL.y + SILL.h);
    }
    // The tallest leaf reaches just below the window sill area
    // (y=255) — the plant reads as big, like the close-up.
    const top = Math.min(...leaves.map((c) => c.args[1] - c.args[3] / 2));
    expect(top).toBeLessThanOrEqual(300);
    expect(top).toBeGreaterThanOrEqual(SILL.y + SILL.h);
  });
});

describe('the couch sits below the door, like the close-up', () => {
  it('the teal couch with the plaid blanket is south of the door', () => {
    const couch = (agora.floors[0]?.zones || []).find(
      (z) => z.type === 'couch' && z.x === COUCH.x && z.y === COUCH.y,
    );
    expect(couch, 'southwest couch (240, 340, 200, 60) exists').toBeDefined();
    // The door's bottom edge (y=125) is north of the couch's top
    // edge (y=340): the couch reads as below the door.
    expect(DOOR.y + DOOR.h).toBeLessThanOrEqual(COUCH.y);
  });
});

describe('the wainscot is still there', () => {
  it('a wood wainscot runs along the base edge of the west wall', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(AGORA_WALL_WAINSCOT).toBe(0x9c6b30);
    const west = fillRects(gfx, AGORA_WALL_WAINSCOT).find(
      (c) => c.args[0] === BOUNDARY.minX - 22 && c.args[1] === 0
        && c.args[2] === 22 && c.args[3] === BOUNDARY.maxY,
    );
    expect(west, 'west wainscot (x 178, y 0, w 22, h 650)').toBeDefined();
  });
});

describe('everything stays on the wall — clear of the stairs and the floor', () => {
  it('every west-wall decor rect ends before the wainscot', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // Door, window, sill, monstera pot: the wall items this kit owns.
    const items = [
      fillRects(gfx, 0x7a4a28).find((c) => c.args[0] === DOOR.x && c.args[1] === DOOR.y),
      fillRects(gfx, 0xfdf3d8).find((c) => c.args[0] === WINDOW.x && c.args[1] === WINDOW.y),
      fillRects(gfx, 0x7a4a28).find((c) => c.args[0] === SILL.x && c.args[1] === SILL.y),
      fillRects(gfx, 0xd96c3f).find((c) => c.args[0] === MONSTERA_POT.x && c.args[1] === MONSTERA_POT.y),
    ];
    for (const item of items) {
      expect(item, 'wall item is painted').toBeDefined();
      expect(item.args[0] + item.args[2]).toBeLessThanOrEqual(WAINSCOT_X);
    }
  });

  it('no wall decor touches the stairs or the floor interior', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // The wall items all end at x <= 174; the stairs start at
    // x=215 and the floor interior starts at x=200, so nothing
    // drawn for the wall can reach either.
    const wallRects = [
      { x: DOOR.x, y: DOOR.y, w: DOOR.w, h: DOOR.h }, // door
      { x: WINDOW.x, y: WINDOW.y, w: WINDOW.w, h: WINDOW.h }, // window
      { x: SILL.x, y: SILL.y, w: SILL.w, h: SILL.h }, // sill
      { x: MONSTERA_POT.x, y: MONSTERA_POT.y, w: MONSTERA_POT.w, h: MONSTERA_POT.h }, // monstera pot
      { x: 117, y: 295, w: 58, h: 230 }, // monstera leaves (bounding box)
    ];
    const floorInterior = { x: BOUNDARY.minX, y: BOUNDARY.minY, w: BOUNDARY.maxX - BOUNDARY.minX, h: BOUNDARY.maxY - BOUNDARY.minY };
    for (const r of wallRects) {
      expect(rectsIntersect(r, STAIRS), `wall item ${JSON.stringify(r)} touches the stairs`).toBe(false);
      expect(rectsIntersect(r, floorInterior), `wall item ${JSON.stringify(r)} overlaps the floor`).toBe(false);
    }
    void gfx;
  });

  it('the door and window do not overlap each other', () => {
    expect(rectsIntersect(DOOR, WINDOW), 'door and window must not overlap').toBe(false);
    expect(rectsIntersect(DOOR, SILL), 'door and sill must not overlap').toBe(false);
    expect(rectsIntersect(WINDOW, SILL), 'window and sill must not overlap').toBe(false);
  });
});

describe('the door stays decorative — no function changed', () => {
  it('no interact zone or solid zone intersects the door rect', () => {
    const { layout } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const door = { x: DOOR.x, y: DOOR.y, w: DOOR.w, h: DOOR.h };
    for (const z of layout.interactZones) {
      expect(rectsIntersect(door, z), `interact zone ${JSON.stringify(z)} touches the door`).toBe(false);
    }
    for (const s of layout.staticSolidZones) {
      const r = { x: s.left, y: s.top, w: s.right - s.left, h: s.bottom - s.top };
      expect(rectsIntersect(door, r), `solid zone ${JSON.stringify(s)} touches the door`).toBe(false);
    }
  });

  it('the only functional door is still the patio door on the south wall', () => {
    const doors = (agora.floors[0]?.zones || []).filter((z) => z.type === 'door');
    expect(doors).toHaveLength(1);
    expect(doors[0].label).toBe('🌿 Patio');
    expect(doors[0].x).toBe(800);
    expect(doors[0].y).toBe(615);
  });
});

describe('north wall, bar and Milo are unchanged', () => {
  it('the north wall fill and hanging plant are untouched', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const north = fillRects(gfx, WALL_YELLOW).find(
      (c) => c.args[0] === BOUNDARY.minX && c.args[1] === 0
        && c.args[2] === BOUNDARY.maxX - BOUNDARY.minX && c.args[3] === 200,
    );
    expect(north, 'north wall fill (x 200, y 0, w 900, h 200)').toBeDefined();
    const pot = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === 905 && c.args[1] === 12 && c.args[2] === 50 && c.args[3] === 22,
    );
    expect(pot, 'hanging-plant pot (905, 12, 50, 22)').toBeDefined();
  });

  it('the coffee bar zone is untouched', () => {
    const bar = (agora.floors[0]?.zones || []).find((z) => z.type === 'counter');
    expect(bar).toBeDefined();
    expect(bar.x).toBe(280);
    expect(bar.y).toBe(210);
    expect(bar.w).toBe(600);
    expect(bar.h).toBe(64);
    expect(bar.label).toBe('☕ Coffee Bar');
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

  it('Milo is still behind the bar at (580, 300)', () => {
    expect(MILO_POSITION).toEqual({ x: 580, y: 300 });
  });
});
