// tests/agoraLolaAreas.test.js — Agora & Lola's new areas v1 (`sq-agora-lola-areas-v1`).
//
// The Agora gains an upstairs (reading nook + more seating) and an
// outdoor patio; Lola's Depot gains an outdoor beer garden. All
// three are extra FLOORS on the rooms' existing layouts (the
// bookstore pattern), not new rooms and not new systems.
//
// What this pins down:
//   1. PLACEMENT (the Krampus lesson). Every new walkable area,
//      transition zone, shelf, table and spawn is INSIDE its
//      floor's boundary and reachable from a walkable tile —
//      proven against the REAL RoomLayout (drawFloor with a stub
//      scene), not hardcoded guesses: the transition centres are
//      inside the boundary with margin and clear every solid, and
//      each floor's spawn sits outside its return transition zone
//      (so the player never bounces straight back).
//   2. TRANSITIONS. The stairs/door zones register as floor
//      transitions (checkEscalator) with the right toFloor, the
//      pairs share coordinates, and each new floor's only exit is
//      back to the ground floor — the upstairs is only reachable
//      via the stairs, never by walking through a wall.
//   3. THE GROUND-FLOOR GATE. The six Agora ground-floor systems
//      (puzzle, tree, lights, hat, present, key) are disabled off
//      the ground floor, so none of them leak onto the patio or
//      upstairs. The cat is NOT gated — she may be on any Agora
//      floor — but there is exactly ONE of her (Agora Cat Single
//      Instance v1, `sq-agora-cat-single-v1`, see
//      tests/agoraCatSingle.test.js). A ground-floor gate
//      (`sq-agora-cat-ground-floor-v1`) was built and reverted.
//   4. THE SNOWFALL GATE. A patio/beer-garden floor is outdoors
//      for snow even though the room is indoors; the gate is
//      re-evaluated on floor switches (refresh()).
//   5. EXISTING CONTENT UNCHANGED. The ground floors keep every
//      zone they had (coffee bar, jukebox, notice board, tables,
//      entrance, spawn), and the new floors carry no bar, no
//      jukebox, no notice board and no NPC.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  AGORA_LOLA_AREAS_MARKER,
  AGORA_FLOOR,
  LOLAS_FLOOR,
  isOutdoorFloor,
  isGroundFloor,
  isSceneOnGroundFloor,
} from '../src/village/areaFloors.js';
import { agora } from '../src/village/layouts/agora.js';
import { bar } from '../src/village/layouts/bar.js';
import { RoomLayout } from '../src/village/RoomLayout.js';
import {
  SNOWFALL_MARKER_V1,
  SnowfallMode,
  isSnowOutdoorForScene,
  shouldSnow,
} from '../src/village/snowfall.js';
import { PuzzleQuest } from '../src/village/PuzzleQuest.js';
import { TrimTreeQuest } from '../src/village/TrimTreeQuest.js';
import { ChristmasLightsQuest } from '../src/village/ChristmasLightsQuest.js';
import { SantaHatSystem } from '../src/village/SantaHatSystem.js';
import { SantasPresentSystem } from '../src/village/SantasPresentSystem.js';
import { HiddenKey } from '../src/village/HiddenKey.js';
import { CafeCat } from '../src/village/CafeCat.js';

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

// localStorage does not exist in the node test env; install a tiny
// stub so no module in the import chain can see a missing one
// (comicStyle reads the reskin flag).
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

// A point is walkable on the drawn floor when it is inside the
// boundary with the 18px movement margin and clear of every solid
// (the real RoomLayout rules, after drawFloor populated them).
function isWalkable(layout, x, y) {
  return layout.isPointInsideRoom(x, y, 18) && !layout.collidesWithSolid(x, y, 18);
}

function drawLayout(roomId, roomName, layoutObj, floorIndex) {
  const layout = new RoomLayout(fakeScene(roomId, roomName), layoutObj);
  layout.drawFloor(floorIndex);
  return layout;
}

function zoneIn(layoutObj, floorIndex, type, label) {
  return (layoutObj.floors[floorIndex]?.zones || []).find(
    (z) => z.type === type && (!label || z.label === label),
  );
}

