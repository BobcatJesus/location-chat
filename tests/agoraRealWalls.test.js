// agoraRealWalls.test.js — Agora Shrink + Walls v1 (`sq-agora-shrink-walls-v1`).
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
// The module reads globalThis.localStorage (guarded) — tests install
// the same Map-backed stub the bread-shop tests use.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  AGORA_SHRINK_WALLS_MARKER,
  AGORA_WALL_WAINSCOT,
  AGORA_WALL_WAINSCOT_RAIL,
  RoomLayout,
} from '../src/village/RoomLayout.js';
import { agora } from '../src/village/layouts/agora.js';
import { bar } from '../src/village/layouts/bar.js';

// The shrunk Agora ground-floor boundary (AGORA_BOUNDARY in
// layouts/agora.js): the room interior is x 200..1100, y 200..650
// (a 900x450 walkable area inside the 1200x700 floor). The north
// wall band is the strip above it (y 0..200, 200px tall) and the
// west wall band is the strip left of it (x 0..200, 200px wide,
// full height so the north-west corner meets).
const BOUNDARY = { minX: 200, maxX: 1100, minY: 200, maxY: 650 };
const WALL_YELLOW = 0xfcc960;
const WALL_BAND = 22; // wainscot height/depth in px along the base edge
const NORTH_WALL_HEIGHT = 200;
const WEST_WALL_WIDTH = 200;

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

function lineBetweens(gfx, width, color) {
  return gfx.calls.filter(
    (c) => c.method === 'lineBetween' && c.line && c.line.width === width && c.line.color === color,
  );
}

describe('marker + wall color source', () => {
  it('carries the kit marker', () => {
    expect(AGORA_SHRINK_WALLS_MARKER).toBe('sq-agora-shrink-walls-v1');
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
    const north = fillRects(gfx, WALL_YELLOW).find(
      (c) => c.args[0] === BOUNDARY.minX && c.args[1] === 0
        && c.args[2] === BOUNDARY.maxX - BOUNDARY.minX && c.args[3] === NORTH_WALL_HEIGHT,
    );
    expect(north, 'north wall fill (x 200, y 0, w 900, h 200) in #fcc960').toBeDefined();
  });

  it('paints the west wall with the layout wall yellow left of the room', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const west = fillRects(gfx, WALL_YELLOW).find(
      (c) => c.args[0] === 0 && c.args[1] === 0
        && c.args[2] === WEST_WALL_WIDTH && c.args[3] === BOUNDARY.maxY,
    );
    expect(west, 'west wall fill (x 0, y 0, w 200, h 650) in #fcc960').toBeDefined();
  });

  it('the walls meet at the north-west corner — no dimmed notch', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // The union of the two yellow wall rects covers the top strip
    // (x 0..1100, y 0..200) and the left strip (x 0..200, y 200..650):
    // every point of the corner square (0..200, 0..200) is inside one.
    const yellow = fillRects(gfx, WALL_YELLOW);
    for (const [x, y] of [[0, 0], [100, 100], [199, 199], [500, 100], [100, 400]]) {
      const covered = yellow.some(
        (c) => x >= c.args[0] && x < c.args[0] + c.args[2]
          && y >= c.args[1] && y < c.args[1] + c.args[3],
      );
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
  });

  it('no wainscot fill ever touches the south or east sides', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    for (const c of fillRects(gfx, AGORA_WALL_WAINSCOT)) {
      const [x, y, w, h] = c.args;
      expect(x + w).toBeLessThanOrEqual(BOUNDARY.maxX);
      expect(y + h).toBeLessThanOrEqual(BOUNDARY.maxY);
    }
  });
});

