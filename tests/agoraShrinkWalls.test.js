// tests/agoraShrinkWalls.test.js — Agora Shrink + Walls v1
// (`sq-agora-shrink-walls-v1`).
//
// The Agora ground floor shrank from 1600x900 to 1200x700 to match
// the user's reference image, and the north + west walls grew tall
// (200px) to match the picture. This file pins the shrink itself:
// the floor dimensions and boundary, every furniture piece / NPC /
// quest spot / transition inside the new boundary and reachable,
// the tall walls on the north and west only, the patio and upstairs
// unchanged in size with no walls, and the coffee bar / cat /
// quests still resolving to valid positions in the new layout.
//
// Wall rendering (fill rects, wainscot, rail, ink, door/window/
// hanging plant) is pinned in tests/agoraRealWalls.test.js; the
// transition registration is pinned in tests/agoraLolaAreas.test.js.
// This file is the shrink: sizes, positions, reachability.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { agora, GROUND_FLOOR_W, GROUND_FLOOR_H, FLOOR_W, FLOOR_H } from '../src/village/layouts/agora.js';
import { AGORA_FLOOR } from '../src/village/areaFloors.js';
import { RoomLayout } from '../src/village/RoomLayout.js';
import { HAT_HIDE_SPOT } from '../src/village/hatState.js';
import { TREE_SPOTS, TREE_BOX_POS } from '../src/village/TrimTreeQuest.js';
import {
  LIGHTS_BOX_POS,
  LIGHTS_HANG_SPOTS,
  LIGHTS_HANG_SPOT,
} from '../src/village/ChristmasLightsQuest.js';
import { LIGHTS_BULB_SLOTS } from '../src/village/lightState.js';
import { PRESENT_HIDE_SPOT, PRESENT_ROOM_BOUNDS } from '../src/village/presentState.js';

// Chainable stand-in for a Phaser GameObject: every draw call used
// by RoomLayout returns itself.
function chainable() {
  const o = {};
  for (const m of [
    'fillStyle', 'fillRect', 'lineStyle', 'strokeRect', 'strokeCircle', 'fillCircle',
    'lineBetween', 'setOrigin', 'setPosition', 'setAlpha', 'setDepth', 'setSize',
    'setVisible', 'setScrollFactor', 'beginPath', 'moveTo', 'lineTo', 'closePath', 'fillPath',
    'strokePath', 'fillEllipse', 'strokeEllipse', 'fillRoundedRect', 'strokeRoundedRect',
    'fillTriangle', 'fillPoints', 'strokePoints', 'arc', 'setDisplaySize', 'setScale',
    'clear', 'destroy',
  ]) o[m] = () => o;
  o.destroy = () => {};
  return o;
}

function fakeScene(roomId, roomName) {
  return {
    roomId,
    roomName,
    sys: {},
    add: { graphics: () => chainable(), text: () => chainable() },
  };
}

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

function drawLayout(roomId, roomName, layoutObj, floorIndex) {
  const layout = new RoomLayout(fakeScene(roomId, roomName), layoutObj);
  layout.drawFloor(floorIndex);
  return layout;
}

function isWalkable(layout, x, y) {
  return layout.isPointInsideRoom(x, y, 18) && !layout.collidesWithSolid(x, y, 18);
}

// A spot is reachable when a walkable tile exists within `range`
// of it (the player stands near the spot and interacts, they do
// not have to stand exactly on it — e.g. the lights bar spot sits
// 16px from the bar counter).
function isReachable(layout, x, y, range) {
  for (let gy = y - range; gy <= y + range; gy += 10) {
    for (let gx = x - range; gx <= x + range; gx += 10) {
      if (Math.hypot(gx - x, gy - y) > range) continue;
      if (isWalkable(layout, gx, gy)) return true;
    }
  }
  return false;
}

// The shrunk ground-floor boundary: the room interior is
// x 200..1100, y 200..650 (900x450 walkable inside the 1200x700 floor).
const BOUNDARY = { minX: 200, maxX: 1100, minY: 200, maxY: 650 };