describe('areaFloors pure helpers', () => {
  it('the marker is the kit marker', () => {
    expect(AGORA_LOLA_AREAS_MARKER).toBe('sq-agora-lola-areas-v1');
    expect(SNOWFALL_MARKER_V1).toBe('sq-snowfall-v1');
  });

  it('floor indices are ground 0, upstairs 1, patio 2 / beer garden 1', () => {
    expect(AGORA_FLOOR).toEqual({ GROUND: 0, UPSTAIRS: 1, PATIO: 2 });
    expect(LOLAS_FLOOR).toEqual({ GROUND: 0, BEER_GARDEN: 1 });
  });

  it('isOutdoorFloor reads the layout floor flag', () => {
    expect(isOutdoorFloor(agora, AGORA_FLOOR.GROUND)).toBe(false);
    expect(isOutdoorFloor(agora, AGORA_FLOOR.UPSTAIRS)).toBe(false);
    expect(isOutdoorFloor(agora, AGORA_FLOOR.PATIO)).toBe(true);
    expect(isOutdoorFloor(bar, LOLAS_FLOOR.GROUND)).toBe(false);
    expect(isOutdoorFloor(bar, LOLAS_FLOOR.BEER_GARDEN)).toBe(true);
    expect(isOutdoorFloor(undefined, 0)).toBe(false);
    expect(isOutdoorFloor(agora, 99)).toBe(false);
  });

  it('isGroundFloor treats 0 and undefined as ground', () => {
    expect(isGroundFloor(0)).toBe(true);
    expect(isGroundFloor(undefined)).toBe(true);
    expect(isGroundFloor(1)).toBe(false);
    expect(isGroundFloor(2)).toBe(false);
    expect(isSceneOnGroundFloor({ currentFloor: 0 })).toBe(true);
    expect(isSceneOnGroundFloor({ currentFloor: 1 })).toBe(false);
    expect(isSceneOnGroundFloor({ currentFloor: 2 })).toBe(false);
    expect(isSceneOnGroundFloor({})).toBe(true);
    expect(isSceneOnGroundFloor(null)).toBe(true);
  });
});

describe('layout structure', () => {
  it('Agora has three floors: ground, upstairs, patio (outdoor)', () => {
    expect(agora.floors.map((f) => f.id)).toEqual(['ground', 'upstairs', 'patio']);
    expect(agora.floors.map((f) => f.name)).toEqual(['Ground Floor', 'Upstairs', 'Patio']);
    expect(agora.floors[AGORA_FLOOR.PATIO].outdoor).toBe(true);
    expect(agora.floors[AGORA_FLOOR.UPSTAIRS].outdoor).not.toBe(true);
    expect(agora.floors[AGORA_FLOOR.GROUND].outdoor).not.toBe(true);
  });

  it("Lola's has two floors: ground, beer garden (outdoor)", () => {
    expect(bar.floors.map((f) => f.id)).toEqual(['ground', 'beer-garden']);
    expect(bar.floors.map((f) => f.name)).toEqual(['Ground Floor', 'Beer Garden']);
    expect(bar.floors[LOLAS_FLOOR.BEER_GARDEN].outdoor).toBe(true);
    expect(bar.floors[LOLAS_FLOOR.GROUND].outdoor).not.toBe(true);
  });

  it('each new floor has its own spawn, near its return transition', () => {
    // Agora Shrink + Walls v1 (`sq-agora-shrink-walls-v1`): the
    // Agora ground floor shrank to 1200x700, so its spawns moved —
    // upstairs (350,555), patio (845,570), ground (600,560).
    // Lola's is unchanged.
    expect(agora.floors[AGORA_FLOOR.UPSTAIRS].spawn).toEqual({ x: 350, y: 555 });
    expect(agora.floors[AGORA_FLOOR.PATIO].spawn).toEqual({ x: 845, y: 570 });
    expect(bar.floors[LOLAS_FLOOR.BEER_GARDEN].spawn).toEqual({ x: 1100, y: 700 });
    // The ground-floor spawn (the entrance) moved with the shrink.
    expect(agora.spawnF1).toEqual({ x: 600, y: 560 });
    expect(bar.spawnF1).toEqual({ x: 800, y: 720 });
  });

  it('the new floors are grass outside, butter inside', () => {
    expect(agora.floors[AGORA_FLOOR.PATIO].carpet).toBe(0x8bd77a);
    expect(bar.floors[LOLAS_FLOOR.BEER_GARDEN].carpet).toBe(0x8bd77a);
    expect(agora.floors[AGORA_FLOOR.UPSTAIRS].carpet).toBe(0xfef3c7);
  });
});