describe('wainscot, rail and ink outline', () => {
  it('a wood wainscot runs along the base edge of each wall', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(AGORA_WALL_WAINSCOT).toBe(0x9c6b30);
    const north = fillRects(gfx, AGORA_WALL_WAINSCOT).find(
      (c) => c.args[0] === BOUNDARY.minX && c.args[1] === BOUNDARY.minY - WALL_BAND
        && c.args[2] === BOUNDARY.maxX - BOUNDARY.minX && c.args[3] === WALL_BAND,
    );
    expect(north, 'north wainscot (x 200, y 178, w 900, h 22)').toBeDefined();
    const west = fillRects(gfx, AGORA_WALL_WAINSCOT).find(
      (c) => c.args[0] === BOUNDARY.minX - WALL_BAND && c.args[1] === 0
        && c.args[2] === WALL_BAND && c.args[3] === BOUNDARY.maxY,
    );
    expect(west, 'west wainscot (x 178, y 0, w 22, h 650)').toBeDefined();
  });

  it('a dark rail sits above the wainscot on each wall', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    expect(AGORA_WALL_WAINSCOT_RAIL).toBe(0x6b4423);
    const north = fillRects(gfx, AGORA_WALL_WAINSCOT_RAIL).find(
      (c) => c.args[0] === BOUNDARY.minX && c.args[1] === BOUNDARY.minY - WALL_BAND - 3
        && c.args[2] === BOUNDARY.maxX - BOUNDARY.minX && c.args[3] === 3,
    );
    expect(north, 'north rail (y 175, h 3)').toBeDefined();
    const west = fillRects(gfx, AGORA_WALL_WAINSCOT_RAIL).find(
      (c) => c.args[0] === BOUNDARY.minX - WALL_BAND - 3 && c.args[1] === 0
        && c.args[2] === 3 && c.args[3] === BOUNDARY.maxY,
    );
    expect(west, 'west rail (x 175, w 3)').toBeDefined();
  });

  it('an ink outline runs where each wall meets the floor', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const ink = 0x2b2118;
    const north = lineBetweens(gfx, 3, ink).find(
      (c) => c.args[0] === BOUNDARY.minX && c.args[1] === BOUNDARY.minY
        && c.args[2] === BOUNDARY.maxX && c.args[3] === BOUNDARY.minY,
    );
    expect(north, 'ink line along the north wall base (y=200)').toBeDefined();
    const west = lineBetweens(gfx, 3, ink).find(
      (c) => c.args[0] === BOUNDARY.minX && c.args[1] === 0
        && c.args[2] === BOUNDARY.minX && c.args[3] === BOUNDARY.maxY,
    );
    expect(west, 'ink line along the west wall base (x=200)').toBeDefined();
  });
});

describe('wall content sits ON the walls', () => {
  it('the door with its wreath is painted on the west wall', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // Door body (x 10..85, y 30..330) in warm brown, fully on
    // the west wall (x < 200), clear of the wainscot (x 178..200).
    // Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`): the
    // door stands UPRIGHT on the wall face again — tall and
    // narrow, with vertical planks and the wreath on its upper
    // part. This supersedes the v1.2 rotation (a horizontal door,
    // 166x80, lying flat to face the viewer).
    const door = fillRects(gfx, 0x7a4a28).find(
      (c) => c.args[0] === 10 && c.args[1] === 30 && c.args[2] === 75 && c.args[3] === 300,
    );
    expect(door, 'door body (10, 30, 75, 300) in #7a4a28').toBeDefined();
    // Wreath: green ring on the door (centre 47, 120).
    const wreath = gfx.calls.find(
      (c) => c.method === 'fillCircle' && c.fill === 0x166534 && c.args[0] === 47 && c.args[1] === 120,
    );
    expect(wreath, 'wreath green circle at (47, 120)').toBeDefined();
  });

  it('the window with plants on the sill is painted on the west wall', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // Window frame (x 95..170, y 30..190) in cream, fully on the
    // west wall (x < 200). Agora 3/4 Perspective v1
    // (`sq-agora-perspective-34-v1`): the window stands upright
    // east of the door, side by side with it — not above it and
    // not rotated flat. This supersedes the v1.2 rotation (a
    // horizontal window, 166x90).
    const win = fillRects(gfx, 0xfdf3d8).find(
      (c) => c.args[0] === 95 && c.args[1] === 30 && c.args[2] === 75 && c.args[3] === 160,
    );
    expect(win, 'window frame (95, 30, 75, 160) in #fdf3d8').toBeDefined();
    // Sill plant: one small green plant on the sill (y ~176).
    const pots = gfx.calls.filter(
      (c) => c.method === 'fillCircle' && c.fill === 0x15803d && c.args[1] === 176,
    );
    expect(pots.length).toBeGreaterThanOrEqual(1);
  });

  it('the hanging plant is painted on the north wall', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // Pot (x 905..955, y 12..34) in terracotta, fully on the north
    // wall (y < 200), above the OPEN poster (y 85..115) so they
    // never touch.
    const pot = fillRects(gfx, 0xd96c3f).find(
      (c) => c.args[0] === 905 && c.args[1] === 12 && c.args[2] === 50 && c.args[3] === 22,
    );
    expect(pot, 'hanging-plant pot (905, 12, 50, 22) in #d96c3f').toBeDefined();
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
    expect(fillRects(gfx, AGORA_WALL_WAINSCOT)).toHaveLength(0);
    const grass = fillRects(gfx, 0x8bd77a).find(
      (c) => c.args[0] === 0 && c.args[1] === 0 && c.args[2] === 1600 && c.args[3] === 900,
    );
    expect(grass, 'grass base fillRect (0, 0, 1600, 900) in #8bd77a').toBeDefined();
  });

  it('the upstairs gets no wall fill', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 1);
    expect(fillRects(gfx, WALL_YELLOW)).toHaveLength(0);
    expect(fillRects(gfx, AGORA_WALL_WAINSCOT)).toHaveLength(0);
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
    expect(fillRects(gfx, AGORA_WALL_WAINSCOT)).toHaveLength(0);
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
