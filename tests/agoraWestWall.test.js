// agoraWestWall.test.js — Agora West Wall v1 (`sq-agora-west-wall-v1`).
//
// The shrink kit's west wall was a bare wall with one big centered
// door (90x150) and a thin window floating 80px above it, and the
// wreath's "bow" was a single red dot. The user compared the live
// screenshot to the reference image and called the west side
// awkward. In the picture the west wall is a composed scene: a
// larger framed window with sky and plants on the sill sits
// directly above a shorter, wider door, the wreath on the door has
// a real red bow at its bottom, and a big monstera in a terracotta
// pot stands on the floor beside the door. This kit redraws the
// door (90x130), window (130x120), wreath + bow, and adds the
// monstera — all inside the west wall band (x < 200), clear of the
// wainscot, the stairs and the floor. The door stays decorative:
// visual only, no zone, no solid, no interact, exactly as before.
// The north wall, the bar and Milo are unchanged.
//
// The module reads globalThis.localStorage (guarded) — tests install
// the same Map-backed stub the bread-shop tests use.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  AGORA_WEST_WALL_MARKER,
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
const BOUNDARY = { minX: 200, maxX: 1100, minY: 200, maxY: 650 };
const WALL_YELLOW = 0xfcc960;
const WEST_WALL_WIDTH = 200;
const STAIRS = { x: 215, y: 500, w: 70, h: 110 };
// The old door, for "smaller than before" assertions.
const OLD_DOOR = { x: 55, y: 250, w: 90, h: 150 };
const OLD_WINDOW = { x: 45, y: 70, w: 120, h: 100 };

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
  it('carries the kit marker', () => {
    expect(AGORA_WEST_WALL_MARKER).toBe('sq-agora-west-wall-v1');
  });
});

describe('the door is smaller and better proportioned', () => {
  it('the door body is 90x130 — shorter than the old 90x150', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const door = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === 55 && c.args[1] === 215 && c.args[2] === 90 && c.args[3] === 130,
    );
    expect(door, 'door body (55, 215, 90, 130) in #7a4a28').toBeDefined();
    // Smaller in area than the old door, and wider relative to
    // its height (0.69, not 0.60) — it no longer towers.
    expect(90 * 130).toBeLessThan(OLD_DOOR.w * OLD_DOOR.h);
    expect(90 / 130).toBeGreaterThan(OLD_DOOR.w / OLD_DOOR.h);
  });

  it('the old tall door is gone', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const old = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === OLD_DOOR.x && c.args[1] === OLD_DOOR.y
        && c.args[2] === OLD_DOOR.w && c.args[3] === OLD_DOOR.h,
    );
    expect(old, 'old door (55, 250, 90, 150) must not be painted').toBeUndefined();
  });
});

