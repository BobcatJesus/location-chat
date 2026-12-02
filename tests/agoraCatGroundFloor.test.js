// tests/agoraCatGroundFloor.test.js — Agora Cat Ground Floor v1 (`sq-agora-cat-ground-floor-v1`).
//
// The areas kit left the cat ungated — she respawned inside the
// current floor's bounds on every floor switch, so she wandered
// out to the Agora patio and upstairs. The user asked her to stay
// on the ground floor: CafeCat.enabled now requires the ground
// floor (the same rule as the other six Agora systems), so
// refresh() clears her off the ground floor and respawns her
// back on it — with her pets/asleep state intact.
//
// What this pins down:
//   1. THE GATE. enabled is true only on the Agora ground floor
//      (floor 0, or currentFloor unset = ground by default).
//   2. REFRESH RESPECTS THE GATE. She spawns on the ground floor,
//      is gone on the patio and upstairs, and respawns when the
//      player comes back down — her sleep/pet state surviving the
//      trip.
//   3. GROUND-FLOOR BEHAVIOUR UNCHANGED. Petting, following,
//      sleeping, the hunger bubble and the tracker line all work
//      exactly as before on the ground floor — and do nothing
//      off it (no cat, no prompt, no pet).
//   4. AGORA ONLY. The gate is scoped to roomId
//      'agora-houston'; every other room is unaffected.
//   5. PERSISTENCE UNTOUCHED. No server file changes in this kit
//      (catPersist is not in the zip); the client-visible contract
//      — pets/asleep surviving refresh cycles — is pinned here.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { CafeCat, CAFE_CAT_GROUND_FLOOR_MARKER } from '../src/village/CafeCat.js';
import { isSceneOnGroundFloor } from '../src/village/areaFloors.js';

// Chainable stand-in for a Phaser GameObject: every draw call used
// by CafeCat returns itself. setVisible records visibility, so the
// asleep/awake body swap is assertable.
function chainable() {
  const o = { visible: true };
  for (const m of [
    'fillStyle', 'fillRect', 'lineStyle', 'strokeRect', 'strokeCircle', 'fillCircle',
    'lineBetween', 'setOrigin', 'setPosition', 'setAlpha', 'setDepth', 'setSize',
    'setScrollFactor', 'beginPath', 'moveTo', 'lineTo', 'closePath', 'fillPath',
    'strokePath', 'fillEllipse', 'strokeEllipse', 'fillRoundedRect', 'strokeRoundedRect',
    'fillTriangle', 'arc', 'setDisplaySize', 'setScale', 'setText',
    'clear', 'destroy', 'on', 'setInteractive',
  ]) o[m] = () => o;
  o.setVisible = (v) => { o.visible = v; return o; };
  o.destroy = () => {};
  return o;
}

