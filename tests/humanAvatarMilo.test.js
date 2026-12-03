// humanAvatarMilo.test.js — Milo as a playable HUMAN avatar
// (`sq-human-avatar-milo-v1`).
//
// The user wants to try a human player avatar in the Agora
// Practice Room: the bunny chibi came out very, very tiny next to
// the illustration furniture, and the question is what a person
// looks like at game scale. The answer reuses the Milo NPC's own
// transparent full-body sprite (public/assets/sprites/milo.png —
// the illustration with its brown background stripped) as a 9th
// picker model, at the NPC's exact display height.
//
// Yardstick (per the user's clarification): the player human
// avatar matches the barista — MILO_DISPLAY_HEIGHT (120) in
// live rooms. In the practice room she is 244px
// (PRACTICE_MILO_PLAYER_TARGET_HEIGHT, `sq-human-avatar-milo-v1.3`):
// head-matched to the PAINTED Milo behind the bar (painted head
// 108px × 0.55 = 59.4 world px; sprite head 183/751 of the
// figure). v1.1's 285px (sprite head mis-measured at 161)
// overshot on screen — screenshot `image-f346ece7.png`: legs
// filling the frame, one shoe as big as the painted Milo's head.
// v1.2's 180px met in the middle by masking the painted Milo out
// and putting a code NPC at the bar — reverted in v1.3 at the
// user's word: the original painted barista stays, a code sprite
// there is a cut-out that does not sit in the bar environment.
// At 120 her head was ~29px in world — about half the painted
// Milo, screenshot `image-6fbbe6c5.png`.
//
// Wiring is the standard pattern (avatarModels.js header): one
// AVATAR_MODELS entry (the picker renders the list, so Milo
// appears there with no picker change), frame keys/paths in
// avatarTextures.js, a MiloAvatar class, and a factory branch.
// The live Agora, patio, upstairs and Lola's are untouched —
// the only shared changes are additive, and the 8 chibi models
// keep their order, ids and heights.

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { inflateSync } from 'node:zlib';
import {
  AVATAR_MODELS,
  AVATAR_MODEL_MAP,
  normalizeAvatarModel,
  getAvatarModelEntry,
} from '../src/game/entities/avatarModels.js';
import {
  AVATAR_FRAME_KEYS,
  AVATAR_FRAME_PATHS,
} from '../src/game/entities/avatarTextures.js';
import {
  MILO_MARKER,
  MILO_SPRITE_KEY,
  MILO_SPRITE_PATH,
  MILO_SPRITE_W,
  MILO_SPRITE_H,
  MILO_DISPLAY_HEIGHT,
  MILO_DISPLAY_WIDTH,
  MILO_PLAYER_AVATAR_MARKER,
  MILO_PLAYER_AVATAR_TARGET_HEIGHT,
  MILO_PLAYER_AVATAR_V11_MARKER,
  MILO_PLAYER_AVATAR_V13_MARKER,
  PAINTED_MILO_HEAD_PX,
  MILO_SPRITE_HEAD_PX,
  MILO_SPRITE_FIGURE_PX,
  PRACTICE_MILO_PLAYER_TARGET_HEIGHT,
} from '../src/village/miloState.js';
import {
  PRACTICE_ROOM_MARKER,
  PRACTICE_ROOM_SCALE,
  PRACTICE_ROOM_W,
  PRACTICE_ROOM_H,
  PRACTICE_WEST_DOOR_EXIT,
  agoraPractice,
} from '../src/village/layouts/agoraPractice.js';
import { pickLayout } from '../src/village/layoutPicker.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = (...parts) => readFileSync(join(HERE, '..', 'src', ...parts), 'utf8');
const MILO_PNG_ABS = join(HERE, '..', 'public', MILO_SPRITE_PATH.replace(/^\//, ''));

// Minimal PNG decoder: 8-bit, colour type 6 (RGBA),
// non-interlaced — same decoder shape as the Milo NPC tests.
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

function opaqueBBox(img) {
  let minX = img.width;
  let minY = img.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (alphaAt(img, x, y) > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

describe('human avatar marker + yardstick', () => {
  it('carries the v1 marker', () => {
    expect(MILO_PLAYER_AVATAR_MARKER).toBe('sq-human-avatar-milo-v1');
    expect(MILO_MARKER).toBe('sq-milo-npc-v1');
  });

  it('player target height IS the Milo NPC display height — 120, exact', () => {
    expect(MILO_DISPLAY_HEIGHT).toBe(120);
    expect(MILO_PLAYER_AVATAR_TARGET_HEIGHT).toBe(MILO_DISPLAY_HEIGHT);
    expect(MILO_PLAYER_AVATAR_TARGET_HEIGHT).toBe(120);
    // The NPC's own figure width follows the same aspect.
    expect(MILO_DISPLAY_WIDTH).toBe(Math.round((120 * MILO_SPRITE_W) / MILO_SPRITE_H));
  });

  it('matches the painted Milo in the practice room — by the HEAD, not the visible torso', () => {
    // v1.3 (`sq-human-avatar-milo-v1.3`): the painted Milo stays
    // behind the bar, and the player is head-matched to her.
    // Painted head 108px × 0.55 = 59.4 world px; sprite head
    // 183/751 of the figure, so a 244px player head is
    // 244 × 183/751 ≈ 59.5 world px — the same head, within a
    // pixel. v1.2's 180px common height (masked-out painted Milo
    // + code NPC) is reverted and gone.
    expect(PAINTED_MILO_HEAD_PX).toBe(108);
    expect(MILO_SPRITE_HEAD_PX).toBe(183);
    expect(MILO_SPRITE_FIGURE_PX).toBe(751);
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).toBe(244);
    expect(MILO_PLAYER_AVATAR_V13_MARKER).toBe('sq-human-avatar-milo-v1.3');
    const playerHeadHeight = (MILO_SPRITE_HEAD_PX / MILO_SPRITE_FIGURE_PX)
      * PRACTICE_MILO_PLAYER_TARGET_HEIGHT;
    const paintedHeadWorld = PAINTED_MILO_HEAD_PX * PRACTICE_ROOM_SCALE;
    expect(playerHeadHeight).toBeCloseTo(paintedHeadWorld, 0);
    // The old heights fail the match: 120 was about half the
    // painted Milo (screenshot `image-6fbbe6c5.png`), 285 was
    // giant (screenshot `image-f346ece7.png`), and 180 was the
    // v1.2 meeting point with a replaced barista (screenshot
    // `image-f082c631.png`).
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).not.toBe(285);
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).not.toBe(120);
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).not.toBe(180);
    // The live height is unchanged: player still matches the
    // live NPC at 120 there (see the test above).
    const img = decodePngRgba8(readFileSync(MILO_PNG_ABS));
    const figure = opaqueBBox(img);
    expect(figure.h).toBe(751);
    const liveFigureHeight = (figure.h / MILO_SPRITE_H) * MILO_PLAYER_AVATAR_TARGET_HEIGHT;
    expect(liveFigureHeight).toBeCloseTo(117.3, 1);
    // And she is NOT chibi scale at either height: bunny is 64.
    expect(liveFigureHeight).toBeGreaterThan(100);
  });
});

