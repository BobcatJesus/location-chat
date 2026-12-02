// Human avatar (`sq-human-avatar-milo-v1`): Milo as a playable
// person uses the NPC's own transparent sprite (miloState.js) —
// one full-body frame, shared by every direction and both walk
// steps (a static illustration has no walk cycle; the base class
// still bobs it while moving). Distinct keys per direction/step
// so SpriteAvatarBase's frame resolution works unchanged; the
// paths all point at the same file, so preload loads it once per
// key and the NPC key ('milo') never collides with these.
import { MILO_SPRITE_PATH, MILO_SIT_SPRITE_KEY, MILO_SIT_SPRITE_PATH, MILO_SIT_CHAIR_SPRITE_KEY, MILO_SIT_CHAIR_SPRITE_PATH } from '../../village/miloState.js';

// Milo Sit v1 (`sq-milo-sit-v1`): the seated pose — one texture
// key for the whole sit pose (a single front-facing frame; the
// avatar swaps to it while seated and back on standing up).
export const MILO_SIT_TEXTURE_KEY = MILO_SIT_SPRITE_KEY;

// Milo Sit v1.2 (`sq-milo-sit-v1.2`): the CHAIR pose — Milo
// sitting upright in a chair, legs down. Used ONLY at table
// seats; couches keep the cross-legged pose above.
export const MILO_SIT_CHAIR_TEXTURE_KEY = MILO_SIT_CHAIR_SPRITE_KEY;

export const AVATAR_FRAME_KEYS = {
  milo: {
    front: ['milo-front-step1', 'milo-front-step2'],
    back: ['milo-back-step1', 'milo-back-step2'],
    side: ['milo-side-step1', 'milo-side-step2'],
  },
  og: {
    front: ['demon-front-step1', 'demon-front-step2'],
    back: ['demon-back-step1', 'demon-back-step2'],
    side: ['demon-side-step1', 'demon-side-step2'],
  },
  hoodie: {
    front: ['hoodie-front-step1', 'hoodie-front-step2'],
    back: ['hoodie-back-step1', 'hoodie-back-step2'],
    side: ['hoodie-side-step1', 'hoodie-side-step2'],
  },
  male: {
    front: ['male-front-step1', 'male-front-step2'],
    back: ['male-back-step1', 'male-back-step2'],
    side: ['male-side-step1', 'male-side-step2'],
  },
  bunny: {
    front: ['bunny-front-step1', 'bunny-front-step2'],
    back: ['bunny-back-step1', 'bunny-back-step2'],
    side: ['bunny-side-step1', 'bunny-side-step2'],
  },
  turtle: {
    front: ['turtle-front-step1', 'turtle-front-step2'],
    back: ['turtle-back-step1', 'turtle-back-step2'],
    side: ['turtle-side-step1', 'turtle-side-step2'],
  },
  snake: {
    front: ['snake-front-step1', 'snake-front-step2'],
    back: ['snake-back-step1', 'snake-back-step2'],
    side: ['snake-side-step1', 'snake-side-step2'],
  },
  sheep: {
    front: ['sheep-front-step1', 'sheep-front-step2'],
    back: ['sheep-back-step1', 'sheep-back-step2'],
    side: ['sheep-side-step1', 'sheep-side-step2'],
  },
  wisp: {
    front: ['wisp-front-step1', 'wisp-front-step2'],
    back: ['wisp-back-step1', 'wisp-back-step2'],
    side: ['wisp-side-step1', 'wisp-side-step2'],
  },
  bat: {
    front: ['bat-front-step1', 'bat-front-step2'],
    back: ['bat-back-step1', 'bat-back-step2'],
    side: ['bat-side-step1', 'bat-side-step2'],
  },
  gator: {
    front: ['gator-front-step1', 'gator-front-step2'],
    back: ['gator-back-step1', 'gator-back-step2'],
    side: ['gator-side-step1', 'gator-side-step2'],
  },
};