function fakeCatScene(roomId, floor) {
  const scene = {
    roomId,
    currentFloor: floor,
    textures: { exists: () => false }, // vector fallback, no sprite assets
    tweens: { add: () => {} },
    add: {
      graphics: () => chainable(),
      text: () => chainable(),
      container: () => {
        const c = chainable();
        c.active = true;
        return c;
      },
    },
    roomLayout: {
      getBoundaryBounds: () => ({ x: 200, y: 200, w: 1200, h: 500 }),
      clampPointToRoom: (x, y) => ({ x, y }),
      collidesWithSolid: () => false,
    },
  };
  return scene;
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

describe('cat ground-floor gate', () => {
  it('the marker is the kit marker', () => {
    expect(CAFE_CAT_GROUND_FLOOR_MARKER).toBe('sq-agora-cat-ground-floor-v1');
  });

  it('enabled is true only on the Agora ground floor', () => {
    const cat = Object.create(CafeCat.prototype);
    cat.scene = { roomId: 'agora-houston', currentFloor: 0 };
    expect(cat.enabled).toBe(true);
    cat.scene = { roomId: 'agora-houston', currentFloor: 1 };
    expect(cat.enabled).toBe(false);
    cat.scene = { roomId: 'agora-houston', currentFloor: 2 };
    expect(cat.enabled).toBe(false);
    // A scene that has not set currentFloor yet counts as ground.
    cat.scene = { roomId: 'agora-houston' };
    expect(cat.enabled).toBe(true);
    expect(isSceneOnGroundFloor(cat.scene)).toBe(true);
  });

  it('enabled is false in every other room, on any floor', () => {
    const cat = Object.create(CafeCat.prototype);
    for (const roomId of ['lolas-depot', 'shepherd-park', 'md-anderson-library', 'asgard-games']) {
      for (const floor of [0, 1, 2]) {
        cat.scene = { roomId, currentFloor: floor };
        expect(cat.enabled).toBe(false);
      }
    }
    cat.scene = null;
    expect(cat.enabled).toBe(false);
  });
});

describe('refresh respects the gate', () => {
  it('spawns the cat on the Agora ground floor', () => {
    const cat = new CafeCat(fakeCatScene('agora-houston', 0));
    cat.refresh();
    expect(cat.cat).not.toBeNull();
    expect(cat.cat.container).toBeDefined();
    expect(cat.cat.container.active).toBe(true);
  });

  it('no cat on the patio or upstairs', () => {
    const patio = new CafeCat(fakeCatScene('agora-houston', 2));
    patio.refresh();
    expect(patio.cat).toBeNull();
    const upstairs = new CafeCat(fakeCatScene('agora-houston', 1));
    upstairs.refresh();
    expect(upstairs.cat).toBeNull();
  });

  it('going upstairs clears her, coming back down respawns her', () => {
    const scene = fakeCatScene('agora-houston', 0);
    const cat = new CafeCat(scene);
    cat.refresh();
    expect(cat.cat).not.toBeNull();
    // Up the stairs: the floor switch refresh clears her.
    scene.currentFloor = 1;
    cat.refresh();
    expect(cat.cat).toBeNull();
    // Out to the patio: still gone.
    scene.currentFloor = 2;
    cat.refresh();
    expect(cat.cat).toBeNull();
    // Back down to the ground floor: she is back.
    scene.currentFloor = 0;
    cat.refresh();
    expect(cat.cat).not.toBeNull();
  });

  it('her sleep and pet state survive a trip upstairs and back', () => {
    const scene = fakeCatScene('agora-houston', 0);
    const cat = new CafeCat(scene);
    cat.refresh();
    // Three pets put her to sleep (server state, applied locally).
    cat.applyState({ pets: 3, asleep: true });
    expect(cat.asleep).toBe(true);
    expect(cat.pets).toBe(3);
    expect(cat.cat.body.visible).toBe(false);
    expect(cat.cat.curled.visible).toBe(true);
    // Upstairs and back: the entities are cleared and respawned,
    // but the state is instance-level and survives.
    scene.currentFloor = 1;
    cat.refresh();
    expect(cat.cat).toBeNull();
    expect(cat.asleep).toBe(true);
    expect(cat.pets).toBe(3);
    scene.currentFloor = 0;
    cat.refresh();
    expect(cat.cat).not.toBeNull();
    expect(cat.asleep).toBe(true);
    expect(cat.pets).toBe(3);
    expect(cat.cat.body.visible).toBe(false);
    expect(cat.cat.curled.visible).toBe(true);
  });

  it('no cat in a non-Agora room, on any floor', () => {
    const cat = new CafeCat(fakeCatScene('lolas-depot', 0));
    cat.refresh();
    expect(cat.cat).toBeNull();
  });
});

describe('ground-floor behaviour is unchanged', () => {
  it('petting works on the ground floor and does nothing off it', () => {
    const scene = fakeCatScene('agora-houston', 0);
    const cat = new CafeCat(scene);
    cat.refresh();
    expect(cat.petCat(true)).toBe(true);
    expect(cat.nearestCat(cat.cat.x, cat.cat.y)).not.toBeNull();
    // Off the ground floor there is no cat to pet or find.
    scene.currentFloor = 2;
    cat.refresh();
    expect(cat.petCat(true)).toBe(false);
    expect(cat.nearestCat(800, 400)).toBeNull();
    expect(cat.nearestSleepingCat(800, 400)).toBeNull();
  });

  it('a sleeping cat still refuses pets and still shows in nearestSleepingCat', () => {
    const scene = fakeCatScene('agora-houston', 0);
    const cat = new CafeCat(scene);
    cat.refresh();
    cat.applyState({ pets: 3, asleep: true });
    expect(cat.petCat(true)).toBe(false);
    expect(cat.nearestCat(cat.cat.x, cat.cat.y)).toBeNull();
    expect(cat.nearestSleepingCat(cat.cat.x, cat.cat.y)).not.toBeNull();
  });

  it('the hunger bubble and tracker line show on the ground floor only', () => {
    const scene = fakeCatScene('agora-houston', 0);
    const cat = new CafeCat(scene);
    cat.refresh();
    cat.setHungry(true, 'morning');
    expect(cat.hungerBubble).not.toBeNull();
    expect(cat.getTrackerLine()).toMatch(/Feed the Hungry Cat/);
    // Off the ground floor the cat (and her bubble) are gone, so
    // the tracker line goes quiet too.
    scene.currentFloor = 1;
    cat.refresh();
    expect(cat.hungerBubble).toBeNull();
    expect(cat.getTrackerLine()).toBeNull();
    // Back down: the bubble comes back with the respawn.
    scene.currentFloor = 0;
    cat.refresh();
    expect(cat.hungerBubble).not.toBeNull();
    expect(cat.getTrackerLine()).toMatch(/Feed the Hungry Cat/);
  });

  it('waking her up still re-shows the hunger bubble when she is hungry', () => {
    const scene = fakeCatScene('agora-houston', 0);
    const cat = new CafeCat(scene);
    cat.refresh();
    cat.setHungry(true, 'morning');
    cat.applyState({ pets: 3, asleep: true });
    expect(cat.hungerBubble).not.toBeNull();
    cat.applyState({ pets: 0, asleep: false });
    expect(cat.asleep).toBe(false);
    expect(cat.hungerBubble).not.toBeNull();
    expect(cat.getTrackerLine()).toMatch(/Feed the Hungry Cat/);
  });
});