describe('existing ground-floor content is unchanged', () => {
  // Milo NPC v1 (`sq-milo-npc-v1`): the Barista is gone — Milo the
  // barista stands at the coffee bar instead (same spot, no patrol).
  it('Agora ground floor keeps the coffee bar, board, tables, entrance and Milo', () => {
    // Agora Shrink + Walls v1 (`sq-agora-shrink-walls-v1`): the
    // ground floor shrank to 1200x700 and everything moved to fit
    // it — the content is all still there, at the new positions.
    // (Lola's ground floor, below, is untouched.)
    const f0 = agora.floors[AGORA_FLOOR.GROUND].zones;
    const byType = (type) => f0.filter((z) => z.type === type);
    expect(zoneIn(agora, 0, 'counter', '☕ Coffee Bar')).toMatchObject({ x: 280, y: 210, w: 600, h: 64 });
    expect(zoneIn(agora, 0, 'notice_board', 'Notice Board')).toMatchObject({ x: 250, y: 610, w: 150, h: 35 });
    expect(zoneIn(agora, 0, 'entry', 'Entrance')).toMatchObject({ x: 520, y: 615, w: 160, h: 30 });
    expect(zoneIn(agora, 0, 'employee', 'Milo')).toBeDefined();
    expect(byType('cafe_table').map((z) => [z.x, z.y])).toEqual([
      [480, 345], [850, 345], [850, 580], [500, 575],
    ]);
    expect(byType('couch')).toHaveLength(2);
    expect(byType('rug')).toHaveLength(1);
    expect(byType('plant')).toHaveLength(3);
    expect(byType('portrait')).toHaveLength(1);
    expect(byType('trash_can')).toHaveLength(1);
  });

  it("Lola's ground floor keeps the bar, jukebox, board, tables, entrance and bartender", () => {
    const f0 = bar.floors[LOLAS_FLOOR.GROUND].zones;
    const byType = (type) => f0.filter((z) => z.type === type);
    expect(zoneIn(bar, 0, 'counter', 'Bar')).toMatchObject({ x: 420, y: 140, w: 760, h: 64 });
    expect(zoneIn(bar, 0, 'jukebox', 'Jukebox')).toMatchObject({ x: 1260, y: 130, w: 64, h: 48 });
    expect(zoneIn(bar, 0, 'notice_board', 'Notice Board')).toMatchObject({ x: 480, y: 775, w: 180, h: 60 });
    expect(zoneIn(bar, 0, 'entry', 'Entrance')).toMatchObject({ x: 700, y: 780, w: 200, h: 40 });
    expect(zoneIn(bar, 0, 'employee', 'Bartender')).toBeDefined();
    expect(byType('bar_table')).toHaveLength(2);
  });

  it('the new floors carry no bar, no jukebox, no notice board and no NPC', () => {
    for (const [layoutObj, floors] of [[agora, [1, 2]], [bar, [1]]]) {
      for (const fi of floors) {
        const zones = layoutObj.floors[fi].zones;
        expect(zones.some((z) => z.type === 'counter')).toBe(false);
        expect(zones.some((z) => z.type === 'jukebox')).toBe(false);
        expect(zones.some((z) => z.type === 'notice_board')).toBe(false);
        expect(zones.some((z) => z.type === 'employee')).toBe(false);
      }
    }
  });

  it('the upstairs shelves are decor only — never an interact shelf', () => {
    const shelves = agora.floors[AGORA_FLOOR.UPSTAIRS].zones
      .filter((z) => z.type === 'book_shelf');
    expect(shelves).toHaveLength(4);
    for (const s of shelves) {
      expect(s.interact).toBe(false);
      expect(s.solid).toBe(true);
    }
    // And the drawn upstairs floor puts no shelf in the interact zones.
    const drawn = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.UPSTAIRS);
    expect(drawn.interactZones.some((z) => z.type === 'shelf' || z.type === 'book_shelf')).toBe(false);
  });
});

