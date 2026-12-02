// agoraWestWall.test.js — Agora West Wall, 3/4 Perspective v1 (`sq-agora-perspective-34-v1`).
//
// The west-wall rotations (v1, v1.1, v1.2) are SUPERSEDED. v1.2
// rotated the door and window 90 degrees to lie flat and face the
// viewer — a workaround for the top-down rendering. The perspective
// kit makes the walls real 3/4 faces, so the door and window stand
// UPRIGHT on the west wall face again, exactly like the reference
// image: tall and narrow, side by side (door west, window east at
// the same height as the door's upper part), the wreath with its
// red bow on the door, one plant on the window sill, the monstera
// on the floor below the window, the teal couch below the door.
// The geometry is the v1.1 side-by-side layout the user approved
// from the close-up — door (10, 30, 75, 300) with vertical planks
// and a brass knob on its right side, window (95, 30, 75, 160)
// east of it — with a soft shadow offset toward the room so each
// reads as standing proud of the wall face. The door stays
// decorative: visual only, no zone, no solid, no interact. The
// north wall, the bar and Milo are unchanged.
//
// The module reads globalThis.localStorage (guarded) — tests install
// the same Map-backed stub the bread-shop tests use.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  AGORA_WEST_WALL_MARKER,
  AGORA_WEST_WALL_V11_MARKER,
  AGORA_WEST_WALL_V12_MARKER,
  AGORA_PERSPECTIVE_34_MARKER,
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
// The perspective layout: upright on the wall face.
const DOOR = { x: 10, y: 30, w: 75, h: 300 };
const WINDOW = { x: 95, y: 30, w: 75, h: 160 };
const SILL = { x: 90, y: 190, w: 85, h: 10 };
const MONSTERA_POT = { x: 125, y: 470, w: 40, h: 32 };
// The superseded v1.2 layout, for "rotated away" assertions.
const V12_DOOR = { x: 8, y: 45, w: 166, h: 80 };
const V12_WINDOW = { x: 8, y: 155, w: 166, h: 90 };
const V12_MONSTERA_POT = { x: 125, y: 525, w: 40, h: 32 };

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
  it('carries the 3/4 perspective kit marker', () => {
    expect(AGORA_PERSPECTIVE_34_MARKER).toBe('sq-agora-perspective-34-v1');
  });

  it('keeps the west-wall markers so older greps still match', () => {
    expect(AGORA_WEST_WALL_MARKER).toBe('sq-agora-west-wall-v1');
    expect(AGORA_WEST_WALL_V11_MARKER).toBe('sq-agora-west-wall-v1.1');
    expect(AGORA_WEST_WALL_V12_MARKER).toBe('sq-agora-west-wall-v1.2');
  });
});

describe('the door stands upright on the west wall face again', () => {
  it('the door body is 75x300 — tall and narrow, like the reference', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const door = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === DOOR.x && c.args[1] === DOOR.y && c.args[2] === DOOR.w && c.args[3] === DOOR.h,
    );
    expect(door, 'door body (10, 30, 75, 300) in #7a4a28').toBeDefined();
    // Upright: four times taller than it is wide — the opposite
    // of the v1.2 door (166x80, more than twice as wide as tall).
    expect(DOOR.h).toBeGreaterThan(DOOR.w);
    expect(DOOR.h / DOOR.w).toBe(4);
    expect(DOOR.w).toBeLessThan(V12_DOOR.w);
    expect(DOOR.h).toBeGreaterThan(V12_DOOR.h);
  });

  it('the v1.2 horizontal door is gone', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const old = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === V12_DOOR.x && c.args[1] === V12_DOOR.y
        && c.args[2] === V12_DOOR.w && c.args[3] === V12_DOOR.h,
    );
    expect(old, 'v1.2 door (8, 45, 166, 80) must not be painted').toBeUndefined();
  });

  it('the planks run vertically now, and the mid rail is horizontal', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // Four vertical plank lines down the door.
    const planks = gfx.calls.filter(
      (c) => c.method === 'lineBetween' && c.args[0] === c.args[2]
        && [29, 44, 59, 74].includes(c.args[0])
        && c.args[1] === 40 && c.args[3] === 320,
    );
    expect(planks.length, 'four vertical plank lines').toBe(4);
    // The mid rail: a horizontal line across the door at y=185.
    const rail = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.args[0] === 17 && c.args[1] === 185
        && c.args[2] === 78 && c.args[3] === 185,
    );
    expect(rail, 'mid rail across the door at y=185').toBeDefined();
  });

  it('the old horizontal plank lines are gone', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const old = gfx.calls.filter(
      (c) => c.method === 'lineBetween' && c.args[1] === c.args[3]
        && [65, 78, 91, 104].includes(c.args[1])
        && c.args[0] === 18 && c.args[2] === 164,
    );
    expect(old, 'old horizontal plank lines must not be painted').toHaveLength(0);
  });

  it('the brass knob is back on the door’s right side at middle height', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const knob = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xfbbf24 && c.args[0] === 78 && c.args[1] === 180,
    );
    expect(knob, 'brass knob at (78, 180)').toBeDefined();
    // On the door's right side (door centre x=47, right edge x=85).
    expect(78).toBeGreaterThan(DOOR.x + DOOR.w / 2);
    expect(78).toBeLessThanOrEqual(DOOR.x + DOOR.w);
    // The v1.2 knob on the bottom edge is gone.
    const oldKnob = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xfbbf24 && c.args[0] === 91 && c.args[1] === 118,
    );
    expect(oldKnob, 'old knob at (91, 118) must not be painted').toBeUndefined();
  });

  it('the door has a soft shadow offset toward the room', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const shadow = fillRects(gfx, 0x2b2118).find(
      (c) => c.args[0] === 14 && c.args[1] === 34 && c.args[2] === 71 && c.args[3] === 296,
    );
    expect(shadow, 'door drop shadow (14, 34, 71, 296) in ink').toBeDefined();
    // Offset southeast of the door frame (10, 30) — toward the
    // room, so the door reads as standing proud of the wall face.
    expect(14).toBeGreaterThan(DOOR.x);
    expect(34).toBeGreaterThan(DOOR.y);
  });
});