describe('Milo in the avatar picker', () => {
  it('is a 9th model, appended after the 8 chibis, order unchanged', () => {
    expect(AVATAR_MODELS.map((m) => m.id)).toEqual([
      'og', 'bunny', 'turtle', 'snake', 'sheep', 'wisp', 'bat', 'gator', 'milo',
    ]);
    expect(AVATAR_MODELS).toHaveLength(9);
    expect(AVATAR_MODEL_MAP.milo).toBeDefined();
  });

  it('points its preview at the shared Milo sprite', () => {
    const entry = AVATAR_MODEL_MAP.milo;
    expect(entry.label).toBe('Milo (Human)');
    expect(entry.previewSrc).toBe(MILO_SPRITE_PATH);
    expect(entry.previewSrc).toBe('/assets/sprites/milo.png');
    expect(existsSync(MILO_PNG_ABS)).toBe(true);
  });

  it('normalizes milo ids and leaves the legacy aliases alone', () => {
    expect(normalizeAvatarModel('milo')).toBe('milo');
    expect(normalizeAvatarModel('Milo')).toBe('milo');
    expect(normalizeAvatarModel('milo-avatar')).toBe('milo');
    expect(normalizeAvatarModel('barista')).toBe('milo');
    expect(getAvatarModelEntry('milo').id).toBe('milo');
    // 'human' / 'human-chibi' predate the Milo avatar and some
    // saved profiles carry them meaning the old human-chibi
    // fallback — they must NOT flip to Milo.
    expect(normalizeAvatarModel('human')).toBe('bunny');
    expect(normalizeAvatarModel('human-chibi')).toBe('bunny');
    expect(normalizeAvatarModel('hoodie')).toBe('bunny');
    expect(normalizeAvatarModel('nonsense')).toBe('bunny');
  });
});

