// agoraWestWall.test.js — Agora West Wall v1.1 (`sq-agora-west-wall-v1.1`).
//
// The v1 kit stacked the window ABOVE the door. The user sent a
// close-up (`image-276f9408.png`) and corrected it: in the picture
// the door and the window are SIDE BY SIDE — the door on the left
// (west), the window on the right (east) at the same height as the
// door's upper part. The window is NOT above the door. v1.1 moves
// the window east of the door, makes the door tall and narrow with
// vertical planks and a brass knob on its right side at middle
// height, keeps the wreath with its red bow, and puts the monstera
// on the floor below the window. The teal couch with the orange
// plaid blanket sits below (south of) the door, like the close-up.
// All inside the west wall band (x < 200), clear of the wainscot,
// the stairs and the floor. The door stays decorative: visual
// only, no zone, no solid, no interact, exactly as before. The
// north wall, the bar and Milo are unchanged.
//
// The module reads globalThis.localStorage (guarded) — tests install
// the same Map-backed stub the bread-shop tests use.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  AGORA_WEST_WALL_MARKER,
  AGORA_WEST_WALL_V11_MARKER,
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
const STAIRS = { x: 215, y: 500, w: 70, h: 110 };
const COUCH = { x: 240, y: 340, w: 200, h: 60 };
// The v1 layout, for "no longer stacked" assertions.
const V1_DOOR = { x: 55, y: 215, w: 90, h: 130 };
const V1_WINDOW = { x: 35, y: 45, w: 130, h: 120 };
// The v1.1 layout.
const DOOR = { x: 10, y: 30, w: 75, h: 300 };
const WINDOW = { x: 95, y: 30, w: 75, h: 160 };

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
  it('carries the v1.1 kit marker', () => {
    expect(AGORA_WEST_WALL_V11_MARKER).toBe('sq-agora-west-wall-v1.1');
  });

  it('keeps the v1 marker so a v1 grep still matches', () => {
    expect(AGORA_WEST_WALL_MARKER).toBe('sq-agora-west-wall-v1');
  });
});

describe('the door is tall and narrow with vertical planks', () => {
  it('the door body is 75x300 — tall and narrow, like the close-up', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const door = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === DOOR.x && c.args[1] === DOOR.y && c.args[2] === DOOR.w && c.args[3] === DOOR.h,
    );
    expect(door, 'door body (10, 30, 75, 300) in #7a4a28').toBeDefined();
    // Four times as tall as it is wide, narrower and taller than
    // the v1 door (90x130) — it reads as a tall plank door.
    expect(DOOR.h / DOOR.w).toBe(4);
    expect(DOOR.w).toBeLessThan(V1_DOOR.w);
    expect(DOOR.h).toBeGreaterThan(V1_DOOR.h);
  });

  it('the old short wide door is gone', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const old = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === V1_DOOR.x && c.args[1] === V1_DOOR.y
        && c.args[2] === V1_DOOR.w && c.args[3] === V1_DOOR.h,
    );
    expect(old, 'old door (55, 215, 90, 130) must not be painted').toBeUndefined();
  });

  it('vertical plank lines run the height of the door, plus a mid rail', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const planks = gfx.calls.filter(
      (c) => c.method === 'lineBetween' && c.args[0] === c.args[2]
        && c.args[0] >= DOOR.x && c.args[0] <= DOOR.x + DOOR.w
        && c.args[1] === 40 && c.args[3] === 320,
    );
    expect(planks.length, 'four vertical plank lines').toBeGreaterThanOrEqual(4);
    // The mid rail: a horizontal line across the door at y=185.
    const rail = gfx.calls.find(
      (c) => c.method === 'lineBetween' && c.args[0] === 17 && c.args[1] === 185
        && c.args[2] === 78 && c.args[3] === 185,
    );
    expect(rail, 'mid rail across the door at y=185').toBeDefined();
  });

  it('the brass knob is on the door’s right side at middle height', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const knob = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xfbbf24 && c.args[0] === 78 && c.args[1] === 180,
    );
    expect(knob, 'brass knob at (78, 180)').toBeDefined();
    // Right side of the door (door centre x=47) and at its middle
    // height (door y 30..330, middle 180), like the close-up.
    expect(78).toBeGreaterThan(DOOR.x + DOOR.w / 2);
    expect(180).toBe(DOOR.y + DOOR.h / 2);
  });
});

describe('the window is side by side with the door — not above it', () => {
  it('the window is east of the door and their heights overlap', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const win = fillRects(gfx, 0xfdf3d8).find(
      (c) => c.args[0] === WINDOW.x && c.args[1] === WINDOW.y && c.args[2] === WINDOW.w && c.args[3] === WINDOW.h,
    );
    expect(win, 'window frame (95, 30, 75, 160) in #fdf3d8').toBeDefined();
    // Side by side: the window starts east of where the door ends.
    expect(WINDOW.x).toBeGreaterThan(DOOR.x + DOOR.w);
    // Same height as the door's upper part: tops aligned, and the
    // window's vertical centre sits inside the door's y-range.
    expect(WINDOW.y).toBe(DOOR.y);
    const winCentreY = WINDOW.y + WINDOW.h / 2;
    expect(winCentreY).toBeGreaterThanOrEqual(DOOR.y);
    expect(winCentreY).toBeLessThanOrEqual(DOOR.y + DOOR.h);
    // The window is NOT above the door: its bottom is far above
    // the door's bottom, and the two overlap vertically.
    expect(WINDOW.y + WINDOW.h).toBeLessThan(DOOR.y + DOOR.h);
    expect(WINDOW.y).toBeLessThan(DOOR.y + DOOR.h);
  });

  it('the old stacked window above the door is gone', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const old = fillRects(gfx, 0xfdf3d8).find(
      (c) => c.args[0] === V1_WINDOW.x && c.args[1] === V1_WINDOW.y
        && c.args[2] === V1_WINDOW.w && c.args[3] === V1_WINDOW.h,
    );
    expect(old, 'old window (35, 45, 130, 120) must not be painted').toBeUndefined();
  });

  it('the window is framed with sky glass and mullions', () => {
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
  });

  it('one small plant sits on the window sill', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const sill = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === 90 && c.args[1] === 190 && c.args[2] === 85 && c.args[3] === 10,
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
  });
});