describe('the window stands upright east of the door, side by side', () => {
  it('the window frame is 75x160 — taller than it is wide', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const win = fillRects(gfx, 0xfdf3d8).find(
      (c) => c.args[0] === WINDOW.x && c.args[1] === WINDOW.y && c.args[2] === WINDOW.w && c.args[3] === WINDOW.h,
    );
    expect(win, 'window frame (95, 30, 75, 160) in #fdf3d8').toBeDefined();
    expect(WINDOW.h).toBeGreaterThan(WINDOW.w);
    expect(WINDOW.w).toBeLessThan(V12_WINDOW.w);
    expect(WINDOW.h).toBeGreaterThan(V12_WINDOW.h);
  });

  it('the window sits east of the door at the same height — side by side', () => {
    // Same top edge (y=30) and the window's vertical centre
    // (y=110) inside the door's range — the close-up's layout.
    expect(WINDOW.y).toBe(DOOR.y);
    expect(WINDOW.x).toBeGreaterThanOrEqual(DOOR.x + DOOR.w);
    expect(WINDOW.y + WINDOW.h / 2).toBeGreaterThan(DOOR.y);
    expect(WINDOW.y + WINDOW.h / 2).toBeLessThan(DOOR.y + DOOR.h);
  });

  it('the v1.2 horizontal window is gone', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const old = fillRects(gfx, 0xfdf3d8).find(
      (c) => c.args[0] === V12_WINDOW.x && c.args[1] === V12_WINDOW.y
        && c.args[2] === V12_WINDOW.w && c.args[3] === V12_WINDOW.h,
    );
    expect(old, 'v1.2 window (8, 155, 166, 90) must not be painted').toBeUndefined();
  });

  it('the window is framed with sky glass and its mullions upright', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const frame = gfx.calls.find(
      (c) => c.method === 'strokeRect' && c.args[0] === WINDOW.x && c.args[1] === WINDOW.y
        && c.args[2] === WINDOW.w && c.args[3] === WINDOW.h,
    );
    expect(frame, 'ink frame around the window').toBeDefined();
    const glass = fillRects(gfx, 0xbae6fd).find(
      (c) => c.args[0] === 101 && c.args[1] === 36 && c.args[2] === 63 && c.args[3] === 148,
    );
    expect(glass, 'sky glass (101, 36, 63, 148) in #bae6fd').toBeDefined();
    // The mullion cross is upright again: the LONG arm is
    // vertical now (148px), the short arm horizontal (63px). In
    // v1.2 it was the reverse (horizontal 154, vertical 78).
    const vertical = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.args[0] === 132 && c.args[1] === 36
        && c.args[2] === 132 && c.args[3] === 184,
    );
    const horizontal = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.args[0] === 101 && c.args[1] === 110
        && c.args[2] === 164 && c.args[3] === 110,
    );
    expect(vertical, 'vertical mullion (132, 36)-(132, 184)').toBeDefined();
    expect(horizontal, 'horizontal mullion (101, 110)-(164, 110)').toBeDefined();
    expect(184 - 36).toBeGreaterThan(164 - 101);
  });

  it('one small plant sits on the window sill', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const sill = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === SILL.x && c.args[1] === SILL.y && c.args[2] === SILL.w && c.args[3] === SILL.h,
    );
    expect(sill, 'sill (90, 190, 85, 10) in #7a4a28').toBeDefined();
    const plant = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x15803d && c.args[0] === 150 && c.args[1] === 176,
    );
    expect(plant, 'sill plant leaves at (150, 176)').toBeDefined();
    const pot = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === 144 && c.args[1] === 182 && c.args[2] === 12 && c.args[3] === 8,
    );
    expect(pot, 'sill plant pot (144, 182, 12, 8)').toBeDefined();
    // The v1.2 sill and plant are gone.
    const oldSill = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === 4 && c.args[1] === 245 && c.args[2] === 170 && c.args[3] === 10,
    );
    expect(oldSill, 'old sill (4, 245, 170, 10) must not be painted').toBeUndefined();
    const oldPlant = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x15803d && c.args[0] === 136 && c.args[1] === 229,
    );
    expect(oldPlant, 'old sill plant at (136, 229) must not be painted').toBeUndefined();
  });

  it('the window has a soft shadow offset toward the room', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const shadow = fillRects(gfx, 0x2b2118).find(
      (c) => c.args[0] === 99 && c.args[1] === 34 && c.args[2] === 71 && c.args[3] === 156,
    );
    expect(shadow, 'window drop shadow (99, 34, 71, 156) in ink').toBeDefined();
    expect(99).toBeGreaterThan(WINDOW.x);
    expect(34).toBeGreaterThan(WINDOW.y);
  });
});