describe('Milo avatar frames: the shared transparent sprite', () => {
  it('has front/back/side keys, two steps each, distinct from the NPC key', () => {
    expect(Object.keys(AVATAR_FRAME_KEYS.milo).sort()).toEqual(['back', 'front', 'side']);
    for (const dir of ['front', 'back', 'side']) {
      expect(AVATAR_FRAME_KEYS.milo[dir]).toHaveLength(2);
      for (const key of AVATAR_FRAME_KEYS.milo[dir]) {
        expect(key.startsWith('milo-')).toBe(true);
        expect(key).not.toBe(MILO_SPRITE_KEY);
      }
    }
  });

  it('loads every frame from the NPC sprite path — one shared asset', () => {
    for (const dir of ['front', 'back', 'side']) {
      expect(AVATAR_FRAME_PATHS.milo[dir]).toEqual([MILO_SPRITE_PATH, MILO_SPRITE_PATH]);
    }
    // No second copy of the Milo image for the avatar: the asset
    // lives once, at the NPC's path.
    expect(AVATAR_FRAME_PATHS.milo.front[0]).toBe('/assets/sprites/milo.png');
  });

  it('is the 260x768 transparent cut-out, whole figure, no brown box', () => {
    const img = decodePngRgba8(readFileSync(MILO_PNG_ABS));
    expect(img.width).toBe(MILO_SPRITE_W);
    expect(img.height).toBe(MILO_SPRITE_H);
    expect(img.width).toBe(260);
    expect(img.height).toBe(768);
    // Transparent corners — the brown background is gone.
    for (const [cx, cy] of [[0, 0], [259, 0], [0, 767], [259, 767]]) {
      for (let dx = 0; dx < 10; dx++) {
        for (let dy = 0; dy < 10; dy++) {
          const x = cx === 0 ? dx : cx - dx;
          const y = cy === 0 ? dy : cy - dy;
          expect(alphaAt(img, x, y)).toBe(0);
        }
      }
    }
    // Whole figure kept: beanie top to shoes, torso opaque.
    const figure = opaqueBBox(img);
    expect(figure.y).toBeLessThanOrEqual(20);
    expect(figure.y + figure.h).toBeGreaterThanOrEqual(760);
    expect(alphaAt(img, 130, 384)).toBe(255);
  });
});

describe('MiloAvatar class + factory wiring', () => {
  it('MiloAvatar extends the base class at the NPC height', () => {
    const src = SRC('game', 'entities', 'MiloAvatar.js');
    expect(src).toContain('sq-human-avatar-milo-v1');
    expect(src).toContain('extends SpriteAvatarBase');
    expect(src).toContain('frameKeys: AVATAR_FRAME_KEYS.milo');
    // v1.3: the height is resolved per room, not hardcoded —
    // 244 in the practice room (head-matched to the painted
    // Milo), 120 in live rooms.
    expect(src).toContain('targetHeight: resolveTargetHeight(scene, options)');
    expect(src).toContain('PRACTICE_MILO_PLAYER_TARGET_HEIGHT');
    expect(src).toContain("from '../../village/miloState.js'");
  });

  it('MiloAvatar parks the name label above her head, not mid-torso', () => {
    const src = SRC('game', 'entities', 'MiloAvatar.js');
    // Base class uses a chibi-tuned 42px; a 120px person needs
    // targetHeight + 8 (the NPC's own label rule).
    // Milo Sit v1 (`sq-milo-sit-v1`): while seated the label parks
    // over the SEATED head instead (sit display height + 8), so
    // the standing rule now reads through a `height` local — the
    // standing value is unchanged.
    // Milo Sit v1.2 (`sq-milo-sit-v1.2`): the seated height is the
    // CURRENT pose's (chair or couch), via _sitDisplayHeight().
    expect(src).toContain('_getLabelYOffset()');
    expect(src).toContain('const height = this._sitting ? this._sitDisplayHeight() : this._targetHeight;');
    expect(src).toContain('Math.round(height * this._getVisualScale() + 8)');
  });

  it('avatarFactory routes milo to MiloAvatar', () => {
    const src = SRC('game', 'entities', 'avatarFactory.js');
    expect(src).toContain('sq-human-avatar-milo-v1');
    expect(src).toContain("avatarModel === 'milo'");
    expect(src).toContain("import('./MiloAvatar.js')");
  });

  it('drink animations meet her face, not her chest', () => {
    const src = SRC('game', 'entities', 'SpriteAvatarBase.js');
    // Both FILL maps (playDrink + playWaterDrink) carry Milo.
    const matches = src.match(/milo: 0\.96/g) || [];
    expect(matches.length).toBe(2);
    // faceY = -round(120 * 0.96 * 0.8) = -92: eyes ~28px from
    // the top of a 120px figure, mouth just below.
    expect(-Math.round(120 * 0.96 * 0.8)).toBe(-92);
  });
});