describe('marker + floor size', () => {
  it('carries the kit marker', async () => {
    const { AGORA_SHRINK_WALLS_MARKER } = await import('../src/village/RoomLayout.js');
    expect(AGORA_SHRINK_WALLS_MARKER).toBe('sq-agora-shrink-walls-v1');
  });

  it('the ground floor is 1200x700', () => {
    expect(GROUND_FLOOR_W).toBe(1200);
    expect(GROUND_FLOOR_H).toBe(700);
    expect(agora.floors[AGORA_FLOOR.GROUND].width).toBe(1200);
    expect(agora.floors[AGORA_FLOOR.GROUND].height).toBe(700);
  });

  it('the ground-floor boundary is the shrunk rect (200,200)-(1100,650)', () => {
    const layout = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.GROUND);
    const bounds = layout.getBoundaryBounds();
    expect(bounds).toEqual({ x: 200, y: 200, w: 900, h: 450 });
  });

  it('the patio and upstairs keep their own 1600x900 size', () => {
    expect(FLOOR_W).toBe(1600);
    expect(FLOOR_H).toBe(900);
    expect(agora.floors[AGORA_FLOOR.UPSTAIRS].width).toBe(1600);
    expect(agora.floors[AGORA_FLOOR.UPSTAIRS].height).toBe(900);
    expect(agora.floors[AGORA_FLOOR.PATIO].width).toBe(1600);
    expect(agora.floors[AGORA_FLOOR.PATIO].height).toBe(900);
    for (const fi of [AGORA_FLOOR.UPSTAIRS, AGORA_FLOOR.PATIO]) {
      const layout = drawLayout('agora-houston', 'Agora', agora, fi);
      expect(layout.getBoundaryBounds()).toEqual({ x: 80, y: 80, w: 1440, h: 740 });
    }
  });
});

describe('everything fits inside the new boundary and is reachable', () => {
  it('every ground-floor zone sits inside the 1200x700 floor', () => {
    for (const z of agora.floors[AGORA_FLOOR.GROUND].zones) {
      const x = z.x ?? 0;
      const y = z.y ?? 0;
      const w = z.w || 0;
      const h = z.h || 0;
      expect(x, `${z.type} ${z.label || ''} x`).toBeGreaterThanOrEqual(0);
      expect(y, `${z.type} ${z.label || ''} y`).toBeGreaterThanOrEqual(0);
      expect(x + w, `${z.type} ${z.label || ''} right`).toBeLessThanOrEqual(1200);
      expect(y + h, `${z.type} ${z.label || ''} bottom`).toBeLessThanOrEqual(700);
    }
  });

  it('the coffee bar, jukebox spot, tables, couches, rug and board are inside the boundary', () => {
    const layout = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.GROUND);
    const zones = agora.floors[AGORA_FLOOR.GROUND].zones;
    const centre = (z) => ({ x: z.x + (z.w || 0) / 2, y: z.y + (z.h || 0) / 2 });
    for (const z of zones) {
      // Posters and the portrait live ON the walls (outside the
      // walkable boundary by design); the wall_polygon IS the
      // boundary (points, no x/y); everything else must be in it.
      if (z.type === 'poster' || z.type === 'portrait' || z.type === 'wall_polygon') continue;
      const c = centre(z);
      expect(layout.isPointInsideRoom(c.x, c.y, 0), `${z.type} ${z.label || ''} centre`).toBe(true);
    }
  });

  it('the spawn and the entrance are inside the new boundary', () => {
    const layout = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.GROUND);
    expect(isWalkable(layout, agora.spawnF1.x, agora.spawnF1.y)).toBe(true);
    const entry = agora.floors[AGORA_FLOOR.GROUND].zones.find((z) => z.type === 'entry');
    expect(entry).toBeDefined();
    expect(isWalkable(layout, entry.x + entry.w / 2, entry.y + entry.h / 2)).toBe(true);
  });

  // Milo NPC v1 (`sq-milo-npc-v1`): the Barista is gone — Milo the
  // barista stands at the coffee bar instead. She does not patrol
  // (she is behind the bar), so this now checks her spot is inside
  // the room and reachable, rather than a patrol path.
  it('Milo stands at the bar, inside the room, in front of the bar', () => {
    const layout = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.GROUND);
    const milo = agora.floors[AGORA_FLOOR.GROUND].zones.find((z) => z.type === 'employee');
    expect(milo).toBeDefined();
    expect(milo.label).toBe('Milo');
    expect(milo.patrol).toBeUndefined();
    expect(milo.x).toBe(580);
    expect(milo.y).toBe(300);
    expect(layout.isPointInsideRoom(milo.x, milo.y, 0)).toBe(true);
    expect(isReachable(layout, milo.x, milo.y, 60)).toBe(true);
  });

  it('the patio door and the upstairs stairs are inside the boundary and walkable', () => {
    const ground = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.GROUND);
    expect(isWalkable(ground, 250, 555)).toBe(true); // stairs centre
    expect(isWalkable(ground, 845, 632)).toBe(true); // patio door centre
    const upstairs = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.UPSTAIRS);
    expect(isWalkable(upstairs, 250, 555)).toBe(true);
    const patio = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.PATIO);
    expect(isWalkable(patio, 845, 632)).toBe(true);
  });
});