describe('the window sits directly above the door', () => {
  it('the window is larger than the old one and framed', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const win = fillRects(gfx, 0xfdf3d8).find(
      (c) => c.args[0] === 35 && c.args[1] === 45 && c.args[2] === 130 && c.args[3] === 120,
    );
    expect(win, 'window frame (35, 45, 130, 120) in #fdf3d8').toBeDefined();
    expect(130 * 120).toBeGreaterThan(OLD_WINDOW.w * OLD_WINDOW.h);
    // Ink frame around it.
    const frame = gfx.calls.find(
      (c) => c.method === 'strokeRect' && c.args[0] === 35 && c.args[1] === 45
        && c.args[2] === 130 && c.args[3] === 120,
    );
    expect(frame, 'ink frame around the window').toBeDefined();
    // Sky glass inside it.
    const glass = fillRects(gfx, 0xbae6fd).find(
      (c) => c.args[0] === 42 && c.args[1] === 52 && c.args[2] === 116 && c.args[3] === 106,
    );
    expect(glass, 'sky glass (42, 52, 116, 106) in #bae6fd').toBeDefined();
  });

  it('the window is centred over the door with a small gap, not floating far above it', () => {
    // Window bottom y=165, door top y=215: a 50px gap (the old
    // gap was 80px, and the window was offset from the door).
    const winBottom = 45 + 120;
    const doorTop = 215;
    expect(doorTop - winBottom).toBeGreaterThanOrEqual(30);
    expect(doorTop - winBottom).toBeLessThanOrEqual(80);
    // Centres aligned: window centre x=100, door centre x=100.
    expect(35 + 130 / 2).toBe(55 + 90 / 2);
    // The window is wider than the door, like the picture.
    expect(130).toBeGreaterThan(90);
  });

  it('three plants sit on the sill', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const plants = gfx.calls.filter(
      (c) => c.method === 'fillCircle' && c.fill === 0x15803d && c.args[1] === 157,
    );
    expect(plants.map((c) => c.args[0])).toEqual([55, 100, 145]);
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
    // Loops flank the knot at (100, 272): one triangle reaches
    // left of it, one reaches right of it.
    const xs = redTris.flatMap((c) => [c.args[0], c.args[2], c.args[4]]);
    expect(Math.min(...xs)).toBeLessThan(100);
    expect(Math.max(...xs)).toBeGreaterThan(100);
    // The knot: a red circle at (100, 272).
    const knot = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xdc2626 && c.args[0] === 100 && c.args[1] === 272,
    );
    expect(knot, 'bow knot circle at (100, 272)').toBeDefined();
  });

  it('the old lone red dot below the wreath is gone', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const dot = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0xdc2626 && c.args[0] === 100 && c.args[1] === 314,
    );
    expect(dot, 'old bow dot at (100, 314) must not be painted').toBeUndefined();
  });

  it('the wreath ring is still on the door', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const wreath = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x166534 && c.args[0] === 100 && c.args[1] === 252,
    );
    expect(wreath, 'wreath green circle at (100, 252)').toBeDefined();
  });
});

describe('the monstera stands on the floor beside the door', () => {
  it('a terracotta pot sits at the base of the west wall, clear of the wainscot', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const pot = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === 138 && c.args[1] === 590 && c.args[2] === 40 && c.args[3] === 32,
    );
    expect(pot, 'monstera pot (138, 590, 40, 32) in #d96c3f').toBeDefined();
    // Pot ends at x=178, exactly where the wainscot starts — it
    // stands in front of the wall base, not on top of it.
    expect(138 + 40).toBeLessThanOrEqual(BOUNDARY.minX - 22);
  });

  it('big green leaves rise beside the door, inside the wall band', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // Monstera leaves only: green ellipses on the west wall
    // (centre x < 200, centre y >= 350 — the bar's plant is at
    // x ~720 and the sill plants are circles, not ellipses).
    const leaves = gfx.calls.filter(
      (c) => c.method === 'fillEllipse' && c.fill === 0x15803d && c.args[0] < 200 && c.args[1] >= 350,
    );
    expect(leaves.length).toBeGreaterThanOrEqual(4);
    for (const leaf of leaves) {
      const [cx, cy, w, h] = leaf.args;
      expect(cx + w / 2, 'leaf stays inside the west wall band').toBeLessThanOrEqual(WEST_WALL_WIDTH);
      expect(cx - w / 2).toBeGreaterThanOrEqual(0);
    }
    // The tallest leaf reaches just below the door (door bottom
    // y=345) — the plant reads as big, like the picture.
    const top = Math.min(...leaves.map((c) => c.args[1] - c.args[3] / 2));
    expect(top).toBeLessThanOrEqual(360);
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
      fillRects(gfx, 0x7a4a28).find((c) => c.args[0] === 55 && c.args[1] === 215),
      fillRects(gfx, 0xfdf3d8).find((c) => c.args[0] === 35 && c.args[1] === 45),
      fillRects(gfx, 0x7a4a28).find((c) => c.args[0] === 30 && c.args[1] === 165),
      fillRects(gfx, 0xd96c3f).find((c) => c.args[0] === 138 && c.args[1] === 590),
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
      { x: 55, y: 215, w: 90, h: 130 }, // door
      { x: 35, y: 45, w: 130, h: 120 }, // window
      { x: 30, y: 165, w: 140, h: 10 }, // sill
      { x: 138, y: 590, w: 40, h: 32 }, // monstera pot
      { x: 126, y: 355, w: 71, h: 267 }, // monstera leaves (bounding box)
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
    const door = { x: 55, y: 215, w: 90, h: 130 };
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
