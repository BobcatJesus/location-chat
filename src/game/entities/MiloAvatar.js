// MiloAvatar.js — Milo as a playable HUMAN avatar
// (`sq-human-avatar-milo-v1`).
//
// The Agora bartender, as a player: the same full-body transparent
// sprite the NPC uses (public/assets/sprites/milo.png — the
// illustration with its brown background stripped, 260x768), at
// the NPC's exact display height. The yardstick is Milo herself:
// MILO_PLAYER_AVATAR_TARGET_HEIGHT === MILO_DISPLAY_HEIGHT (120),
// so the player figure and the NPC figure are the same height in
// every room — ~117px of actual figure at display height 120,
// matching the painted Milo's ~118px in the Agora Practice Room
// (215px visible × 0.55 scale). Not chibi-tiny, not giant: a
// person standing on the floor, feet on the floor line, head at
// about bar-counter / couch-back height.
//
// One static frame for every direction and walk step (an
// illustration has no walk cycle) — SpriteAvatarBase still bobs
// it while moving, and playDrink / playWaterDrink still work via
// the 'milo' fill entry in the base class. The name label is
// parked above her head (targetHeight + 8, like the NPC's label)
// instead of the base class's chibi-tuned 42px, which would sit
// mid-torso on a 120px person.

import SpriteAvatarBase from './SpriteAvatarBase';
import { AVATAR_FRAME_KEYS } from './avatarTextures';
import { MILO_PLAYER_AVATAR_TARGET_HEIGHT } from '../../village/miloState.js';

export const MILO_AVATAR_MARKER = 'sq-human-avatar-milo-v1';

export default class MiloAvatar extends SpriteAvatarBase {
  constructor(scene, x, y, options = {}) {
    super(scene, x, y, {
      ...options,
      frameKeys: AVATAR_FRAME_KEYS.milo,
      targetHeight: MILO_PLAYER_AVATAR_TARGET_HEIGHT,
      shadowColor: 0x000000,
    });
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
