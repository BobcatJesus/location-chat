// snowPatches.js — Snow Patches v1 (`sq-snow-patches-v1`).
//
// Little patches of snow on the ground in PARK rooms through
// November and December. The snow already falls in outdoor
// rooms in Nov/Dec (Snowfall v1/v1.1), but the ground stays
// bare — these patches finish the winter look.
//
// This is AMBIENCE, not a quest: no coins, no badge, no server
// change, no persistence, no gameplay. The patches are derived
// from the date + the room type, so they come and go with the
// season and need nothing stored. They are decorative only:
// drawn under players and furniture, never solid, never
// clickable, never interactive.
//
// Scope (user-decided): park rooms only, November + December.
// A park room is one whose amenity tag is 'park' (featured
// parks like Shepherd Park and Hermann Park carry amenity:
// 'park'; OSM park/garden/nature-reserve rooms are inferred to
// amenity 'park' by VillageCanvas inferAmenityTag) or whose
// id/name contains the word 'park'. Downtown Plaza is outdoor
// but not a park, so it gets falling snow and no patches; the
// Agora is indoor, so it gets neither.
//
// Season and test override reuse snowfall.js exactly, so the
// patches and the falling snow always agree:
//   ?snow=1  forces the patches on (in a park room, any month)
//   ?snow=0  forces the patches off (even in November/December)
//   no param: November + December, as designed.
//
// Placement is deterministic per room: patch positions come
// from a seeded PRNG (FNV-1a hash of the room id), so the same
// park shows the same patches on every visit, rejoin, and
// re-render — they never jump around. Patches are placed
// inside the room boundary and clear of solid furniture (and
// the pond, which is solid), with a margin from the boundary
// edge.
//
// Lifecycle mirrors SnowfallMode (the closest existing ambient
// effect): the scene constructs it in create(), calls start()
// once, and destroys it in shutdown() — so a scene restart
// (e.g. flipping the comic-style toggle) can never leave
// patches behind or stack a second set.

import { DEPTH } from './depth.js';
import { isSnowMonth, snowOverrideFromWindow } from './snowfall.js';
import { normalizeOutdoorRoomText } from './outdoorRoomDetection.js';

export const SNOW_PATCHES_MARKER_V1 = 'sq-snow-patches-v1';

/** Patch budget (builder pick — "little patches", a handful per
 *  park, not full ground cover). Changeable. */
export const SNOW_PATCH_COUNT = 8;

/** Patches keep this far inside the room boundary, so none
 *  hangs over the edge of the park. */
export const SNOW_PATCH_BOUNDARY_MARGIN = 60; // px

/** Patches keep this clear of solid furniture (trees, benches,
 *  lampposts, the pond) so they read as open-ground snow, not
 *  snow piled on a table. */
export const SNOW_PATCH_SOLID_PAD = 24; // px

/** Patch size range (px, radii): little, not a snowfield. */
export const SNOW_PATCH_RX_MIN = 26;
export const SNOW_PATCH_RX_MAX = 58;
export const SNOW_PATCH_RY_MIN = 18;
export const SNOW_PATCH_RY_MAX = 38;

/** How many satellite blobs each patch gets (the main ellipse
 *  plus these makes the irregular, melted-edge shape). */
export const SNOW_PATCH_BLOBS_MIN = 3;
export const SNOW_PATCH_BLOBS_MAX = 5;

/** Whether a room is a park for snow patches. Amenity 'park'
 *  is the canonical signal (featured parks + OSM parks, see the
 *  header); the word 'park' in the id/name covers rooms whose
 *  amenity tag was never set. Deliberately narrower than
 *  isOutdoorLocation — plazas, forests-as-names and gardens
 *  without the park tag do not count. */
export function isParkRoom(roomId = '', roomName = '', amenityTag = '', shopTag = '') {
  if (String(amenityTag || '').toLowerCase().trim() === 'park') return true;
  const text = [roomId, roomName]
    .map(normalizeOutdoorRoomText)
    .join(' ');
  return ` ${text} `.includes(' park ');
}

/** The full gate: the `?snow=` override wins when present;
 *  otherwise patches need a park room in November or December.
 *  Mirrors snowfall.js shouldSnow exactly. */
export function shouldShowSnowPatches({ park = false, date = new Date(), override } = {}) {
  if (override === true) return true;
  if (override === false) return false;
  return Boolean(park) && isSnowMonth(date);
}

/** FNV-1a 32-bit hash of a string, as the seed for the
 *  deterministic placement PRNG. */
