// tests/agoraCatSingle.test.js — Agora Cat Single Instance v1 (`sq-agora-cat-single-v1`).
//
// CORRECTION: the previous kit (sq-agora-cat-ground-floor-v1)
// gated the cat to the Agora ground floor only. That was WRONG
// and is reverted — the user is fine with her being upstairs or
// on the patio, but she must be in exactly ONE place at a time.
// The areas kit left her ungated, so she respawned on the
// current floor on every floor switch — and the old instance was
// apparently never cleared, so she accumulated: one on the
// ground floor, one upstairs, one on the patio. Three cats.
//
// What this pins down:
//   1. NO FLOOR GATE. enabled is true on ANY Agora floor
//      (ground 0, upstairs 1, patio 2) — she may be anywhere in
//      the Agora — and false in every other room.
//   2. EXACTLY ONE LIVE CAT. After a full floor tour
//      (ground -> upstairs -> patio -> ground) there is exactly
//      one live cat container, on the player's current floor,
//      and every earlier container is destroyed.
//   3. NO DUPLICATES FROM A SECOND INSTANCE. A second CafeCat
//      constructed for the same scene does not add a second cat:
//      its refresh destroys the first instance's container first
//      (scene-keyed registry in CafeCat.js).
//   4. DOUBLE REFRESH IS IDEMPOTENT. Refreshing twice on the
//      same floor never leaves two cats.
//   5. STATE SURVIVES. Her pets/asleep state survives floor
//      switches — she respawns on every floor with it intact.
//   6. BEHAVIOUR ON ANY FLOOR. Petting, following, sleeping, the
//      hunger bubble and the tracker line all work on the patio
//      and upstairs, exactly as on the ground floor.
//   7. AGORA ONLY + PERSISTENCE UNTOUCHED. No cat in a
//      non-Agora room, on any floor; no server file changes in
//      this kit (catPersist is not in the zip); destroy() clears
//      the container and the registry.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { CafeCat, CAFE_CAT_SINGLE_MARKER } from '../src/village/CafeCat.js';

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
    'fillTriangle', 'fillPoints', 'strokePoints', 'arc', 'setDisplaySize', 'setScale', 'setText',
    'clear', 'destroy', 'on', 'setInteractive',
  ]) o[m] = () => o;
  o.setVisible = (v) => { o.visible = v; return o; };
  o.destroy = () => {};
  return o;
}

// A fake scene that TRACKS every container it creates, so the
// single-instance invariant ("exactly one live cat container")
// is assertable: container.destroy() marks it destroyed.
function fakeCatScene(roomId, floor) {
  const containers = [];
  function makeContainer() {
    const c = chainable();
    c.active = true;
    c.destroyed = false;
    c.destroy = () => { c.destroyed = true; c.active = false; return c; };
    containers.push(c);
    return c;
  }
  const scene = {
    roomId,
    currentFloor: floor,
    textures: { exists: () => false }, // vector fallback, no sprite assets
    tweens: { add: () => {} },
    add: {
      graphics: () => chainable(),
      text: () => chainable(),
      container: () => makeContainer(),
    },
    roomLayout: {
      getBoundaryBounds: () => ({ x: 200, y: 200, w: 1200, h: 500 }),
      clampPointToRoom: (x, y) => ({ x, y }),
      collidesWithSolid: () => false,
    },
    _containers: containers,
  };
  return scene;
}