describe('transitions', () => {
  it('Agora ground floor registers the stairs up and both patio doors', () => {
    const drawn = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.GROUND);
    const stairs = drawn.escalatorZones.find((z) => z.type === 'stairs');
    const doors = drawn.escalatorZones.filter((z) => z.type === 'door');
    expect(stairs).toMatchObject({ x: 215, y: 500, w: 70, h: 110, toFloor: AGORA_FLOOR.UPSTAIRS });
    // Two doors to the patio now: the south door and the west
    // door exit (v2.1, `sq-agora-perspective-34-v2.1`).
    expect(doors).toHaveLength(2);
    expect(doors.find((z) => z.x === 800)).toMatchObject({ x: 800, y: 615, w: 90, h: 35, toFloor: AGORA_FLOOR.PATIO });
    expect(doors.find((z) => z.x === 200)).toMatchObject({ x: 200, y: 210, w: 70, h: 120, toFloor: AGORA_FLOOR.PATIO });
    expect(drawn.checkEscalator(250, 555)).toMatchObject({ toFloor: AGORA_FLOOR.UPSTAIRS });
    expect(drawn.checkEscalator(845, 632)).toMatchObject({ toFloor: AGORA_FLOOR.PATIO });
    expect(drawn.checkEscalator(235, 270)).toMatchObject({ toFloor: AGORA_FLOOR.PATIO });
    // The spawn and the coffee bar are not transitions.
    expect(drawn.checkEscalator(600, 560)).toBeNull();
    expect(drawn.checkEscalator(600, 242)).toBeNull();
  });

  it('Agora upstairs registers only the stairs down, at the same spot', () => {
    const drawn = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.UPSTAIRS);
    expect(drawn.escalatorZones).toHaveLength(1);
    expect(drawn.escalatorZones[0]).toMatchObject({ x: 215, y: 500, w: 70, h: 110, toFloor: AGORA_FLOOR.GROUND });
    expect(drawn.checkEscalator(250, 555)).toMatchObject({ toFloor: AGORA_FLOOR.GROUND });
    expect(drawn.checkEscalator(800, 400)).toBeNull();
  });

  it('Agora patio registers only the door back inside, at the same spot', () => {
    const drawn = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.PATIO);
    expect(drawn.escalatorZones).toHaveLength(1);
    expect(drawn.escalatorZones[0]).toMatchObject({ x: 800, y: 615, w: 90, h: 35, toFloor: AGORA_FLOOR.GROUND });
    expect(drawn.checkEscalator(845, 632)).toMatchObject({ toFloor: AGORA_FLOOR.GROUND });
    expect(drawn.checkEscalator(800, 400)).toBeNull();
  });

  it("Lola's ground floor registers the beer garden door; the garden only leads back", () => {
    const ground = drawLayout('lolas-depot', "Lola's Depot", bar, LOLAS_FLOOR.GROUND);
    expect(ground.escalatorZones).toHaveLength(1);
    expect(ground.escalatorZones[0]).toMatchObject({ x: 1050, y: 770, w: 100, h: 50, toFloor: LOLAS_FLOOR.BEER_GARDEN });
    expect(ground.checkEscalator(1100, 795)).toMatchObject({ toFloor: LOLAS_FLOOR.BEER_GARDEN });
    expect(ground.checkEscalator(800, 720)).toBeNull();
    const garden = drawLayout('lolas-depot', "Lola's Depot", bar, LOLAS_FLOOR.BEER_GARDEN);
    expect(garden.escalatorZones).toHaveLength(1);
    expect(garden.escalatorZones[0]).toMatchObject({ x: 1050, y: 770, w: 100, h: 50, toFloor: LOLAS_FLOOR.GROUND });
    expect(garden.checkEscalator(1100, 795)).toMatchObject({ toFloor: LOLAS_FLOOR.GROUND });
  });

  it('the transition pairs share coordinates (the door is where you came in)', () => {
    const gStairs = zoneIn(agora, 0, 'stairs', '▲ Upstairs');
    const uStairs = zoneIn(agora, 1, 'stairs', '▼ Down');
    expect([uStairs.x, uStairs.y, uStairs.w, uStairs.h]).toEqual([gStairs.x, gStairs.y, gStairs.w, gStairs.h]);
    const gDoor = zoneIn(agora, 0, 'door', '🌿 Patio');
    const pDoor = zoneIn(agora, 2, 'door', '🚪 Inside');
    expect([pDoor.x, pDoor.y, pDoor.w, pDoor.h]).toEqual([gDoor.x, gDoor.y, gDoor.w, gDoor.h]);
    const bDoor = zoneIn(bar, 0, 'door', '🍺 Beer Garden');
    const gDoor2 = zoneIn(bar, 1, 'door', '🚪 Inside');
    expect([gDoor2.x, gDoor2.y, gDoor2.w, gDoor2.h]).toEqual([bDoor.x, bDoor.y, bDoor.w, bDoor.h]);
  });
});

