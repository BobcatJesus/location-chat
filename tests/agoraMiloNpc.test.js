// agoraMiloNpc.test.js — Milo NPC v1 (`sq-milo-npc-v1`).
//
// Milo is the Agora's barista: a full-body illustrated person behind
// the coffee bar on the ground floor only, who players talk to (click
// or E) for her dialogue — portrait, lines, and the bar's drinks
// (coffee, cocoa, iced coffee, 2 coins each). Talking to her IS the
// hello for "Say Hello to the Bartender" in the Agora; the Lola's
// quest is untouched. She replaces the old patrolling "Barista"
// animal avatar — there is no second bartender.
//
// The image story, asserted here: the source illustration has a brown
// textured background (NOT transparent). The in-world sprite is the
// same figure with the background stripped to transparency (a
// transparent PNG), so Milo never renders as a brown box standing in
// the room; the same file is her dialogue portrait (on a warm
// backdrop in the panel). The test decodes the PNG and checks the
// corners are fully transparent and the figure itself is opaque.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { agora } from '../src/village/layouts/agora.js';
import { bar } from '../src/village/layouts/bar.js';
import { QUESTS } from '../src/village/quests.js';
import { QuestManager } from '../src/village/QuestManager.js';
import { BAR_DRINK_COST } from '../src/village/CoinWallet.js';
import {
  MILO_MARKER,
  MILO_SPRITE_KEY,
  MILO_SPRITE_PATH,
  MILO_SPRITE_W,
  MILO_SPRITE_H,
  MILO_POSITION,
  MILO_DISPLAY_HEIGHT,
  MILO_DISPLAY_WIDTH,
  MILO_CLICK_RADIUS,
  MILO_TALK_RADIUS,
  MILO_ORDER_RADIUS,
  MILO_LINES,
  MILO_DRINKS,
  MILO_BROKE_LINE,
  miloGreeting,
  isMiloNpc,
  isMiloZone,
} from '../src/village/miloState.js';

function groundZones() {
  return agora.floors[0].zones;
}

function employeesOf(floor) {
  return (floor.zones || []).filter((z) => z.type === 'employee');
}

describe('Milo behind the coffee bar', () => {
  it('carries the v1 marker', () => {
    expect(MILO_MARKER).toBe('sq-milo-npc-v1');
  });

  it('stands at the coffee bar on the Agora ground floor, and only there', () => {
    const milos = employeesOf(agora.floors[0]).filter((z) => z.label === 'Milo');
    expect(milos).toHaveLength(1);
    const milo = milos[0];
    expect(milo.sprite).toBe(MILO_SPRITE_KEY);
    expect(milo.x).toBe(MILO_POSITION.x);
    expect(milo.y).toBe(MILO_POSITION.y);
    // She stays at the bar — no patrol (the old Barista wandered).
    expect(milo.patrol).toBeUndefined();
    // The old Barista is gone: no second bartender in the Agora.
    expect(employeesOf(agora.floors[0]).map((z) => z.label)).not.toContain('Barista');
    expect(isMiloZone(milo)).toBe(true);
  });

  it('is inside the new 1200x700 ground floor and behind the bar', () => {
    // Shrink + Walls v1: walkable boundary x 200..1100, y 200..650.
    expect(MILO_POSITION.x).toBeGreaterThanOrEqual(200);
    expect(MILO_POSITION.x).toBeLessThanOrEqual(1100);
    expect(MILO_POSITION.y).toBeGreaterThanOrEqual(200);
    expect(MILO_POSITION.y).toBeLessThanOrEqual(650);
    // The coffee bar counter is (280, 210, 600x64): she stands just
    // south of its south edge (274), inside its x range — behind it.
    const counter = groundZones().find((z) => z.type === 'counter' && /coffee bar/i.test(z.label || ''));
    expect(counter).toBeDefined();
    expect(counter.x).toBe(280);
    expect(counter.y).toBe(210);
    expect(counter.w).toBe(600);
    expect(counter.h).toBe(64);
    expect(MILO_POSITION.y).toBeGreaterThan(counter.y + counter.h);
    expect(MILO_POSITION.x).toBeGreaterThanOrEqual(counter.x);
    expect(MILO_POSITION.x).toBeLessThanOrEqual(counter.x + counter.w);
  });

  it('does not appear on the upstairs or the patio', () => {
    // Agora floors: 0 ground, 1 upstairs, 2 patio (outdoor).
    expect(agora.floors).toHaveLength(3);
    expect(employeesOf(agora.floors[1])).toHaveLength(0);
    expect(employeesOf(agora.floors[2])).toHaveLength(0);
  });

  it('does not appear in any other room (Lola\'s keeps its own bartender)', () => {
    const lolas = employeesOf(bar.floors[0]);
    expect(lolas.map((z) => z.label)).toContain('Bartender');
    expect(lolas.filter((z) => z.label === 'Milo')).toHaveLength(0);
    expect(lolas.every((z) => !isMiloZone(z))).toBe(true);
  });

  it('is a person-sized figure, not a chibi', () => {
    // Taller than the ~56px chibi animals, small enough for the bar.
    // Walls image v2.1 (`sq-agora-walls-image-v2.1`): 96 -> 120, so
    // her head top (300 - 120 = 180) sits in front of the north
    // panel's transparent Milo mask, against the wall above the
    // counter, instead of a 4px sliver under the panel's bottom.
    expect(MILO_DISPLAY_HEIGHT).toBe(120);
    expect(MILO_DISPLAY_WIDTH).toBe(Math.round((120 * MILO_SPRITE_W) / MILO_SPRITE_H));
    expect(MILO_DISPLAY_WIDTH).toBeLessThan(MILO_DISPLAY_HEIGHT);
    // Radii: click on her body, talk from the bar, order from the bar.
    expect(MILO_CLICK_RADIUS).toBe(60);
    expect(MILO_TALK_RADIUS).toBe(150);
    expect(MILO_ORDER_RADIUS).toBe(170);
  });
});