describe('the wreath has a real red bow', () => {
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
    // The knot: a red circle at (47, 142), at the bottom centre
    // of the wreath ring (centre 47, 120, r 20).
    const knot = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xdc2626 && c.args[0] === 47 && c.args[1] === 142,
    );
    expect(knot, 'bow knot circle at (47, 142)').toBeDefined();
  });

  it('the old bow knot and wreath positions are gone', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const oldKnot = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xdc2626 && c.args[0] === 100 && c.args[1] === 272,
    );
    expect(oldKnot, 'old bow knot at (100, 272) must not be painted').toBeUndefined();
    const oldWreath = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x166534 && c.args[0] === 100 && c.args[1] === 252,
    );
    expect(oldWreath, 'old wreath at (100, 252) must not be painted').toBeUndefined();
  });

  it('the wreath ring is on the door’s upper part', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const wreath = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x166534 && c.args[0] === 47 && c.args[1] === 120,
    );
    expect(wreath, 'wreath green circle at (47, 120)').toBeDefined();
  });
});

describe('the monstera stands on the floor below the window', () => {
  it('a terracotta pot sits below the window, clear of the wainscot', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const pot = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === 125 && c.args[1] === 470 && c.args[2] === 40 && c.args[3] === 32,
    );
    expect(pot, 'monstera pot (125, 470, 40, 32) in #d96c3f').toBeDefined();
    // Below the window (window bottom y=190) and east of the door.
    expect(470).toBeGreaterThan(WINDOW.y + WINDOW.h);
    expect(125).toBeGreaterThan(DOOR.x + DOOR.w);
  });

  it('the old monstera pot at the wall base is gone', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const old = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === 138 && c.args[1] === 590 && c.args[2] === 40 && c.args[3] === 32,
    );
    expect(old, 'old monstera pot (138, 590, 40, 32) must not be painted').toBeUndefined();
  });

  it('big green leaves rise below the window sill, inside the wall band', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // Monstera leaves only: green ellipses on the west wall
    // (centre x < 200, centre y >= 240 — the bar's plant is at
    // x ~720 and the sill plant is a circle, not an ellipse).
    const leaves = gfx.calls.filter(
      (c) => c.method === 'fillEllipse' && c.fill === 0x15803d && c.args[0] < 200 && c.args[1] >= 240,
    );
    expect(leaves.length).toBeGreaterThanOrEqual(5);
    for (const leaf of leaves) {
      const [cx, cy, w, h] = leaf.args;
      expect(cx + w / 2, 'leaf stays inside the west wall band').toBeLessThanOrEqual(WEST_WALL_WIDTH);
      expect(cx - w / 2).toBeGreaterThanOrEqual(0);
      expect(cy, 'leaf is below the window sill').toBeGreaterThanOrEqual(200);
    }
    // The tallest leaf reaches just below the window sill (y=200)
    // — the plant reads as big, like the close-up.
    const top = Math.min(...leaves.map((c) => c.args[1] - c.args[3] / 2));
    expect(top).toBeLessThanOrEqual(260);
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
  it('every west-wall decor rect ends at or before x=200', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // Door, window, sill, monstera pot: the wall items this kit owns.
    const items = [
      fillRects(gfx, 0x7a4a28).find((c) => c.args[0] === DOOR.x && c.args[1] === DOOR.y),
      fillRects(gfx, 0xfdf3d8).find((c) => c.args[0] === WINDOW.x && c.args[1] === WINDOW.y),
      fillRects(gfx, 0x7a4a28).find((c) => c.args[0] === 90 && c.args[1] === 190),
      fillRects(gfx, 0xd96c3f).find((c) => c.args[0] === 125 && c.args[1] === 470),
    ];
    for (const item of items) {
      expect(item, 'wall item is painted').toBeDefined();
      expect(item.args[0] + item.args[2]).toBeLessThanOrEqual(WEST_WALL_WIDTH);
    }
  });

  it('no wall decor touches the stairs or the floor interior', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // The wall items all end at x <= 200; the stairs start at
    // x=215 and the floor interior starts at x=200, so nothing
    // drawn for the wall can reach either.
    const wallRects = [
      { x: DOOR.x, y: DOOR.y, w: DOOR.w, h: DOOR.h }, // door
      { x: WINDOW.x, y: WINDOW.y, w: WINDOW.w, h: WINDOW.h }, // window
      { x: 90, y: 190, w: 85, h: 10 }, // sill
      { x: 125, y: 470, w: 40, h: 32 }, // monstera pot
      { x: 117, y: 240, w: 61, h: 230 }, // monstera leaves (bounding box)
    ];
    const floorInterior = { x: BOUNDARY.minX, y: BOUNDARY.minY, w: BOUNDARY.maxX - BOUNDARY.minX, h: BOUNDARY.maxY - BOUNDARY.minY };
    for (const r of wallRects) {
      expect(rectsIntersect(r, STAIRS), `wall item ${JSON.stringify(r)} touches the stairs`).toBe(false);
      expect(rectsIntersect(r, floorInterior), `wall item ${JSON.stringify(r)} overlaps the floor`).toBe(false);
    }
    void gfx;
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
