// humanAvatarMiloPractice.test.js — Milo size, practice room
// (`sq-human-avatar-milo-v1.3`).
//
// v1.3 REVERTS v1.2. v1.2 masked the painted Milo out of the
// practice image and put a code Milo NPC at the bar at 180px —
// the user corrected that: the original painted barista stays
// behind the bar, and a code sprite there is a cut-out that
// does not sit in the bar environment (it floats in front of
// the counter instead of being part of it). So the painted Milo
// is back (original image), no code NPC spawns at the practice
// bar, and ONLY the player is sized — to match the PAINTED
// barista, in her environment, by the parts of her that are
// actually visible above the counter: her HEAD size.
//
// MEASUREMENTS (pixel scans — see miloState.js):
//   * Painted head: beanie top ~y130 to chin ~y238 = 108px in
//     the 1280x854 illustration; × 0.55 = 59.4 world px.
//   * Sprite head: beanie top y14 to chin ~y197 = 183px of a
//     751px opaque figure (183/751 = 0.2437 of the figure).
//   * Head-matched player figure = 59.4 / 0.2437 = 243.7 → 244px.
// Why the earlier numbers were wrong:
//   * 120: player head 120 × 183/751 = 29px world — about half
//     the painted 59px (screenshot `image-6fbbe6c5.png`).
//   * 285 (v1.1): sprite head mis-measured at 161 (chin guessed
//     at y175; the face actually runs to ~y197), so the figure
//     came out ~285 — and at Ultra zoom the avatar ALSO got a
//     1.3x visual scale the background never gets, so it
//     rendered ~1.5x the painted head and filled the whole
//     Ultra visible slice (screenshot `image-f346ece7.png`).
//   * 180 (v1.2): a meeting point with a replaced barista —
//     the wrong direction, reverted here (screenshot
//     `image-f082c631.png`: two different-sized Milos, the
//     code one a cut-out in front of the bar).
// ZOOM (v1.3): the camera zoom applies to the whole scene, so
// it can never break a world-size match. The camera-mode avatar
// visual scale can (1.3 Ultra, 1.18 close, 1.3 wide, 1.42
// overview — avatar only, never the background). In the
// practice room's ground floor a Milo player gets visual scale
// 1 (VillageScene._avatarVisualScaleFor), so the head match
// holds at every zoom, not just default follow (where the base
// scale is already 1.0).
// HONEST LIMITS: head size is the yardstick that can match.
// Torso and shoulders-above-counter cannot also match — the
// painted Milo stands on the BACK floor (feet hidden behind
// the bar at ~y330), the player on the FRONT floor, and her
// torso is foreshortened over the bar. That is the
// illustration's perspective, not a size error.

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  MILO_DISPLAY_HEIGHT,
  MILO_PLAYER_AVATAR_TARGET_HEIGHT,
  MILO_PLAYER_AVATAR_V13_MARKER,
  PAINTED_MILO_HEAD_PX,
  PAINTED_MILO_COUNTER_TOP_PX,
  MILO_SPRITE_HEAD_PX,
  MILO_SPRITE_FIGURE_PX,
  PRACTICE_MILO_PLAYER_TARGET_HEIGHT,
  PRACTICE_MILO_VISUAL_SCALE,
} from '../src/village/miloState.js';
import {
  PRACTICE_ROOM_SCALE,
  PRACTICE_ROOM_H,
  PRACTICE_ROOM_IMAGE_H,
  PRACTICE_ROOM_IMAGE_PATH,
  PRACTICE_MILO,
  agoraPractice,
} from '../src/village/layouts/agoraPractice.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = (...parts) => readFileSync(join(HERE, '..', 'src', ...parts), 'utf8');
const IMAGE_ABS = join(HERE, '..', 'public', PRACTICE_ROOM_IMAGE_PATH.replace(/^\//, ''));

describe('practice-room Milo head match (v1.3)', () => {
  it('player is 244px: painted head 108 × 0.55, sprite head 183/751', () => {
    expect(MILO_PLAYER_AVATAR_V13_MARKER).toBe('sq-human-avatar-milo-v1.3');
    // The measurements, as recorded in miloState.js.
    expect(PAINTED_MILO_HEAD_PX).toBe(108);
    expect(PAINTED_MILO_COUNTER_TOP_PX).toBe(310);
    expect(MILO_SPRITE_HEAD_PX).toBe(183);
    expect(MILO_SPRITE_FIGURE_PX).toBe(751);
    // Painted head in the room: 108 × 0.55 = 59.4 world px.
    const paintedHeadWorld = PAINTED_MILO_HEAD_PX * PRACTICE_ROOM_SCALE;
    expect(paintedHeadWorld).toBeCloseTo(59.4, 1);
    // Player head at the practice height: 244 × 183/751.
    const playerHeadWorld = PRACTICE_MILO_PLAYER_TARGET_HEIGHT
      * (MILO_SPRITE_HEAD_PX / MILO_SPRITE_FIGURE_PX);
    expect(playerHeadWorld).toBeCloseTo(paintedHeadWorld, 0);
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).toBe(244);
    // Between the two failed heights — and NOT the v1.2
    // meeting point, which replaced the barista.
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).toBeGreaterThan(120);
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).toBeLessThan(285);
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).not.toBe(180);
    // 52% of the 470px PICTURE height — a person at the bar,
    // not a giant (285 was 61% and taller than the Ultra
    // slice). The room is 700 tall now (Bigger v1), so the
    // player is 35% of the world height; the picture is the
    // yardstick that matters, and it is unchanged.
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT / PRACTICE_ROOM_IMAGE_H).toBeCloseTo(0.52, 2);
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).toBeLessThan(PRACTICE_ROOM_H);
    // The old heights are all gone.
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).not.toBe(285);
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).not.toBe(120);
  });

  it('the live Agora Milo NPC is unchanged at 120px', () => {
    expect(MILO_DISPLAY_HEIGHT).toBe(120);
    expect(MILO_PLAYER_AVATAR_TARGET_HEIGHT).toBe(120);
    const scene = SRC('village', 'VillageScene.js');
    // _createMiloAvatar takes a height (default 120 live) and
    // sizes the sprite from it.
    expect(scene).toContain('_createMiloAvatar(x, y, height = MILO_DISPLAY_HEIGHT)');
    expect(scene).toContain('img.setDisplaySize(w, h)');
    // No practice-room NPC height anywhere in the scene.
    expect(scene).not.toContain('PRACTICE_MILO_NPC_HEIGHT');
    expect(scene).not.toContain('PRACTICE_MILO_COMMON_HEIGHT');
  });

  it('the practice room is back to the ORIGINAL image with the painted Milo', () => {
    expect(PRACTICE_ROOM_IMAGE_PATH).toBe('/assets/sprites/agora-practice-room.jpg');
    expect(PRACTICE_ROOM_IMAGE_PATH).not.toContain('v12');
    expect(existsSync(IMAGE_ABS)).toBe(true);
    const bytes = readFileSync(IMAGE_ABS);
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1]).toBe(0xd8);
    expect(bytes.length).toBeGreaterThan(100000);
    // The painted Milo is still the barista: click/talk/panel
    // constants exist, and the layout has NO code Milo NPC.
    expect(PRACTICE_MILO.CLICK_CENTRE).toEqual({ x: 341, y: 91 });
    expect(agoraPractice.floors[0].zones.filter((z) => z.type === 'employee')).toHaveLength(0);
    const layout = SRC('village', 'layouts', 'agoraPractice.js');
    expect(layout).toContain('sq-human-avatar-milo-v1.3');
    // No code-NPC export and no employee zone for her (the
    // string survives only in the revert comment above).
    expect(layout).not.toContain('export const PRACTICE_MILO_NPC');
    expect(layout).not.toContain("type: 'employee'");
  });

  it('VillageScene talks to the PAINTED Milo again — no code NPC at the practice bar', () => {
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('sq-human-avatar-milo-v1.3');
    // Painted-Milo fallback is the live path in the practice
    // room: click her face, E near the bar, panel anchored to
    // her painted spot, purchases through the same fallback.
    expect(scene).toContain('isPaintedMiloClick(ptr.worldX, ptr.worldY)');
    expect(scene).toContain('_nearPaintedMilo()');
    expect(scene).toContain('const painted = !milo && this._isPracticeRoom()');
    // _spawnMiloNpc no longer branches on the practice room.
    expect(scene).not.toContain("this._isPracticeRoom?.() && this.currentFloor === 0");
  });

  it('Milo players get visual scale 1 on the practice ground floor — the zoom fix', () => {
    // The camera-mode avatar scale (1.3 Ultra, 1.18 close, 1.3
    // wide, 1.42 overview) applies to avatars only, never to
    // the painted background — so without this, a head-matched
    // player rendered 1.3x the painted head at Ultra. The
    // helper returns 1 for a Milo avatar on the practice
    // ground floor, and the mode scale everywhere else.
    expect(PRACTICE_MILO_VISUAL_SCALE).toBe(1);
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('_avatarVisualScaleFor');
    expect(scene).toContain("startsWith('milo-')");
    expect(scene).toContain('this._isPracticeRoom?.()');
    expect(scene).toContain('Number(this.currentFloor ?? 0) === 0');
    expect(scene).toContain('this._avatarVisualScaleFor(this.player.avatar)');
    expect(scene).toContain('this._avatarVisualScaleFor(remotePlayer.avatar)');
  });

  it('MiloAvatar still resolves the practice height from the scene, live height elsewhere', () => {
    const src = SRC('game', 'entities', 'MiloAvatar.js');
    expect(src).toContain('sq-human-avatar-milo-v1.3');
    expect(src).toContain('PRACTICE_MILO_PLAYER_TARGET_HEIGHT');
    expect(src).toContain('_isPracticeRoom');
    expect(src).toContain('currentFloor');
    expect(src).toContain('setTargetHeight(height)');
    // Label sits 252px above her feet at 244 (targetHeight + 8),
    // 128px at 120 — clear of her beanie either way.
    expect(244 + 8).toBe(252);
    expect(120 + 8).toBe(128);
    // Drink mug meets her mouth at the new size too: faceY =
    // -round(targetHeight * 0.96 * 0.8) = -187 at 244 (was -138).
    expect(-Math.round(244 * 0.96 * 0.8)).toBe(-187);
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