export function hashRoomSeed(value = '') {
  let hash = 0x811c9dc5;
  const text = String(value || '');
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32 — a tiny deterministic PRNG. Same seed, same
 *  sequence, every time, on every device. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One patch: an irregular blob made of a main ellipse plus
 *  satellite blobs (offsets relative to the patch centre).
 *  Pure data — position and shape only, no collision, no
 *  interaction, no gameplay payload of any kind. */
export function generateSnowPatches(roomId = '', bounds = {}, count = SNOW_PATCH_COUNT) {
  const b = {
    x: Number(bounds?.x) || 0,
    y: Number(bounds?.y) || 0,
    w: Number(bounds?.w) || 1600,
    h: Number(bounds?.h) || 900,
  };
  const rand = mulberry32(hashRoomSeed(roomId));
  const patches = [];
  const want = Math.max(0, Math.floor(Number(count) || 0));
  for (let i = 0; i < want; i++) {
    const rx = SNOW_PATCH_RX_MIN + rand() * (SNOW_PATCH_RX_MAX - SNOW_PATCH_RX_MIN);
    const ry = SNOW_PATCH_RY_MIN + rand() * (SNOW_PATCH_RY_MAX - SNOW_PATCH_RY_MIN);
    const x = b.x + SNOW_PATCH_BOUNDARY_MARGIN + rx
      + rand() * Math.max(1, b.w - 2 * (SNOW_PATCH_BOUNDARY_MARGIN + rx));
    const y = b.y + SNOW_PATCH_BOUNDARY_MARGIN + ry
      + rand() * Math.max(1, b.h - 2 * (SNOW_PATCH_BOUNDARY_MARGIN + ry));
    const blobCount = SNOW_PATCH_BLOBS_MIN
      + Math.floor(rand() * (SNOW_PATCH_BLOBS_MAX - SNOW_PATCH_BLOBS_MIN + 1));
    const blobs = [];
    for (let j = 0; j < blobCount; j++) {
      blobs.push({
        dx: (rand() * 2 - 1) * rx * 0.7,
        dy: (rand() * 2 - 1) * ry * 0.7,
        rx: rx * (0.45 + rand() * 0.4),
        ry: ry * (0.45 + rand() * 0.4),
      });
    }
    patches.push({ x, y, rx, ry, blobs });
  }
  return patches;
}

/** Is a point inside any solid rect ({left, top, right,
 *  bottom}, the RoomLayout staticSolidZones shape), with an
 *  extra pad around each rect? */
export function pointInSolid(x, y, solids = [], pad = 0) {
  for (const s of solids || []) {
    const left = Number(s?.left);
    const top = Number(s?.top);
    const right = Number(s?.right);
    const bottom = Number(s?.bottom);
    if (![left, top, right, bottom].every(Number.isFinite)) continue;
    if (x >= left - pad && x <= right + pad && y >= top - pad && y <= bottom + pad) return true;
  }
  return false;
}

/** Place up to `count` patches for a room: generate more
 *  candidates than needed, keep the ones inside the room and
 *  clear of solid furniture, take the first `count`. Pure, so
 *  tests can drive it with fake predicates. `isInside(x, y)`
 *  defaults to always-true (rect rooms need no polygon check);
 *  `solids` defaults to no solids. */
export function placeSnowPatches(roomId = '', bounds = {}, {
  count = SNOW_PATCH_COUNT,
  isInside = null,
  solids = [],
  solidPad = SNOW_PATCH_SOLID_PAD,
} = {}) {
  const want = Math.max(0, Math.floor(Number(count) || 0));
  if (want === 0) return [];
  const inside = typeof isInside === 'function' ? isInside : () => true;
  const candidates = generateSnowPatches(roomId, bounds, want * 3);
  const placed = [];
  for (const patch of candidates) {
    if (placed.length >= want) break;
    if (!inside(patch.x, patch.y)) continue;
    if (pointInSolid(patch.x, patch.y, solids, solidPad)) continue;
    placed.push(patch);
  }
  return placed;
}

export class SnowPatches {
  constructor(scene) {
    this.scene = scene;
    this.active = false;
    this.gfx = null;
  }

  start() {
    const park = isParkRoom(
      this.scene.roomId, this.scene.roomName, this.scene.amenityTag, this.scene.shopTag,
    );
    if (!shouldShowSnowPatches({ park, override: snowOverrideFromWindow() })) return;
    // Ground floor only — parks are single-floor, and the patches
    // are ground decoration.
    if (this.scene.roomLayout && Number(this.scene.roomLayout.currentFloor) !== 0) return;
    const bounds = this._bounds();
    if (!bounds || bounds.w < 200 || bounds.h < 200) return;
    const isInside = (x, y) => {
      try {
        if (typeof this.scene.roomLayout?.isPointInsideRoom === 'function') {
          return this.scene.roomLayout.isPointInsideRoom(x, y, SNOW_PATCH_BOUNDARY_MARGIN);
        }
      } catch {}
      return true;
    };
    const solids = this.scene.roomLayout?.staticSolidZones || [];
    const patches = placeSnowPatches(this.scene.roomId, bounds, { isInside, solids });
    if (patches.length === 0) return;
    this.active = true;
    try {
      // Same depth as the floor graphics (DEPTH.GROUND + 1): above
      // the carpet fill, below players and furniture images. The
      // graphics object is created after the floor, so it draws
      // over the floor; placement already keeps patches clear of
      // solid furniture, so nothing is ever covered up.
      this.gfx = this.scene.add.graphics().setDepth(DEPTH.GROUND + 1);
      this._draw(patches);
    } catch {
      this.active = false;
      this.gfx = null;
    }
  }

  _bounds() {
    try {
      const b = this.scene.roomLayout?.getBoundaryBounds?.();
      if (b && b.w > 80 && b.h > 80) return b;
    } catch {}
    const layout = this.scene.layout;
    return { x: 0, y: 0, w: layout?.width || 1600, h: layout?.height || 900 };
  }

  _draw(patches) {
    if (!this.gfx) return;
    for (const patch of patches) {
      // A soft, larger, faint halo first, so the patch edge melts
      // into the grass instead of cutting a hard white shape.
      this.gfx.fillStyle(0xffffff, 0.28);
      this.gfx.fillEllipse(patch.x, patch.y, patch.rx * 2.5, patch.ry * 2.5);
      // The patch itself: main ellipse plus satellite blobs, in
      // near-white with a faint blue-white variation.
      this.gfx.fillStyle(0xffffff, 0.92);
      this.gfx.fillEllipse(patch.x, patch.y, patch.rx * 2, patch.ry * 2);
      this.gfx.fillStyle(0xf2f7ff, 0.9);
      for (const blob of patch.blobs || []) {
        this.gfx.fillEllipse(patch.x + blob.dx, patch.y + blob.dy, blob.rx * 2, blob.ry * 2);
      }
    }
  }

  destroy() {
    this.active = false;
    try { this.gfx?.destroy(); } catch {}
    this.gfx = null;
  }
}