describe('Milo\'s lines and drinks', () => {
  it('has several short bartender lines in her voice', () => {
    expect(MILO_LINES.length).toBeGreaterThanOrEqual(3);
    for (const line of MILO_LINES) {
      expect(typeof line).toBe('string');
      expect(line.length).toBeGreaterThan(0);
      expect(line.length).toBeLessThanOrEqual(100);
    }
    expect(MILO_LINES[0]).toMatch(/welcome to the Agora/i);
    expect(MILO_BROKE_LINE).toMatch(/2 coins/);
  });

  it('rotates her greeting line', () => {
    expect(miloGreeting(0)).toBe(MILO_LINES[0]);
    expect(miloGreeting(1)).toBe(MILO_LINES[1]);
    expect(miloGreeting(MILO_LINES.length)).toBe(MILO_LINES[0]);
  });

  it('serves the bar\'s drinks at the bar\'s price (2 coins each)', () => {
    expect(MILO_DRINKS.map((d) => d.id)).toEqual(['coffee', 'cocoa', 'iced-coffee']);
    expect(BAR_DRINK_COST).toBe(2);
    for (const drink of MILO_DRINKS) {
      expect(drink.price).toBe(BAR_DRINK_COST);
    }
  });

  it('identifies Milo NPCs by name, and only Milo', () => {
    expect(isMiloNpc({ name: 'Milo' })).toBe(true);
    expect(isMiloNpc({ name: 'Bartender' })).toBe(false);
    expect(isMiloNpc({ name: 'Barista' })).toBe(false);
    expect(isMiloNpc(null)).toBe(false);
  });

  it('loads her sprite from the game\'s asset folder', () => {
    expect(MILO_SPRITE_KEY).toBe('milo');
    expect(MILO_SPRITE_PATH).toBe('/assets/sprites/milo.png');
  });
});

describe('"Say Hello to the Bartender" from Milo', () => {
  it('adds an Agora-scoped hello quest and leaves Lola\'s alone', () => {
    const miloQuest = QUESTS.find((q) => q.id === 'say-hi-milo');
    expect(miloQuest).toMatchObject({
      title: 'Say Hello to the Bartender',
      roomId: 'agora-houston',
      event: 'bartender-talk',
      target: 1,
      rewardCoins: 3,
    });
    const lolasQuest = QUESTS.find((q) => q.id === 'first-round');
    expect(lolasQuest).toMatchObject({ roomId: 'lolas-depot', event: 'bartender-talk' });
    // The Errand's first step now names Milo at the Agora too.
    const errand = QUESTS.find((q) => q.id === 'bartenders-errand');
    expect(errand.stepLabels[0]).toMatch(/Milo/);
    expect(errand.stepLabels[0]).toMatch(/Lola/);
  });

  it('talking to her in the Agora completes the Agora quest, not Lola\'s', () => {
    const qm = new QuestManager(fakeScene('agora-houston'));
    qm.domHud = true;
    qm.refresh();
    qm.recordEvent('bartender-talk');
    expect(qm.saved['say-hi-milo']?.completed).toBe(true);
    expect(qm.saved['first-round']).toBeUndefined();
  });

  it('talking to the bartender at Lola\'s completes Lola\'s quest, not Milo\'s', () => {
    const qm = new QuestManager(fakeScene('lolas-depot'));
    qm.domHud = true;
    qm.refresh();
    qm.recordEvent('bartender-talk');
    expect(qm.saved['first-round']?.completed).toBe(true);
    expect(qm.saved['say-hi-milo']).toBeUndefined();
  });
});