export const AVATAR_FRAME_PATHS = {
  // Human avatar (`sq-human-avatar-milo-v1`): every Milo frame is
  // the NPC's transparent sprite — see the AVATAR_FRAME_KEYS
  // note above. Exported (not module-private) so tests can assert
  // the avatar loads exactly MILO_SPRITE_PATH, nothing else.
  milo: {
    front: [MILO_SPRITE_PATH, MILO_SPRITE_PATH],
    back: [MILO_SPRITE_PATH, MILO_SPRITE_PATH],
    side: [MILO_SPRITE_PATH, MILO_SPRITE_PATH],
  },
  hoodie: {
    front: ['/avatars/hoodie/front-step1.png', '/avatars/hoodie/front-step2.png'],
    back: ['/avatars/hoodie/back-step1.png', '/avatars/hoodie/back-step2.png'],
    side: ['/avatars/hoodie/side-step1.png', '/avatars/hoodie/side-step2.png'],
  },
  male: {
    front: ['/avatars/male/front-step1.png', '/avatars/male/front-step2.png'],
    back: ['/avatars/male/back-step1.png', '/avatars/male/back-step2.png'],
    side: ['/avatars/male/side-step1.png', '/avatars/male/side-step2.png'],
  },
  bunny: {
    front: ['/avatars/bunny/front-step1.png', '/avatars/bunny/front-step2.png'],
    back: ['/avatars/bunny/back-step1.png', '/avatars/bunny/back-step2.png'],
    side: ['/avatars/bunny/side-step1.png', '/avatars/bunny/side-step2.png'],
  },
  turtle: {
    front: ['/avatars/turtle/front-step1.png', '/avatars/turtle/front-step2.png'],
    back: ['/avatars/turtle/back-step1.png', '/avatars/turtle/back-step2.png'],
    side: ['/avatars/turtle/side-step1.png', '/avatars/turtle/side-step2.png'],
  },
  snake: {
    front: ['/avatars/snake/front-step1.png', '/avatars/snake/front-step2.png'],
    back: ['/avatars/snake/back-step1.png', '/avatars/snake/back-step2.png'],
    side: ['/avatars/snake/side-step1.png', '/avatars/snake/side-step2.png'],
  },
  sheep: {
    front: ['/avatars/sheep/front-step1.png', '/avatars/sheep/front-step2.png'],
    back: ['/avatars/sheep/back-step1.png', '/avatars/sheep/back-step2.png'],
    side: ['/avatars/sheep/side-step1.png', '/avatars/sheep/side-step2.png'],
  },
  wisp: {
    front: ['/avatars/wisp/front-step1.png', '/avatars/wisp/front-step2.png'],
    back: ['/avatars/wisp/back-step1.png', '/avatars/wisp/back-step2.png'],
    side: ['/avatars/wisp/side-step1.png', '/avatars/wisp/side-step2.png'],
  },
  bat: {
    front: ['/avatars/bat/front-step1.png', '/avatars/bat/front-step2.png'],
    back: ['/avatars/bat/back-step1.png', '/avatars/bat/back-step2.png'],
    side: ['/avatars/bat/side-step1.png', '/avatars/bat/side-step2.png'],
  },
  gator: {
    front: ['/avatars/gator/front-step1.png', '/avatars/gator/front-step2.png'],
    back: ['/avatars/gator/back-step1.png', '/avatars/gator/back-step2.png'],
    side: ['/avatars/gator/side-step1.png', '/avatars/gator/side-step2.png'],
  },
};

export function preloadAvatarTextures(scene) {
  Object.entries(AVATAR_FRAME_PATHS).forEach(([model, dirs]) => {
    Object.entries(dirs).forEach(([dir, paths]) => {
      paths.forEach((path, i) => {
        const key = AVATAR_FRAME_KEYS[model][dir][i];
        if (!scene.textures.exists(key)) {
          scene.load.image(key, path);
        }
      });
    });
  });

  // Milo Sit v1 (`sq-milo-sit-v1`): the seated pose texture — one
  // key, loaded once, shared by every seated Milo (local + remote).
  if (!scene.textures.exists(MILO_SIT_TEXTURE_KEY)) {
    scene.load.image(MILO_SIT_TEXTURE_KEY, MILO_SIT_SPRITE_PATH);
  }

  // Milo Sit v1.2 (`sq-milo-sit-v1.2`): the chair pose texture —
  // same pattern, used only at table seats.
  if (!scene.textures.exists(MILO_SIT_CHAIR_TEXTURE_KEY)) {
    scene.load.image(MILO_SIT_CHAIR_TEXTURE_KEY, MILO_SIT_CHAIR_SPRITE_PATH);
  }

  // Legacy fallback keys used if a target frame is missing.
  const legacyDirs = ['front', 'back', 'side'];
  legacyDirs.forEach((dir) => {
    [1, 2].forEach((step) => {
      const key = `demon-${dir}-step${step}`;
      if (!scene.textures.exists(key)) {
        scene.load.image(key, `/village-sprites/characters/demon-${dir}-step${step}.png`);
      }
    });
  });

}