describe('placement: every new zone is inside the boundary and reachable', () => {
  it('the Agora transition centres are walkable on both sides', () => {
    const ground = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.GROUND);
    expect(isWalkable(ground, 250, 555)).toBe(true); // stairs centre
    expect(isWalkable(ground, 845, 632)).toBe(true); // patio door centre
    expect(isWalkable(ground, 235, 270)).toBe(true); // west door exit centre (v2.1)
    const upstairs = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.UPSTAIRS);
    expect(isWalkable(upstairs, 250, 555)).toBe(true); // stairs back down
    const patio = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.PATIO);
    expect(isWalkable(patio, 845, 632)).toBe(true); // door back inside
  });

  it("the Lola's door centre is walkable on both sides", () => {
    const ground = drawLayout('lolas-depot', "Lola's Depot", bar, LOLAS_FLOOR.GROUND);
    expect(isWalkable(ground, 1100, 795)).toBe(true);
    const garden = drawLayout('lolas-depot', "Lola's Depot", bar, LOLAS_FLOOR.BEER_GARDEN);
    expect(isWalkable(garden, 1100, 795)).toBe(true);
  });

  it("each new floor's spawn is walkable and outside its return transition zone", () => {
    const cases = [
      ['agora-houston', 'Agora', agora, AGORA_FLOOR.UPSTAIRS, { x: 215, y: 500, w: 70, h: 110 }],
      ['agora-houston', 'Agora', agora, AGORA_FLOOR.PATIO, { x: 800, y: 615, w: 90, h: 35 }],
      ['lolas-depot', "Lola's Depot", bar, LOLAS_FLOOR.BEER_GARDEN, { x: 1050, y: 770, w: 100, h: 50 }],
    ];
    for (const [roomId, roomName, layoutObj, fi, ret] of cases) {
      const drawn = drawLayout(roomId, roomName, layoutObj, fi);
      const spawn = layoutObj.floors[fi].spawn;
      expect(isWalkable(drawn, spawn.x, spawn.y)).toBe(true);
      // Outside the return zone, so the player never bounces back.
      const insideReturn = spawn.x >= ret.x && spawn.x <= ret.x + ret.w
        && spawn.y >= ret.y && spawn.y <= ret.y + ret.h;
      expect(insideReturn).toBe(false);
      expect(drawn.checkEscalator(spawn.x, spawn.y)).toBeNull();
    }
  });

  it('every zone on the new floors sits inside its floor boundary', () => {
    const cases = [
      ['agora-houston', 'Agora', agora, AGORA_FLOOR.UPSTAIRS],
      ['agora-houston', 'Agora', agora, AGORA_FLOOR.PATIO],
      ['lolas-depot', "Lola's Depot", bar, LOLAS_FLOOR.BEER_GARDEN],
    ];
    for (const [roomId, roomName, layoutObj, fi] of cases) {
      const drawn = drawLayout(roomId, roomName, layoutObj, fi);
      for (const z of layoutObj.floors[fi].zones) {
        if (z.type === 'wall' || z.type === 'wall_polygon') continue;
        const cx = z.x + (z.w || 0) / 2;
        const cy = z.y + (z.h || 0) / 2;
        expect(drawn.isPointInsideRoom(cx, cy, 0)).toBe(true);
      }
    }
  });

  it('the upstairs shelves and the patio/beer-garden furniture clear the walkways', () => {
    // The stairs return and both doors keep a clear approach: a
    // walkable tile exists within 60px of each transition centre.
    const approachable = (drawn, cx, cy) => {
      for (let gy = cy - 60; gy <= cy + 60; gy += 10) {
        for (let gx = cx - 60; gx <= cx + 60; gx += 10) {
          if (isWalkable(drawn, gx, gy)) return true;
        }
      }
      return false;
    };
    const up = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.UPSTAIRS);
    expect(approachable(up, 250, 555)).toBe(true);
    const patio = drawLayout('agora-houston', 'Agora', agora, AGORA_FLOOR.PATIO);
    expect(approachable(patio, 845, 632)).toBe(true);
    const garden = drawLayout('lolas-depot', "Lola's Depot", bar, LOLAS_FLOOR.BEER_GARDEN);
    expect(approachable(garden, 1100, 795)).toBe(true);
  });
});

