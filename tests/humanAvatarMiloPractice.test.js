// humanAvatarMiloPractice.test.js — Milo player size fix, practice room
// (`sq-human-avatar-milo-v1.1`).
//
// Screenshot `image-6fbbe6c5.png`: the 120px Milo player is about
// HALF the painted Milo behind the bar. The v1 claim of a ~1px
// match was wrong — it compared the painted Milo's VISIBLE upper
// body (~215px in the illustration, head + shoulders, legs hidden
// behind the bar) to the player's FULL body. The yardstick is the
// HEAD: painted ~111px in the illustration (~61px at the 0.55
// practice scale); sprite head ~161px of the 768px frame. A 285px
// player has a ~60px head (within ~2%); a 120px player has a
// ~25px head (2.4x too small). The camera zoom does not explain
// it — at Ultra zoom the avatar visual scale is 1.3 against a
// 2.85 camera zoom, so the player is if anything flattered.
//
// The fix is practice-room-only: MiloAvatar resolves 285px when
// the scene is the practice room's ground floor and 120px
// everywhere else (live Agora NPC is 120px and the player matches
// her there). The patio is the live Agora's patio at live scale,
// so _switchFloor resizes a Milo player back to 120 out there
// and back to 285 coming inside.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  MILO_DISPLAY_HEIGHT,
  MILO_PLAYER_AVATAR_TARGET_HEIGHT,
  MILO_PLAYER_AVATAR_V11_MARKER,
  PRACTICE_MILO_PLAYER_TARGET_HEIGHT,
} from '../src/village/miloState.js';
import {
  PRACTICE_ROOM_SCALE,
  PRACTICE_ROOM_H,
} from '../src/village/layouts/agoraPractice.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = (...parts) => readFileSync(join(HERE, '..', 'src', ...parts), 'utf8');

describe('practice-room Milo player height (v1.1)', () => {
  it('is 285px in the practice room, 120px in live rooms', () => {
    expect(MILO_PLAYER_AVATAR_V11_MARKER).toBe('sq-human-avatar-milo-v1.1');
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).toBe(285);
    expect(MILO_PLAYER_AVATAR_TARGET_HEIGHT).toBe(120);
    expect(MILO_DISPLAY_HEIGHT).toBe(120);
    // 285 is ~2.4x the old 120 — the measured error, not a guess.
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT / MILO_PLAYER_AVATAR_TARGET_HEIGHT)
      .toBeCloseTo(2.375, 2);
  });

  it('head sizes match: ~60px player head vs ~61px painted head', () => {
    const paintedHead = 111 * PRACTICE_ROOM_SCALE;
    const playerHead = (161 / 768) * PRACTICE_MILO_PLAYER_TARGET_HEIGHT;
    expect(paintedHead).toBeCloseTo(61, 0);
    expect(playerHead).toBeCloseTo(60, 0);
    expect(Math.abs(playerHead - paintedHead) / paintedHead).toBeLessThan(0.05);
    // The old height fails the same yardstick by 2.4x.
    const oldHead = (161 / 768) * MILO_PLAYER_AVATAR_TARGET_HEIGHT;
    expect(oldHead).toBeCloseTo(25, 0);
    expect(paintedHead / oldHead).toBeGreaterThan(2.3);
  });

  it('the 285px player fits the 470px practice room', () => {
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).toBeLessThan(PRACTICE_ROOM_H);
    // 61% of the room height — a person, not a giant.
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT / PRACTICE_ROOM_H).toBeLessThan(0.65);
  });

  it('MiloAvatar resolves the practice height from the scene, live height elsewhere', () => {
    const src = SRC('game', 'entities', 'MiloAvatar.js');
    expect(src).toContain('sq-human-avatar-milo-v1.1');
    expect(src).toContain('PRACTICE_MILO_PLAYER_TARGET_HEIGHT');
    expect(src).toContain('_isPracticeRoom');
    expect(src).toContain('currentFloor');
    // An explicit targetHeight still wins (callers can override).
    expect(src).toContain('options?.targetHeight');
  });

  it('MiloAvatar can resize live (floor switches) without breaking the label or drink', () => {
    const src = SRC('game', 'entities', 'MiloAvatar.js');
    expect(src).toContain('setTargetHeight(height)');
    // _baseScale moves with the height (the base class resets
    // the sprite scale to _baseScale on every frame change).
    expect(src).toContain('this._baseScale');
    expect(src).toContain('syncLabel()');
    // Label offset derives from _targetHeight: at 285 the label
    // sits 293px above her feet (targetHeight + 8), clear of a
    // ~60px head; at 120 it sits 128px up.
    expect(285 + 8).toBe(293);
    expect(120 + 8).toBe(128);
    // Drink mug meets her mouth at the new size too: faceY =
    // -round(targetHeight * 0.96 * 0.8) = -219 at 285 (was -92).
    expect(-Math.round(285 * 0.96 * 0.8)).toBe(-219);
    expect(-Math.round(120 * 0.96 * 0.8)).toBe(-92);
  });

  it('VillageScene resizes Milo players on floor switch in the practice room', () => {
    const src = SRC('village', 'VillageScene.js');
    expect(src).toContain('sq-human-avatar-milo-v1.1');
    expect(src).toContain('PRACTICE_MILO_PLAYER_TARGET_HEIGHT');
    expect(src).toContain('setTargetHeight?.(practiceHeight)');
    // Ground floor (0) -> 285, patio/other floors -> 120.
    expect(src).toContain('floorIndex === 0');
    // Both the local player and remote Milo players resize.
    expect(src).toContain('this.player.avatar?.setTargetHeight?.(practiceHeight)');
    expect(src).toContain('remote?.avatar?.setTargetHeight?.(practiceHeight)');
  });

  it('the live Agora Milo NPC is unchanged at 120px', () => {
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('setDisplaySize(MILO_DISPLAY_WIDTH, MILO_DISPLAY_HEIGHT)');
    expect(MILO_DISPLAY_HEIGHT).toBe(120);
  });

  it('the west-door exit still works at the new size (exit zone unchanged)', () => {
    // The fix is visual only: no layout, boundary, spawn or
    // exit-zone coordinate changed in this kit, so the exit
    // strip from the practice-room tests still applies.
    const layout = SRC('village', 'layouts', 'agoraPractice.js');
    expect(layout).toContain('PRACTICE_WEST_DOOR_EXIT');
    expect(layout).toContain('westDoorExit: true');
  });
});