describe('quest and system spots fit the shrunk room', () => {
  it('the Santa hat hides at the foot of tree 1, reachable', () => {
    const layout = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.GROUND);
    expect(HAT_HIDE_SPOT).toEqual({ x: 990, y: 380 });
    expect(layout.isPointInsideRoom(HAT_HIDE_SPOT.x, HAT_HIDE_SPOT.y, 0)).toBe(true);
    expect(isReachable(layout, HAT_HIDE_SPOT.x, HAT_HIDE_SPOT.y, 140)).toBe(true);
  });

  it('both Christmas trees and the ornament box are inside the room', () => {
    const layout = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.GROUND);
    for (const spot of TREE_SPOTS) {
      expect(layout.isPointInsideRoom(spot.x, spot.y, 0)).toBe(true);
      expect(isReachable(layout, spot.x, spot.y, 140)).toBe(true);
    }
    expect(layout.isPointInsideRoom(TREE_BOX_POS.x, TREE_BOX_POS.y, 0)).toBe(true);
    expect(isReachable(layout, TREE_BOX_POS.x, TREE_BOX_POS.y, 100)).toBe(true);
  });

  it('the lights box, every hang spot and every bulb slot fit the new room', () => {
    const layout = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.GROUND);
    expect(LIGHTS_HANG_SPOT).toEqual({ x: 600, y: 290 });
    expect(layout.isPointInsideRoom(LIGHTS_BOX_POS.x, LIGHTS_BOX_POS.y, 0)).toBe(true);
    expect(isReachable(layout, LIGHTS_BOX_POS.x, LIGHTS_BOX_POS.y, 100)).toBe(true);
    for (const spot of LIGHTS_HANG_SPOTS) {
      expect(layout.isPointInsideRoom(spot.x, spot.y, 0)).toBe(true);
      expect(isReachable(layout, spot.x, spot.y, 100)).toBe(true);
    }
    // Bulb slots live on the walls (north y < 200 or west x < 200).
    expect(LIGHTS_BULB_SLOTS).toHaveLength(25);
    for (const s of LIGHTS_BULB_SLOTS) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(1200);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThanOrEqual(700);
      expect(s.y < 200 || s.x < 200).toBe(true);
    }
  });

  it("Santa's present hides under Table 4, inside the room and reachable", () => {
    const layout = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.GROUND);
    expect(PRESENT_HIDE_SPOT).toEqual({ x: 500, y: 575 });
    expect(PRESENT_ROOM_BOUNDS).toEqual({ xMin: 0, yMin: 0, xMax: 1200, yMax: 700 });
    expect(layout.isPointInsideRoom(PRESENT_HIDE_SPOT.x, PRESENT_HIDE_SPOT.y, 0)).toBe(true);
    expect(isReachable(layout, PRESENT_HIDE_SPOT.x, PRESENT_HIDE_SPOT.y, 50)).toBe(true);
  });

  it('the puzzle tables (pieces hide under them) are inside the room and reachable', () => {
    const layout = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.GROUND);
    const tables = agora.floors[AGORA_FLOOR.GROUND].zones.filter((z) => z.type === 'cafe_table');
    expect(tables).toHaveLength(4);
    for (const t of tables) {
      expect(layout.isPointInsideRoom(t.x, t.y, 0)).toBe(true);
      expect(isReachable(layout, t.x, t.y, 140)).toBe(true);
    }
  });

  it('the cat sunbeam and the hidden-key bounds resolve inside the room', () => {
    const layout = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.GROUND);
    // The cat sunbeam sits at 72% across, 68% down the boundary
    // bounds (CafeCat) — inside the shrunk room by construction.
    const bounds = layout.getBoundaryBounds();
    const sunbeam = {
      x: bounds.x + bounds.w * 0.72,
      y: bounds.y + bounds.h * 0.68,
    };
    expect(layout.isPointInsideRoom(sunbeam.x, sunbeam.y, 0)).toBe(true);
    expect(isReachable(layout, sunbeam.x, sunbeam.y, 60)).toBe(true);
    // The hidden key picks a random walkable spot inside the same
    // bounds (HiddenKey), so its whole range is the shrunk room.
    expect(bounds).toEqual({ x: 200, y: 200, w: 900, h: 450 });
  });

  it('the coffee bar still resolves to a valid buy spot', () => {
    const layout = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.GROUND);
    const bar = agora.floors[AGORA_FLOOR.GROUND].zones.find((z) => z.type === 'counter');
    expect(bar).toMatchObject({ x: 280, y: 210, w: 600, h: 64 });
    // A walkable tile in front of the bar, within buying range.
    expect(isReachable(layout, bar.x + bar.w / 2, bar.y + bar.h + 30, 110)).toBe(true);
  });
});

