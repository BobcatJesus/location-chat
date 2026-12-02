// agoraBarRedesign.test.js — Agora coffee bar redesign v1 (`sq-agora-bar-redesign-v1`).
//
// The bar now looks like the user's close-up: a white tile
// countertop, an orange base with a mustard yellow front panel, and
// the counter items in the picture's left-to-right order — jars of
// cookies, a cake stand, a plate of croissants, a coffee cup, a bowl
// of lemons, a small potted plant and a coffee grinder — with the
// one deliberate change the user asked for: the espresso machine
// sits at the WEST end of the bar (by the door), not the east end
// where the close-up has it.
//
// Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`): the
// countertop band deepened from 22px to 30px so the white tile
// surface reads as a surface in the dollhouse view, and the items
// sit on it visibly from the front (BAR_ITEM_BASE_DY is 34 now,
// was 26). The front panel moved down with it (y + 40) and the
// nameplate to y + 51. The bar zone is still untouched — same
// rect, label, solid, interact — and Lola's bar, the patio and
// the upstairs are unchanged.
//
// The module reads globalThis.localStorage (guarded) — tests install
// the same Map-backed stub the bread-shop tests use.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { agora } from '../src/village/layouts/agora.js';
import { bar } from '../src/village/layouts/bar.js';
import { RoomLayout } from '../src/village/RoomLayout.js';
import {
  BAR_REDESIGN_MARKER,
  BAR_COUNTER_RECT,
  BAR_TILE,
  BAR_TILE_GROUT,
  BAR_BASE,
  BAR_PANEL,
  BAR_TRIM,
  BAR_ITEMS,
  BAR_ITEM_BASE_DY,
  BAR_ITEM_MAX_HEIGHT,
} from '../src/village/barCounter.js';
import { MILO_POSITION, MILO_DRINKS } from '../src/village/miloState.js';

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
    'fillTriangle', 'strokeTriangle', 'fillPoints', 'strokePoints', 'arc', 'setDepth', 'setScrollFactor', 'setOrigin',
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

function fillRectIn(gfx, color, x0, y0, x1, y1) {
  return fillRects(gfx, color).filter((c) => {
    const [x, y, w, h] = c.args;
    return x >= x0 && y >= y0 && x + w <= x1 && y + h <= y1;
  });
}

function lineBetweens(gfx, width, color) {
  return gfx.calls.filter(
    (c) => c.method === 'lineBetween' && c.line && c.line.width === width && c.line.color === color,
  );
}

const BAR = BAR_COUNTER_RECT; // { x: 280, y: 210, w: 600, h: 64 }
const groundZones = () => agora.floors[0].zones;
const counterZone = () => groundZones().find((z) => z.type === 'counter');

describe('marker + palette', () => {
  it('carries the kit marker', () => {
    expect(BAR_REDESIGN_MARKER).toBe('sq-agora-bar-redesign-v1');
  });

  it('uses the close-up colours — white tile, orange base, yellow panel', () => {
    expect(BAR_TILE).toBe(0xfdfdf6);
    expect(BAR_TILE_GROUT).toBe(0xcfc8b8);
    expect(BAR_BASE).toBe(0xe07840);
    expect(BAR_PANEL).toBe(0xf6b649);
    expect(BAR_TRIM).toBe(0xb85c2e);
  });

  it('the bar rect the items are laid out against is the real bar', () => {
    expect(BAR).toMatchObject({ x: 280, y: 210, w: 600, h: 64 });
  });
});