describe('chibi avatars unchanged', () => {
  it('bunny and the base default keep their heights', () => {
    const modular = SRC('game', 'entities', 'ModularAvatar.js');
    expect(modular).toContain('frameKeys: AVATAR_FRAME_KEYS.bunny');
    expect(modular).toContain('targetHeight: 64');
    const base = SRC('game', 'entities', 'SpriteAvatarBase.js');
    expect(base).toContain('targetHeight = 52');
  });

  it('the picker list and the factory still cover all 8 chibis', () => {
    for (const id of ['og', 'bunny', 'turtle', 'snake', 'sheep', 'wisp', 'bat', 'gator']) {
      expect(AVATAR_MODEL_MAP[id]).toBeDefined();
      expect(AVATAR_FRAME_KEYS[id] || id === 'og').toBeTruthy();
    }
    const factory = SRC('game', 'entities', 'avatarFactory.js');
    for (const file of ['OgDemonAvatar.js', 'ModularAvatar.js', 'TurtleAvatar.js', 'SnakeAvatar.js', 'SheepAvatar.js', 'WispAvatar.js', 'BatAvatar.js', 'GatorAvatar.js']) {
      expect(factory).toContain(file);
    }
  });
});

describe('practice room still works with a human avatar', () => {
  it('is still the 704-wide room at 0.55 scale — now 704x700, picture 704x470', () => {
    expect(PRACTICE_ROOM_MARKER).toBe('sq-practice-room-v1.1');
    expect(PRACTICE_ROOM_SCALE).toBe(0.55);
    expect(PRACTICE_ROOM_W).toBe(704);
    // Practice Room Bigger v1 (`sq-practice-room-bigger-v1`):
    // the world is 704x700; the picture stays 704x470 on top.
    expect(PRACTICE_ROOM_H).toBe(700);
    expect(pickLayout('agora-practice')).toBe(agoraPractice);
  });

  it('west-door exit is still there and matches its layout zone', () => {
    const ground = agoraPractice.floors[0];
    const doorZones = (ground.zones || []).filter((z) => z.westDoorExit);
    expect(doorZones).toHaveLength(1);
    const door = doorZones[0];
    expect(door.type).toBe('door');
    expect(door.toFloor).toBe(1);
    expect(door.x).toBe(PRACTICE_WEST_DOOR_EXIT.x);
    expect(door.y).toBe(PRACTICE_WEST_DOOR_EXIT.y);
    expect(door.w).toBe(PRACTICE_WEST_DOOR_EXIT.w);
    expect(door.h).toBe(PRACTICE_WEST_DOOR_EXIT.h);
    // The patio it exits to is still the live Agora patio.
    expect(agoraPractice.floors[1].id).toBe('patio');
  });

  it('the human avatar fits the room: shorter than the room, taller than a chibi', () => {
    // Head at bar-counter / couch-back height, feet on the floor
    // line — 244px in a 470px-tall practice room (v1.3: 52% of
    // the room height, head-matched to the painted Milo at the
    // bar there), and 120px in live rooms, not a speck (v1
    // bunny was ~52px against a 1:1 room) and not a giant.
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).toBeLessThan(PRACTICE_ROOM_H);
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).toBeGreaterThan(64);
    expect(MILO_PLAYER_AVATAR_TARGET_HEIGHT).toBeLessThan(PRACTICE_ROOM_H / 2);
    expect(MILO_PLAYER_AVATAR_TARGET_HEIGHT).toBeGreaterThan(64);
  });
});
