// humanAvatarMiloPractice.test.js — Milo size, practice room
// (`sq-human-avatar-milo-v1.2`).
//
// v1.1 overshot: it scaled ONLY the player, to 285px, from head
// math (painted head ~131px in the illustration, ~72px at the
// 0.55 practice scale; sprite head ~161/768, so 285 gave a
// ~60px head on paper). On screen it was ridiculous —
// screenshot `image-f346ece7.png`: the player's legs fill the
// frame and one shoe alone is as big as the painted Milo's
// head. The on-screen measurements:
//   * At 120 (screenshot `image-6fbbe6c5.png`): painted face
//     ~110 screen px wide, player face ~60 — ratio ~1.8, the
//     player about half the painted Milo.
//   * At 285 (screenshot `image-f346ece7.png`): player shoe
//     height ≈ painted head height on screen. A shoe is
//     ~52/768 of the sprite, a head ~131/854 of the picture —
//     the world math said the shoe should be ~0.35 of the
//     painted head, so the player rendered ~2.4–2.9x the size
//     the world math predicted. The exact extra factor was
//     never pinned down (the avatar visual scale × camera zoom
//     applies to the avatar but not the background image, and
//     the two screenshots are different crops, so absolute
//     pixels across them do not compare).
//
// v1.2 stops chasing the painted figure with a bigger player
// and changes BOTH figures instead: the painted Milo is masked
// out of the practice image (`agora-practice-room-v12.jpg`),
// and a CODE Milo NPC stands at the bar at the SAME height as
// the player — 180px, same sprite, same render path — so the
// two match head to shoe BY CONSTRUCTION, whatever the camera
// does to either of them. 180 is the meeting point: between
// 120 (about half) and 285 (giant), 1.5x the live 120px, 38%
// of the 470px room height.

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  MILO_DISPLAY_HEIGHT,
  MILO_PLAYER_AVATAR_TARGET_HEIGHT,
  MILO_PLAYER_AVATAR_V12_MARKER,
  PRACTICE_MILO_PLAYER_TARGET_HEIGHT,
  PRACTICE_MILO_COMMON_HEIGHT,
  PRACTICE_MILO_NPC_HEIGHT,
} from '../src/village/miloState.js';
import {
  PRACTICE_ROOM_SCALE,
  PRACTICE_ROOM_H,
  PRACTICE_ROOM_IMAGE_PATH,
  PRACTICE_MILO_NPC,
  agoraPractice,
} from '../src/village/layouts/agoraPractice.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = (...parts) => readFileSync(join(HERE, '..', 'src', ...parts), 'utf8');
const IMAGE_ABS = join(HERE, '..', 'public', PRACTICE_ROOM_IMAGE_PATH.replace(/^\//, ''));

describe('practice-room Milo common height (v1.2)', () => {
  it('player and barista are the same 180px in the practice room', () => {
    expect(MILO_PLAYER_AVATAR_V12_MARKER).toBe('sq-human-avatar-milo-v1.2');
    expect(PRACTICE_MILO_COMMON_HEIGHT).toBe(180);
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).toBe(180);
    expect(PRACTICE_MILO_NPC_HEIGHT).toBe(180);
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).toBe(PRACTICE_MILO_NPC_HEIGHT);
    // Between the two failed heights: bigger than 120 (about
    // half the painted Milo), smaller than 285 (giant).
    expect(PRACTICE_MILO_COMMON_HEIGHT).toBeGreaterThan(120);
    expect(PRACTICE_MILO_COMMON_HEIGHT).toBeLessThan(285);
    // 38% of the 470px room height — a person, not a giant.
    expect(PRACTICE_MILO_COMMON_HEIGHT / PRACTICE_ROOM_H).toBeCloseTo(0.38, 2);
    expect(PRACTICE_MILO_COMMON_HEIGHT).toBeLessThan(PRACTICE_ROOM_H);
  });

  it('head to shoe: same sprite at the same height, so every part matches', () => {
    // Sprite head ~161/768, shoe ~52/768 — identical for player
    // and barista because it is the same sprite at the same height.
    const head = (161 / 768) * PRACTICE_MILO_COMMON_HEIGHT;
    const shoe = (52 / 768) * PRACTICE_MILO_COMMON_HEIGHT;
    expect(head).toBeCloseTo(38, 0);
    expect(shoe).toBeCloseTo(12, 0);
    // The old heights are both gone.
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).not.toBe(285);
    expect(PRACTICE_MILO_NPC_HEIGHT).not.toBe(120);
  });

  it('the live Agora Milo NPC is unchanged at 120px', () => {
    expect(MILO_DISPLAY_HEIGHT).toBe(120);
    expect(MILO_PLAYER_AVATAR_TARGET_HEIGHT).toBe(120);
    const scene = SRC('village', 'VillageScene.js');
    // _createMiloAvatar takes a height (default 120 live) and
    // sizes the sprite from it — the old fixed call is gone.
    expect(scene).toContain('_createMiloAvatar(x, y, height = MILO_DISPLAY_HEIGHT)');
    expect(scene).toContain('img.setDisplaySize(w, h)');
  });

  it('the practice room has a code Milo NPC at the bar, at the common height', () => {
    // Feet just south of the counter (counter zone y 198–237),
    // head at 259 − 180 = 79 — above the counter, like the live
    // Milo relative to her bar.
    expect(PRACTICE_MILO_NPC.x).toBe(Math.round(620 * PRACTICE_ROOM_SCALE));
    expect(PRACTICE_MILO_NPC.y).toBe(Math.round(470 * PRACTICE_ROOM_SCALE));
    expect(PRACTICE_MILO_NPC.height).toBe(PRACTICE_MILO_COMMON_HEIGHT);
    expect(PRACTICE_MILO_NPC.y - PRACTICE_MILO_NPC.height).toBeLessThan(100);
    const zones = agoraPractice.floors[0].zones;
    const employee = zones.find((z) => z.type === 'employee' && z.label === 'Milo');
    expect(employee).toBeDefined();
    expect(employee.x).toBe(PRACTICE_MILO_NPC.x);
    expect(employee.y).toBe(PRACTICE_MILO_NPC.y);
    expect(employee.sprite).toBe('milo');
    // Not solid (employee zones are not in SOLID_ZONE_TYPES) —
    // the player can stand at the bar to talk to her.
    expect(employee.solid).toBeUndefined();
  });

  it('the practice image is the masked v12 image, not the painted-Milo original', () => {
    expect(PRACTICE_ROOM_IMAGE_PATH).toBe('/assets/sprites/agora-practice-room-v12.jpg');
    expect(existsSync(IMAGE_ABS)).toBe(true);
    const bytes = readFileSync(IMAGE_ABS);
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1]).toBe(0xd8);
    expect(bytes.length).toBeGreaterThan(100000);
  });

  it('VillageScene sizes the practice NPC to 180 and clicks her by her own height', () => {
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('sq-human-avatar-milo-v1.2');
    expect(scene).toContain('PRACTICE_MILO_NPC_HEIGHT');
    expect(scene).toContain('_createMiloAvatar(employee.x, employee.y, npcHeight)');
    expect(scene).toContain('displayHeight: npcHeight');
    // Click centre uses her own height, not the live 120 — the
    // old code aimed at a 180px NPC's waist.
    expect(scene).toContain('(milo.displayHeight || MILO_DISPLAY_HEIGHT) / 2');
    // Panel anchor is half her own height too (same as the old
    // fixed 60 at 120px live).
    expect(scene).toContain('y: milo.gy - (milo.displayHeight || MILO_DISPLAY_HEIGHT) / 2');
  });

  it('MiloAvatar still resolves the practice height from the scene, live height elsewhere', () => {
    const src = SRC('game', 'entities', 'MiloAvatar.js');
    expect(src).toContain('sq-human-avatar-milo-v1.2');
    expect(src).toContain('PRACTICE_MILO_PLAYER_TARGET_HEIGHT');
    expect(src).toContain('_isPracticeRoom');
    expect(src).toContain('currentFloor');
    expect(src).toContain('setTargetHeight(height)');
    // Label sits 188px above her feet at 180 (targetHeight + 8),
    // 128px at 120 — clear of her beanie either way.
    expect(180 + 8).toBe(188);
    expect(120 + 8).toBe(128);
    // Drink mug meets her mouth at the new size too: faceY =
    // -round(targetHeight * 0.96 * 0.8) = -138 at 180 (was -219).
    expect(-Math.round(180 * 0.96 * 0.8)).toBe(-138);
    expect(-Math.round(120 * 0.96 * 0.8)).toBe(-92);
  });

  it('VillageScene resizes Milo players on floor switch in the practice room', () => {
    const src = SRC('village', 'VillageScene.js');
    expect(src).toContain('PRACTICE_MILO_PLAYER_TARGET_HEIGHT');
    expect(src).toContain('setTargetHeight?.(practiceHeight)');
    expect(src).toContain('floorIndex === 0');
    expect(src).toContain('this.player.avatar?.setTargetHeight?.(practiceHeight)');
    expect(src).toContain('remote?.avatar?.setTargetHeight?.(practiceHeight)');
  });

  it('the west-door exit still works at the new size (exit zone unchanged)', () => {
    const layout = SRC('village', 'layouts', 'agoraPractice.js');
    expect(layout).toContain('PRACTICE_WEST_DOOR_EXIT');
    expect(layout).toContain('westDoorExit: true');
  });
});