describe('counter items — west to east, espresso machine at the west end', () => {
  const EXPECTED_ORDER = [
    'espresso-machine',
    'jars',
    'cake-stand',
    'croissant-plate',
    'coffee-cup',
    'lemon-bowl',
    'potted-plant',
    'grinder',
  ];

  it('has all eight items from the picture, in the picture order', () => {
    expect(BAR_ITEMS.map((i) => i.id)).toEqual(EXPECTED_ORDER);
  });

  it('the espresso machine is the westernmost item on the bar', () => {
    expect(BAR_ITEMS[0].id).toBe('espresso-machine');
    const minCx = Math.min(...BAR_ITEMS.map((i) => i.cx));
    expect(BAR_ITEMS[0].cx).toBe(minCx);
    expect(BAR_ITEMS[0].cx).toBeLessThan(BAR_ITEMS[1].cx);
  });

  it('the grinder is the easternmost item on the bar', () => {
    const last = BAR_ITEMS[BAR_ITEMS.length - 1];
    expect(last.id).toBe('grinder');
    expect(last.cx).toBe(Math.max(...BAR_ITEMS.map((i) => i.cx)));
  });

  it('item centres run strictly west to east and stay on the bar', () => {
    for (let i = 1; i < BAR_ITEMS.length; i += 1) {
      expect(BAR_ITEMS[i].cx).toBeGreaterThan(BAR_ITEMS[i - 1].cx);
    }
    for (const item of BAR_ITEMS) {
      expect(item.cx).toBeGreaterThanOrEqual(BAR.x);
      expect(item.cx).toBeLessThanOrEqual(BAR.x + BAR.w);
    }
  });

  it('no item rises above the wall/floor ink line at y 200', () => {
    const top = BAR.y + BAR_ITEM_BASE_DY - BAR_ITEM_MAX_HEIGHT;
    expect(top).toBeGreaterThanOrEqual(201);
  });

  it('the coffee cup sits right in front of Milo', () => {
    const cup = BAR_ITEMS.find((i) => i.id === 'coffee-cup');
    expect(cup.cx).toBe(MILO_POSITION.x);
  });
});

describe('bar zone + Milo untouched — function is unchanged', () => {
  it('the counter zone is exactly where it was', () => {
    expect(counterZone()).toMatchObject({
      x: 280, y: 210, w: 600, h: 64,
      label: '☕ Coffee Bar', solid: true, interact: true,
    });
  });

  it('the zone still satisfies the bar-buy detection predicate', () => {
    // VillageScene._nearestBar matches type 'counter' + /bar/i in
    // the label, within 110px — the range lives in the scene, which
    // this kit does not touch.
    const z = counterZone();
    expect(z.type).toBe('counter');
    expect(/bar/i.test(z.label || '')).toBe(true);
  });

  it('Milo is still behind the bar, and her drinks are still 2 coins', () => {
    expect(MILO_POSITION).toMatchObject({ x: 580, y: 300 });
    expect(MILO_POSITION.y).toBeGreaterThan(BAR.y + BAR.h);
    expect(MILO_POSITION.x).toBeGreaterThanOrEqual(BAR.x);
    expect(MILO_POSITION.x).toBeLessThanOrEqual(BAR.x + BAR.w);
    expect(MILO_DRINKS.map((d) => d.id)).toEqual(['coffee', 'cocoa', 'iced-coffee']);
    for (const drink of MILO_DRINKS) expect(drink.price).toBe(2);
  });

  it('the employee zone for Milo is still in the layout', () => {
    const milo = groundZones().find((z) => z.type === 'employee' && z.label === 'Milo');
    expect(milo).toMatchObject({ x: 580, y: 300, label: 'Milo', sprite: 'milo' });
  });
});

