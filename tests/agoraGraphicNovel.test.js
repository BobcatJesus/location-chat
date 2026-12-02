// agoraGraphicNovel.test.js — Agora Graphic-Novel v1
// (`sq-agora-graphic-novel-v1`): the reference-image look is now
// the Agora's permanent look — warm yellow walls, wood floor, teal
// couch / mustard chair, red jukebox, the four wall posters, and
// the comic treatment (halftone + ink) visible by default, even
// with the menu toggle off. Agora only: no other room changes, and
// the patio keeps its grass.
// Agora Shrink + Walls v1 (`sq-agora-shrink-walls-v1`): the ground
// floor shrank to 1200x700 — the posters now sit ON the tall north
// wall.
//
// The module reads globalThis.localStorage (guarded) — tests install
// the same Map-backed stub the bread-shop tests use.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AGORA_GRAPHIC_NOVEL_MARKER } from '../src/village/comicStyle.js';
import { agora } from '../src/village/layouts/agora.js';
import { bar } from '../src/village/layouts/bar.js';
import { RoomLayout } from '../src/village/RoomLayout.js';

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

function drawLayout(roomId, roomName, layoutObj, floorIndex) {
  const layout = new RoomLayout(fakeScene(roomId, roomName), layoutObj);
  layout.drawFloor(floorIndex);
  return layout;
}

function groundZones(type, label) {
  return (agora.floors[0]?.zones || []).filter(
    (z) => z.type === type && (!label || z.label === label),
  );
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

describe('marker + palette', () => {
  it('carries the kit marker', () => {
    expect(AGORA_GRAPHIC_NOVEL_MARKER).toBe('sq-agora-graphic-novel-v1');
  });

  it('ground floor carpet is the warm honey wood from the reference image', () => {
    expect(agora.floors[0].carpet).toBe(0xc98f4e);
    expect(agora.floors[0].carpet).not.toBe(0xfef3c7);
  });

  it('ground floor walls are the golden yellow from the reference image', () => {
    expect(agora.floors[0].wallColor).toBe(0xfcc960);
    expect(agora.floors[0].wallColor).not.toBe(0x2b2b33);
    const wall = groundZones('wall')[0];
    expect(wall.color).toBe(0xfcc960);
  });

  it('the patio keeps its grass carpet (not the wood look)', () => {
    expect(agora.floors[2].carpet).toBe(0x8bd77a);
    expect(agora.floors[2].outdoor).toBe(true);
  });
});

describe('wall posters', () => {
  const EXPECTED = [
    { label: 'AGORA', size: 'large' },
    { label: 'LIVE MUSIC FRIDAY — 6PM!' },
    { label: 'OPEN 8AM–8PM' },
    { label: "TODAY'S SPECIAL: GINGERBREAD LATTE!" },
  ];

  it('all four posters exist on the ground floor with the exact image wording', () => {
    const posters = groundZones('poster');
    expect(posters).toHaveLength(4);
    for (const { label, size } of EXPECTED) {
      const found = posters.find((p) => p.label === label);
      expect(found, `missing poster: ${label}`).toBeDefined();
      if (size) expect(found.size).toBe(size);
    }
  });

  it('posters are decor only — never solid, never an interact zone', () => {
    for (const p of groundZones('poster')) {
      expect(p.solid).toBe(false);
      expect(p.interact).not.toBe(true);
    }
    const drawn = drawLayout('agora-houston', 'Agora', agora, 0);
    const labels = drawn.interactZones.map((z) => z.label);
    for (const { label } of EXPECTED) expect(labels).not.toContain(label);
  });

  it('posters sit on a wall inside the floor and overlap no solid', () => {
    const drawn = drawLayout('agora-houston', 'Agora', agora, 0);
    const solids = drawn.staticSolidZones; // {left, top, right, bottom}
    for (const p of groundZones('poster')) {
      // Inside the 1200x700 floor, and fully ON a wall band —
      // north (y + h <= 200) or west (x + w <= 200).
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.x + p.w).toBeLessThanOrEqual(1200);
      expect(p.y + p.h).toBeLessThanOrEqual(700);
      expect(p.y + p.h <= 200 || p.x + p.w <= 200, `poster "${p.label}" is not on a wall`).toBe(true);
      for (const s of solids) {
        expect(
          rectsOverlap(p, { x: s.left, y: s.top, w: s.right - s.left, h: s.bottom - s.top }),
          `poster "${p.label}" overlaps a solid`,
        ).toBe(false);
      }
    }
  });

  it('the old small AGORA sign is gone — the big poster replaces it', () => {
    const oldSign = (agora.floors[0]?.zones || []).find(
      (z) => z.type === 'sign' && z.label === '☕ AGORA',
    );
    expect(oldSign).toBeUndefined();
  });
});