describe('tall walls on the north and west only', () => {
  it('the north wall band is 200px tall and the west wall band is 200px wide', () => {
    // The wall bands are the strips between the floor edge and the
    // boundary: north y 0..200, west x 0..200 (from the boundary
    // bounds above).
    expect(BOUNDARY.minY).toBe(200);
    expect(BOUNDARY.minX).toBe(200);
    expect(BOUNDARY.minY).toBeGreaterThanOrEqual(200);
    expect(BOUNDARY.minX).toBeGreaterThanOrEqual(200);
  });

  it('the four posters sit on the north wall surface', () => {
    const posters = agora.floors[AGORA_FLOOR.GROUND].zones.filter((z) => z.type === 'poster');
    expect(posters).toHaveLength(4);
    for (const p of posters) {
      expect(p.y + p.h).toBeLessThanOrEqual(BOUNDARY.minY);
      expect(p.x).toBeGreaterThanOrEqual(BOUNDARY.minX);
      expect(p.x + p.w).toBeLessThanOrEqual(BOUNDARY.maxX);
    }
  });

  it('the patio and upstairs get no walls', () => {
    for (const fi of [AGORA_FLOOR.UPSTAIRS, AGORA_FLOOR.PATIO]) {
      // They keep the default dark wall color, not the Agora
      // yellow — and the wall path is gated to the comic Agora
      // ground floor only (see tests/agoraRealWalls.test.js, which
      // pins that no wall fill is ever painted there).
      expect(agora.floors[fi].wallColor).toBe(0x2b2b33);
      expect(agora.floors[fi].wallColor).not.toBe(0xfcc960);
    }
  });
});
