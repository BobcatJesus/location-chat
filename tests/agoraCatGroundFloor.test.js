// tests/agoraCatGroundFloor.test.js — SUPERSEDED, kept as a regression file.
//
// Agora Cat Ground Floor v1 (`sq-agora-cat-ground-floor-v1`)
// gated the cat to the Agora ground floor only. That was WRONG
// and is reverted — the user is fine with her being upstairs or
// on the patio, but she must be in exactly ONE place at a time.
// The full rule now lives in tests/agoraCatSingle.test.js
// (Agora Cat Single Instance v1, `sq-agora-cat-single-v1`).
//
// What this file pins down (the revert, and nothing else):
//   1. THE GATE IS GONE. enabled is true on ANY Agora floor
//      (ground 0, upstairs 1, patio 2) — she is NOT restricted
//      to the ground floor any more.
//   2. SHE SPAWNS OFF THE GROUND FLOOR. refresh() spawns her on
//      the patio and upstairs, not just the ground floor.
//   3. THE OLD MARKER IS GONE. CafeCat no longer exports
//      CAFE_CAT_GROUND_FLOOR_MARKER (the new marker is
//      CAFE_CAT_SINGLE_MARKER — importing the old name would
//      fail, so it is asserted absent via the module namespace).

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as CafeCatModule from '../src/village/CafeCat.js';
import { CafeCat, CAFE_CAT_SINGLE_MARKER } from '../src/village/CafeCat.js';

// Minimal fake scene (same harness shape as the single-instance
// suite — containers are tracked so a spawn is assertable).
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

function fakeCatScene(roomId, floor) {
  return {
    roomId,
    currentFloor: floor,
    textures: { exists: () => false },
    tweens: { add: () => {} },
    add: {
      graphics: () => chainable(),
      text: () => chainable(),
      container: () => { const c = chainable(); c.active = true; return c; },
    },
    roomLayout: {
      getBoundaryBounds: () => ({ x: 200, y: 200, w: 1200, h: 500 }),
      clampPointToRoom: (x, y) => ({ x, y }),
      collidesWithSolid: () => false,
    },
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

describe('ground-floor gate is gone (superseded by single instance)', () => {
  it('the new marker is the kit marker and the old one is not exported', () => {
    expect(CAFE_CAT_SINGLE_MARKER).toBe('sq-agora-cat-single-v1');
    expect(CafeCatModule.CAFE_CAT_GROUND_FLOOR_MARKER).toBeUndefined();
  });

  it('enabled is true on every Agora floor — she is not ground-floor-only', () => {
    const cat = Object.create(CafeCat.prototype);
    for (const floor of [0, 1, 2]) {
      cat.scene = { roomId: 'agora-houston', currentFloor: floor };
      expect(cat.enabled).toBe(true);
    }
  });

  it('refresh spawns her on the patio and upstairs, not just the ground floor', () => {
    for (const floor of [1, 2]) {
      const cat = new CafeCat(fakeCatScene('agora-houston', floor));
      cat.refresh();
      expect(cat.cat).not.toBeNull();
    }
  });
});