describe('ground-floor gate', () => {
  const systems = [
    ['PuzzleQuest', PuzzleQuest],
    ['TrimTreeQuest', TrimTreeQuest],
    ['ChristmasLightsQuest', ChristmasLightsQuest],
    ['SantaHatSystem', SantaHatSystem],
    ['SantasPresentSystem', SantasPresentSystem],
    ['HiddenKey', HiddenKey],
  ];

  it.each(systems)('%s is enabled on the ground floor only', (_name, Klass) => {
    const obj = Object.create(Klass.prototype);
    obj.scene = { roomId: 'agora-houston', currentFloor: 0 };
    expect(obj.enabled).toBe(true);
    obj.scene = { roomId: 'agora-houston', currentFloor: 1 };
    expect(obj.enabled).toBe(false);
    obj.scene = { roomId: 'agora-houston', currentFloor: 2 };
    expect(obj.enabled).toBe(false);
    obj.scene = { roomId: 'shepherd-park', currentFloor: 0 };
    expect(obj.enabled).toBe(false);
    // A scene that has not set currentFloor yet counts as ground.
    obj.scene = { roomId: 'agora-houston' };
    expect(obj.enabled).toBe(true);
  });

  // Agora Cat Single Instance v1 (`sq-agora-cat-single-v1`):
  // the cat is NOT ground-floor-gated — she may be on any Agora
  // floor (ground, upstairs, patio) — but there is exactly ONE
  // of her (see tests/agoraCatSingle.test.js). A ground-floor
  // gate (`sq-agora-cat-ground-floor-v1`) was built and reverted.
  it('the cat is enabled on any Agora floor — single instance, not ground-floor-gated', () => {
    const cat = Object.create(CafeCat.prototype);
    cat.scene = { roomId: 'agora-houston', currentFloor: 0 };
    expect(cat.enabled).toBe(true);
    cat.scene = { roomId: 'agora-houston', currentFloor: 1 };
    expect(cat.enabled).toBe(true);
    cat.scene = { roomId: 'agora-houston', currentFloor: 2 };
    expect(cat.enabled).toBe(true);
    cat.scene = { roomId: 'lolas-depot', currentFloor: 0 };
    expect(cat.enabled).toBe(false);
    // A scene that has not set currentFloor yet counts as ground.
    cat.scene = { roomId: 'agora-houston' };
    expect(cat.enabled).toBe(true);
  });
});

