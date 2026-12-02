// MiloAvatar.js — Milo as a playable HUMAN avatar
// (`sq-human-avatar-milo-v1`, practice-room size fix
// `sq-human-avatar-milo-v1.1`).
//
// The Agora bartender, as a player: the same full-body transparent
// sprite the NPC uses (public/assets/sprites/milo.png — the
// illustration with its brown background stripped, 260x768), at
// the NPC's exact display height in live rooms. The yardstick is
// Milo herself: MILO_PLAYER_AVATAR_TARGET_HEIGHT ===
// MILO_DISPLAY_HEIGHT (120), so the player figure and the NPC
// figure are the same height in every live room — ~117px of
// actual figure at display height 120.
//
// IN THE AGORA PRACTICE ROOM (ground floor only) she is much
// bigger: PRACTICE_MILO_PLAYER_TARGET_HEIGHT (285). The v1 claim
// that 120 matched the painted Milo was wrong — it compared the
// painted Milo's VISIBLE upper body (~215px in the illustration,
// head + shoulders, legs hidden behind the bar) to the player's
// FULL body. The real yardstick is the head: painted ~111px in
// the illustration, ~61px at the practice scale 0.55; the sprite
// head is ~161px of 768, so a 285px player has a ~60px head —
// within ~2% (see miloState.js for the full derivation). At 120
// her head was ~25px, 2.4x too small — the half-size look in
// screenshot `image-6fbbe6c5.png`. The patio (floor 1) is the
// live Agora's patio at live scale, so she shrinks back to 120
// out there; _switchFloor in VillageScene calls setTargetHeight
// for that. Live rooms are untouched.
//
// One static frame for every direction and walk step (an
// illustration has no walk cycle) — SpriteAvatarBase still bobs
// it while moving, and playDrink / playWaterDrink still work via
// the 'milo' fill entry in the base class. The name label is
// parked above her head (targetHeight + 8, like the NPC's label)
// instead of the base class's chibi-tuned 42px, which would sit
// mid-torso on a 120px person — and at 285px in the practice
// room it sits 293px above her feet, clear of her beanie.

import SpriteAvatarBase from './SpriteAvatarBase';
import { AVATAR_FRAME_KEYS } from './avatarTextures';
import {
  MILO_PLAYER_AVATAR_TARGET_HEIGHT,
  PRACTICE_MILO_PLAYER_TARGET_HEIGHT,
} from '../../village/miloState.js';

export const MILO_AVATAR_MARKER = 'sq-human-avatar-milo-v1';
export const MILO_AVATAR_V11_MARKER = 'sq-human-avatar-milo-v1.1';

// The practice-room height for a Milo player: the ground floor
// of the practice room is the reference illustration scaled by
// 0.55, and the painted Milo there is a ~285px person, not a
// 120px one. The scene (VillageScene) knows the room; a plain
// options.targetHeight wins if the caller passes one.
function resolveTargetHeight(scene, options) {
  const explicit = Number(options?.targetHeight);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  try {
    if (typeof scene?._isPracticeRoom === 'function' && scene._isPracticeRoom()
      && Number(scene?.currentFloor ?? 0) === 0) {
      return PRACTICE_MILO_PLAYER_TARGET_HEIGHT;
    }
  } catch { /* fall through to the live height */ }
  return MILO_PLAYER_AVATAR_TARGET_HEIGHT;
}

export default class MiloAvatar extends SpriteAvatarBase {
  constructor(scene, x, y, options = {}) {
    super(scene, x, y, {
      ...options,
      frameKeys: AVATAR_FRAME_KEYS.milo,
      targetHeight: resolveTargetHeight(scene, options),
      shadowColor: 0x000000,
    });
  }

  // Change the display height live (practice room ground floor
  // <-> patio / live rooms). The base class resets the sprite
  // scale to _baseScale on every frame change, so _baseScale
  // must move with the height — scale it by the same factor.
  // The label offset and the drink mug both derive from
  // _targetHeight, so they follow automatically; syncLabel()
  // re-parks the label above the (new) head at once.
  setTargetHeight(height) {
    const next = Number(height);
    if (!Number.isFinite(next) || next <= 0) return this;
    const prev = Number(this._targetHeight) || next;
    if (prev === next) return this;
    this._targetHeight = next;
    const factor = next / prev;
    this._baseScale = (Number(this._baseScale) || 0) * factor;
    if (this._sprite) this._sprite.setScale(this._baseScale);
    this.syncLabel();
    return this;
  }

  // The base class parks the name label 42px above the feet —
  // tuned for ~52px chibis. A 120px person needs the label above
  // her head: targetHeight + 8, the same rule the Milo NPC uses
  // for its own label, scaled by the camera-mode visual scale
  // (so it still clears her head at ultra-close / overview zoom).
  // The photo offset in the base class derives from this, so a
  // profile photo still stacks clear above the label too.
  _getLabelYOffset() {
    return Math.round(this._targetHeight * this._getVisualScale() + 8);
  }
}