// Fake scene in the celebration tests' shape: localStorage is
// undefined under vitest's node env, so QuestManager's save/load
// no-ops and each manager is fresh.
function fakeScene(roomId) {
  return {
    roomId,
    socket: null,
    time: { delayedCall: () => ({ remove() {} }) },
    cafeCat: { asleep: false },
  };
}

describe('Milo sprite: no brown box', () => {
  // Minimal PNG decoder: 8-bit, colour type 6 (RGBA), non-interlaced.
  // Enough to read the alpha channel the transparency depends on.
  function decodePngRgba8(buf) {
    let pos = 8;
    let width;
    let height;
    let bitDepth;
    let colorType;
    let interlace;
    const idat = [];
    while (pos < buf.length) {
      const len = buf.readUInt32BE(pos);
      const type = buf.toString('ascii', pos + 4, pos + 8);
      const data = buf.subarray(pos + 8, pos + 8 + len);
      if (type === 'IHDR') {
        width = data.readUInt32BE(0);
        height = data.readUInt32BE(4);
        bitDepth = data[8];
        colorType = data[9];
        interlace = data[12];
      } else if (type === 'IDAT') {
        idat.push(data);
      } else if (type === 'IEND') {
        break;
      }
      pos += 12 + len;
    }
    if (bitDepth !== 8 || colorType !== 6) {
      throw new Error(`unsupported PNG: bitDepth ${bitDepth} colorType ${colorType}`);
    }
    if (interlace !== 0) throw new Error('interlaced PNG not supported by this test decoder');
    const raw = inflateSync(Buffer.concat(idat));
    const stride = width * 4;
    const out = Buffer.alloc(width * height * 4);
    let p = 0;
    for (let y = 0; y < height; y++) {
      const filter = raw[p++];
      const row = raw.subarray(p, p + stride);
      p += stride;
      const prev = y === 0 ? null : out.subarray((y - 1) * stride, y * stride);
      const cur = out.subarray(y * stride, (y + 1) * stride);
      for (let x = 0; x < stride; x++) {
        const a = x >= 4 ? cur[x - 4] : 0;
        const b = prev ? prev[x] : 0;
        const c = prev && x >= 4 ? prev[x - 4] : 0;
        const v = row[x];
        let recon;
        switch (filter) {
          case 0: recon = v; break;
          case 1: recon = (v + a) & 0xff; break;
          case 2: recon = (v + b) & 0xff; break;
          case 3: recon = (v + ((a + b) >> 1)) & 0xff; break;
          case 4: {
            const pa = Math.abs(b - c);
            const pb = Math.abs(a - c);
            const pc = Math.abs(a + b - 2 * c);
            const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
            recon = (v + pr) & 0xff;
            break;
          }
          default: throw new Error(`unknown PNG filter ${filter}`);
        }
        cur[x] = recon;
      }
    }
    return { width, height, data: out };
  }

  function alphaAt(img, x, y) {
    return img.data[(y * img.width + x) * 4 + 3];
  }

  it('is a transparent 260x768 RGBA PNG — not the 1024x1536 source with its brown background', () => {
    const path = fileURLToPath(new URL('../public/assets/sprites/milo.png', import.meta.url));
    const img = decodePngRgba8(readFileSync(path));
    expect(img.width).toBe(MILO_SPRITE_W);
    expect(img.height).toBe(MILO_SPRITE_H);
    expect(img.width).toBe(260);
    expect(img.height).toBe(768);
    // The source illustration is 1024x1536 with an opaque brown
    // background; the in-world sprite is the cropped, background-
    // stripped figure, so it can never be a brown box.
    expect(img.width).not.toBe(1024);
  });

  it('has fully transparent corners — no background box around her', () => {
    const path = fileURLToPath(new URL('../public/assets/sprites/milo.png', import.meta.url));
    const img = decodePngRgba8(readFileSync(path));
    for (const [cx, cy] of [[0, 0], [259, 0], [0, 767], [259, 767]]) {
      for (let dx = 0; dx < 10; dx++) {
        for (let dy = 0; dy < 10; dy++) {
          const x = cx === 0 ? dx : cx - dx;
          const y = cy === 0 ? dy : cy - dy;
          expect(alphaAt(img, x, y)).toBe(0);
        }
      }
    }
  });

  it('actually has a figure in it — her torso is opaque', () => {
    const path = fileURLToPath(new URL('../public/assets/sprites/milo.png', import.meta.url));
    const img = decodePngRgba8(readFileSync(path));
    expect(alphaAt(img, 130, 384)).toBe(255);
  });
});