describe('snowfall floor gate', () => {
  it('isSnowOutdoorForScene is true on the patio and beer garden, false inside', () => {
    const agoraScene = (floor) => ({
      roomId: 'agora-houston', roomName: 'Agora', amenityTag: '', shopTag: '',
      layout: agora, currentFloor: floor,
    });
    expect(isSnowOutdoorForScene(agoraScene(0))).toBe(false);
    expect(isSnowOutdoorForScene(agoraScene(1))).toBe(false);
    expect(isSnowOutdoorForScene(agoraScene(2))).toBe(true);
    const barScene = (floor) => ({
      roomId: 'lolas-depot', roomName: "Lola's Depot", amenityTag: 'bar', shopTag: '',
      layout: bar, currentFloor: floor,
    });
    expect(isSnowOutdoorForScene(barScene(0))).toBe(false);
    expect(isSnowOutdoorForScene(barScene(1))).toBe(true);
    // A park room still snows on any floor, by the room gate.
    expect(isSnowOutdoorForScene({
      roomId: 'shepherd-park', roomName: 'Shepherd Park', amenityTag: 'park', shopTag: '',
      layout: undefined, currentFloor: 0,
    })).toBe(true);
  });

  it('shouldSnow still needs an outdoor room in Nov/Dec (unchanged)', () => {
    expect(shouldSnow({ outdoor: true, date: new Date('2026-12-01T12:00:00') })).toBe(true);
    expect(shouldSnow({ outdoor: true, date: new Date('2026-11-15T12:00:00') })).toBe(true);
    expect(shouldSnow({ outdoor: true, date: new Date('2026-10-15T12:00:00') })).toBe(false);
    expect(shouldSnow({ outdoor: false, date: new Date('2026-12-01T12:00:00') })).toBe(false);
  });

  it('refresh() starts and stops the snow, idempotently', () => {
    // The ?snow= override drives the season here (the floor gate
    // is covered by the test below); this one proves refresh()
    // starts the flakes once, never doubles them, and stops cleanly.
    globalThis.window = { location: { search: '?snow=1' } };
    const scene = {
      roomId: 'agora-houston', roomName: 'Agora', amenityTag: '', shopTag: '',
      layout: agora, currentFloor: 0,
      textures: { exists: () => true },
      add: { image: () => chainable() },
      cameras: { main: { worldView: { x: 0, y: 0, width: 1600, height: 900 } } },
    };
    const snow = new SnowfallMode(scene);
    expect(snow.active).toBe(false);
    snow.refresh();
    expect(snow.active).toBe(true);
    expect(snow.flakes.length).toBe(40);
    snow.refresh();
    expect(snow.flakes.length).toBe(40); // idempotent: never doubles
    globalThis.window = { location: { search: '?snow=0' } };
    snow.refresh();
    expect(snow.active).toBe(false);
    expect(snow.flakes.length).toBe(0);
    snow.refresh();
    expect(snow.active).toBe(false); // stopping twice never throws
    snow.destroy();
  });

  it('refresh() without an override follows the floor gate in season', () => {
    // December, no override: the patio snows, the ground floor does not.
    const realDate = Date;
    const Dec = class extends Date {
      constructor(...args) {
        super(...(args.length ? args : ['2026-12-01T12:00:00']));
      }
    };
    globalThis.Date = Dec;
    globalThis.window = { location: { search: '' } };
    try {
      const scene = {
        roomId: 'agora-houston', roomName: 'Agora', amenityTag: '', shopTag: '',
        layout: agora, currentFloor: 2,
        textures: { exists: () => true },
        add: { image: () => chainable() },
        cameras: { main: { worldView: { x: 0, y: 0, width: 1600, height: 900 } } },
      };
      const snow = new SnowfallMode(scene);
      snow.refresh();
      expect(snow.active).toBe(true);
      scene.currentFloor = 0;
      snow.refresh();
      expect(snow.active).toBe(false);
      expect(snow.flakes.length).toBe(0);
      snow.destroy();
    } finally {
      globalThis.Date = realDate;
    }
  });
});