describe('drawn look — recording graphics on the Agora ground floor', () => {
  it('paints the orange base over the whole counter rect', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const base = fillRects(gfx, BAR_BASE).find(
      (c) => c.args[0] === BAR.x && c.args[1] === BAR.y && c.args[2] === BAR.w && c.args[3] === BAR.h,
    );
    expect(base, 'orange base fill (280, 210, 600, 64)').toBeDefined();
  });

  it('paints the white tile countertop band across the top', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const tile = fillRects(gfx, BAR_TILE).find(
      (c) => c.args[0] === BAR.x + 4 && c.args[1] === BAR.y + 4
        && c.args[2] === BAR.w - 8 && c.args[3] === 30,
    );
    expect(tile, 'white tile band (284, 214, 592, 30)').toBeDefined();
  });

  it('draws the grout grid on the tile band', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const grout = lineBetweens(gfx, 1, BAR_TILE_GROUT).filter((c) => {
      const [x1, y1, x2, y2] = c.args;
      return y1 >= BAR.y + 4 && y2 <= BAR.y + 34 && x1 >= BAR.x && x2 <= BAR.x + BAR.w;
    });
    // Verticals every 30px across the band + one horizontal line.
    expect(grout.length).toBeGreaterThanOrEqual(10);
    const horizontal = grout.filter((c) => c.args[1] === c.args[3]);
    expect(horizontal.length).toBe(1);
    expect(horizontal[0].args[1]).toBe(BAR.y + 19);
  });

  it('paints the yellow front panel, inset on the orange base', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const panel = fillRects(gfx, BAR_PANEL).find(
      (c) => c.args[0] === BAR.x + 70 && c.args[1] === BAR.y + 40
        && c.args[2] === BAR.w - 140 && c.args[3] === 22,
    );
    expect(panel, 'yellow panel (350, 250, 460, 22)').toBeDefined();
  });

  it('paints the darker orange trim along the bottom edge', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const trim = fillRects(gfx, BAR_TRIM).find(
      (c) => c.args[0] === BAR.x && c.args[1] === BAR.y + BAR.h - 6
        && c.args[2] === BAR.w && c.args[3] === 6,
    );
    expect(trim, 'bottom trim (280, 268, 600, 6)').toBeDefined();
  });

  it('the old cream tile band is gone from the counter', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const cream = fillRectIn(gfx, 0xfdf3d8, BAR.x, BAR.y, BAR.x + BAR.w, BAR.y + BAR.h);
    expect(cream).toHaveLength(0);
  });

  it('the espresso machine body is the westernmost dark item on the bar', () => {
    const { gfx } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    // Dark bodies in the counter's item band (y 212..244): the
    // espresso machine (body 46x22 at cx 310) and the grinder
    // (body 30x20 at cx 805). The band moved down with the deeper
    // tile band (BAR_ITEM_BASE_DY 34): machine body y 222..244,
    // grinder body y 224..244.
    const dark = fillRects(gfx, 0x2b2b33).filter((c) => {
      const [x, y, w, h] = c.args;
      return x >= BAR.x && x + w <= BAR.x + BAR.w && y >= 200 && y + h <= BAR.y + 34;
    });
    expect(dark.length).toBeGreaterThanOrEqual(2);
    const centres = dark.map((c) => c.args[0] + c.args[2] / 2).sort((a, b) => a - b);
    expect(centres[0]).toBe(310);
    expect(centres[centres.length - 1]).toBe(805);
    const machine = dark.find((c) => c.args[0] === 287 && c.args[1] === 222 && c.args[2] === 46 && c.args[3] === 22);
    expect(machine, 'espresso machine body (287, 222, 46, 22)').toBeDefined();
    const grinder = dark.find((c) => c.args[0] === 790 && c.args[1] === 224 && c.args[2] === 30 && c.args[3] === 20);
    expect(grinder, 'grinder body (790, 224, 30, 20)').toBeDefined();
  });

  it('the counter still joins the interact zones (buying still works)', () => {
    const { layout } = drawLayoutWithRecorder('agora-houston', 'Agora', agora, 0);
    const barZone = layout.interactZones.find(
      (z) => z.type === 'counter' && z.label === '☕ Coffee Bar',
    );
    expect(barZone).toBeDefined();
    expect(barZone).toMatchObject({ x: 280, y: 210, w: 600, h: 64 });
  });
});

describe('other rooms unchanged', () => {
  it("Lola's bar keeps its old counter — no white tile, no yellow panel", () => {
    const { gfx } = drawLayoutWithRecorder('lolas-depot', "Lola's Depot", bar, 0);
    // Lola's counter is (420, 140, 760x64).
    const panel = fillRectIn(gfx, BAR_PANEL, 420, 140, 1180, 204);
    expect(panel).toHaveLength(0);
    const tile = fillRectIn(gfx, BAR_TILE, 420, 140, 1180, 204);
    expect(tile).toHaveLength(0);
  });

  it('the Agora upstairs and patio have no counter at all', () => {
    expect(agora.floors[1].zones.some((z) => z.type === 'counter')).toBe(false);
    expect(agora.floors[2].zones.some((z) => z.type === 'counter')).toBe(false);
  });
});