describe('visible by default (toggle off still shows it)', () => {
  it('the Agora is comic even with the toggle explicitly off', () => {
    globalThis.localStorage.setItem('sidequest-comic-test', '0');
    const layout = new RoomLayout(fakeScene('agora-houston', 'Agora'), agora);
    expect(layout._isComicAgora()).toBe(true);
  });

  it('the Agora is comic with the flag unset', () => {
    const layout = new RoomLayout(fakeScene('agora-houston', 'Agora'), agora);
    expect(layout._isComicAgora()).toBe(true);
  });

  it('the comic floor paints on the ground floor with the toggle off', () => {
    globalThis.localStorage.setItem('sidequest-comic-test', '0');
    const layout = new RoomLayout(fakeScene('agora-houston', 'Agora'), agora);
    let painted = false;
    layout._drawAgoraFloor = () => { painted = true; };
    layout.drawFloor(0);
    expect(painted).toBe(true);
  });

  it('the comic floor does NOT paint on the patio — it keeps its grass', () => {
    const layout = new RoomLayout(fakeScene('agora-houston', 'Agora'), agora);
    let painted = false;
    layout._drawAgoraFloor = () => { painted = true; };
    layout.drawFloor(2);
    expect(painted).toBe(false);
  });
});

describe('Agora only', () => {
  it('a non-Agora room is never comic', () => {
    globalThis.localStorage.setItem('sidequest-comic-test', '1');
    const layout = new RoomLayout(fakeScene('lolas-depot', "Lola's Depot"), bar);
    expect(layout._isComicAgora()).toBe(false);
    let painted = false;
    layout._drawAgoraFloor = () => { painted = true; };
    layout.drawFloor(0);
    expect(painted).toBe(false);
  });

  it('no other layout carries the posters', () => {
    const posters = (bar.floors || []).flatMap((f) => f.zones || []).filter((z) => z.type === 'poster');
    expect(posters).toHaveLength(0);
  });
});

describe('existing Agora content is unchanged', () => {
  // Milo NPC v1 (`sq-milo-npc-v1`): the Barista is gone — Milo the
  // barista stands at the coffee bar instead (same spot, no patrol).
  it('ground floor keeps the coffee bar, tables, couches, board, portrait, trash can, Milo and transitions', () => {
    const zones = agora.floors[0]?.zones || [];
    expect(zones.find((z) => z.type === 'counter' && z.label === '☕ Coffee Bar')).toBeDefined();
    expect(zones.filter((z) => z.type === 'cafe_table')).toHaveLength(4);
    expect(zones.filter((z) => z.type === 'couch')).toHaveLength(2);
    expect(zones.find((z) => z.type === 'notice_board')).toBeDefined();
    expect(zones.find((z) => z.type === 'portrait')).toBeDefined();
    expect(zones.find((z) => z.type === 'trash_can')).toBeDefined();
    expect(zones.find((z) => z.type === 'employee' && z.label === 'Milo')).toBeDefined();
    expect(zones.find((z) => z.type === 'stairs' && z.toFloor === 1)).toBeDefined();
    expect(zones.find((z) => z.type === 'door' && z.toFloor === 2)).toBeDefined();
    expect(zones.find((z) => z.type === 'entry')).toBeDefined();
  });

  it('the ground floor still draws without throwing', () => {
    expect(() => drawLayout('agora-houston', 'Agora', agora, 0)).not.toThrow();
    expect(() => drawLayout('agora-houston', 'Agora', agora, 1)).not.toThrow();
    expect(() => drawLayout('agora-houston', 'Agora', agora, 2)).not.toThrow();
  });
});