function liveContainers(scene) {
  return (scene._containers || []).filter((c) => !c.destroyed);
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

describe('cat single instance — no floor gate', () => {
  it('the marker is the kit marker', () => {
    expect(CAFE_CAT_SINGLE_MARKER).toBe('sq-agora-cat-single-v1');
  });

  it('enabled is true on ANY Agora floor, false everywhere else', () => {
    const cat = Object.create(CafeCat.prototype);
    for (const floor of [0, 1, 2]) {
      cat.scene = { roomId: 'agora-houston', currentFloor: floor };
      expect(cat.enabled).toBe(true);
    }
    // A scene that has not set currentFloor yet counts as ground.
    cat.scene = { roomId: 'agora-houston' };
    expect(cat.enabled).toBe(true);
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

describe('cat single instance — exactly one live cat', () => {
  it('one live container after a full floor tour: ground -> upstairs -> patio -> ground', () => {
    const scene = fakeCatScene('agora-houston', 0);
    const cat = new CafeCat(scene);
    // Ground floor: one cat.
    cat.refresh();
    expect(cat.cat).not.toBeNull();
    expect(liveContainers(scene).length).toBe(1);
    expect(liveContainers(scene)[0]).toBe(cat.cat.container);
    // Upstairs: the ground-floor cat is destroyed, one cat here.
    scene.currentFloor = 1;
    cat.refresh();
    expect(cat.cat).not.toBeNull();
    expect(liveContainers(scene).length).toBe(1);
    expect(liveContainers(scene)[0]).toBe(cat.cat.container);
    // Patio: same — one cat, the earlier two destroyed.
    scene.currentFloor = 2;
    cat.refresh();
    expect(cat.cat).not.toBeNull();
    expect(liveContainers(scene).length).toBe(1);
    expect(liveContainers(scene)[0]).toBe(cat.cat.container);
    // Back down to the ground floor: still exactly one.
    scene.currentFloor = 0;
    cat.refresh();
    expect(cat.cat).not.toBeNull();
    expect(liveContainers(scene).length).toBe(1);
    expect(liveContainers(scene)[0]).toBe(cat.cat.container);
    // Four spawns total across the tour, three of them destroyed.
    expect(scene._containers.length).toBe(4);
    expect(scene._containers.filter((c) => c.destroyed).length).toBe(3);
  });

  it('a second CafeCat for the same scene does not add a second cat', () => {
    const scene = fakeCatScene('agora-houston', 0);
    const first = new CafeCat(scene);
    first.refresh();
    expect(liveContainers(scene).length).toBe(1);
    const firstContainer = first.cat.container;
    // A stale/second instance refreshing the same scene sweeps
    // the first instance's container first.
    const second = new CafeCat(scene);
    second.refresh();
    expect(firstContainer.destroyed).toBe(true);
    expect(liveContainers(scene).length).toBe(1);
    expect(liveContainers(scene)[0]).toBe(second.cat.container);
    // And the first instance is now inert (its container is dead).
    expect(first.petCat(true)).toBe(false);
  });

  it('refreshing twice on the same floor never leaves two cats', () => {
    const scene = fakeCatScene('agora-houston', 2);
    const cat = new CafeCat(scene);
    cat.refresh();
    cat.refresh();
    cat.refresh();
    expect(liveContainers(scene).length).toBe(1);
    expect(liveContainers(scene)[0]).toBe(cat.cat.container);
  });

  it('destroy() clears the cat and frees the scene for a fresh one', () => {
    const scene = fakeCatScene('agora-houston', 0);
    const cat = new CafeCat(scene);
    cat.refresh();
    expect(liveContainers(scene).length).toBe(1);
    cat.destroy();
    expect(liveContainers(scene).length).toBe(0);
    // A new instance for the same scene can spawn fresh.
    const next = new CafeCat(scene);
    next.refresh();
    expect(liveContainers(scene).length).toBe(1);
    expect(liveContainers(scene)[0]).toBe(next.cat.container);
  });

  it('no cat in a non-Agora room, on any floor, and none left behind', () => {
    const scene = fakeCatScene('lolas-depot', 1);
    const cat = new CafeCat(scene);
    cat.refresh();
    expect(cat.cat).toBeNull();
    expect(liveContainers(scene).length).toBe(0);
  });
});

describe('cat single instance — state and behaviour on any floor', () => {
  it('her sleep and pet state survive a trip upstairs, to the patio, and back', () => {
    const scene = fakeCatScene('agora-houston', 0);
    const cat = new CafeCat(scene);
    cat.refresh();
    // Three pets put her to sleep (server state, applied locally).
    cat.applyState({ pets: 3, asleep: true });
    expect(cat.asleep).toBe(true);
    expect(cat.pets).toBe(3);
    expect(cat.cat.body.visible).toBe(false);
    expect(cat.cat.curled.visible).toBe(true);
    // Upstairs, patio, back down: she respawns on every floor
    // with the same state — and there is only ever one of her.
    for (const floor of [1, 2, 0]) {
      scene.currentFloor = floor;
      cat.refresh();
      expect(cat.cat).not.toBeNull();
      expect(liveContainers(scene).length).toBe(1);
      expect(cat.asleep).toBe(true);
      expect(cat.pets).toBe(3);
      expect(cat.cat.body.visible).toBe(false);
      expect(cat.cat.curled.visible).toBe(true);
    }
  });

  it('petting works on the patio and upstairs, not just the ground floor', () => {
    const scene = fakeCatScene('agora-houston', 0);
    const cat = new CafeCat(scene);
    cat.refresh();
    expect(cat.petCat(true)).toBe(true);
    expect(cat.nearestCat(cat.cat.x, cat.cat.y)).not.toBeNull();
    // Upstairs: she is there and petted. (The 5s pet cooldown is
    // reset between floors here — it is per-pet, not per-floor,
    // and the point of this test is that a pet LANDS on each floor.)
    scene.currentFloor = 1;
    cat.refresh();
    cat.petCooldown = 0;
    expect(cat.petCat(true)).toBe(true);
    expect(cat.nearestCat(cat.cat.x, cat.cat.y)).not.toBeNull();
    // Patio: same.
    scene.currentFloor = 2;
    cat.refresh();
    cat.petCooldown = 0;
    expect(cat.petCat(true)).toBe(true);
    expect(cat.nearestCat(cat.cat.x, cat.cat.y)).not.toBeNull();
  });

  it('a sleeping cat still refuses pets and still shows in nearestSleepingCat, on any floor', () => {
    const scene = fakeCatScene('agora-houston', 2);
    const cat = new CafeCat(scene);
    cat.refresh();
    cat.applyState({ pets: 3, asleep: true });
    expect(cat.petCat(true)).toBe(false);
    expect(cat.nearestCat(cat.cat.x, cat.cat.y)).toBeNull();
    expect(cat.nearestSleepingCat(cat.cat.x, cat.cat.y)).not.toBeNull();
  });

  it('the hunger bubble and tracker line show on the patio too', () => {
    const scene = fakeCatScene('agora-houston', 2);
    const cat = new CafeCat(scene);
    cat.refresh();
    cat.setHungry(true, 'morning');
    expect(cat.hungerBubble).not.toBeNull();
    expect(cat.getTrackerLine()).toMatch(/Feed the Hungry Cat/);
    // Upstairs: the bubble comes back with the respawn.
    scene.currentFloor = 1;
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