describe('the wreath is back on the door’s upper part — bow below it', () => {
  it('the wreath ring is on the door’s upper part', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const wreath = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x166534 && c.args[0] === 47 && c.args[1] === 120,
    );
    expect(wreath, 'wreath green circle at (47, 120)').toBeDefined();
    // Left of the door's centre line is the middle (x=47); the
    // wreath sits on the door's upper part (y=120, well above the
    // door's middle at y=180).
    expect(120).toBeLessThan(DOOR.y + DOOR.h / 2);
    // The v1.2 wreath on the door's right end is gone.
    const oldWreath = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x166534 && c.args[0] === 124 && c.args[1] === 85,
    );
    expect(oldWreath, 'old wreath at (124, 85) must not be painted').toBeUndefined();
  });

  it('the bow is drawn as red triangles — two loops and two tails — with a knot', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const redTris = gfx.calls.filter(
      (c) => c.method === 'fillTriangle' && c.fill === 0xdc2626,
    );
    // Two loops + two tails.
    expect(redTris.length).toBeGreaterThanOrEqual(4);
    // Loops flank the knot at (47, 142): one triangle reaches
    // left of it, one reaches right of it.
    const xs = redTris.flatMap((c) => [c.args[0], c.args[2], c.args[4]]);
    expect(Math.min(...xs)).toBeLessThan(47);
    expect(Math.max(...xs)).toBeGreaterThan(47);
    // The knot: a red circle at (47, 142), below the wreath
    // ring (centre 47, 120, r 19).
    const knot = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xdc2626 && c.args[0] === 47 && c.args[1] === 142,
    );
    expect(knot, 'bow knot circle at (47, 142)').toBeDefined();
    // The v1.2 knot is gone.
    const oldKnot = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xdc2626 && c.args[0] === 124 && c.args[1] === 101,
    );
    expect(oldKnot, 'old bow knot at (124, 101) must not be painted').toBeUndefined();
  });
});

describe('the monstera is back below the window, on the floor', () => {
  it('a terracotta pot sits below the window, clear of the wainscot', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const pot = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === MONSTERA_POT.x && c.args[1] === MONSTERA_POT.y
        && c.args[2] === MONSTERA_POT.w && c.args[3] === MONSTERA_POT.h,
    );
    expect(pot, 'monstera pot (125, 470, 40, 32) in #d96c3f').toBeDefined();
    // Below the window sill (sill bottom y=200).
    expect(470).toBeGreaterThan(SILL.y + SILL.h);
    // The v1.2 pot is gone.
    const old = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === V12_MONSTERA_POT.x && c.args[1] === V12_MONSTERA_POT.y
        && c.args[2] === V12_MONSTERA_POT.w && c.args[3] === V12_MONSTERA_POT.h,
    );
    expect(old, 'old monstera pot (125, 525, 40, 32) must not be painted').toBeUndefined();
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
    // (y=200) — the plant reads as big, like the close-up.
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
    // The door's bottom edge (y=330) is north of the couch's top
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
    // The wall items all end at x <= 175; the stairs start at
    // x=215 and the floor interior starts at x=200, so nothing
    // drawn for the wall can reach either.
    const wallRects = [
      { x: DOOR.x, y: DOOR.y, w: DOOR.w, h: DOOR.h }, // door
      { x: WINDOW.x, y: WINDOW.y, w: WINDOW.w, h: WINDOW.h }, // window
      { x: SILL.x, y: SILL.y, w: SILL.w, h: SILL.h }, // sill
      { x: MONSTERA_POT.x, y: MONSTERA_POT.y, w: MONSTERA_POT.w, h: MONSTERA_POT.h }, // monstera pot
      { x: 117, y: 240, w: 58, h: 230 }, // monstera leaves (bounding box)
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
