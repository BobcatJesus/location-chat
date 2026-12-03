// chibiSit.js — SITTING for the eight chibi avatars
// (Chibi Sit v1.1, `sq-chibi-sit-v1.1`).
//
// Milo sits with dedicated sit art (milo-sit.png /
// milo-sit-chair.png). The chibis have no sit art, so a seated
// chibi reuses its normal standing sprite, PERCHED at its FULL
// standing size — no squash, no shrink (Chibi Sit v1.1: v1
// squashed seated chibis to 72% and the user said there was no
// need for it, they already fit the furniture at full size).
// The chibi perches on the couch or chair with its feet
// dangling just below the seat point — the same foot-drop rule
// as Milo, only smaller (12% instead of 15%). Sitting reads as
// a little HOP up onto the seat: the sprite bounces 12px up
// and back down over ~260ms when the sit starts (see
// SpriteAvatarBase._playSitHop).
//
// SIZING — no shrink (v1.1): seated height IS the standing
// height. Standing heights by model (see the avatar classes):
// OG Demon / Bunny 64, Bat 51, Turtle / Snake / Sheep 43,
// Wisp / Gator 40 — seated that is 64 / 51 / 43 / 40px, the
// same size as the chibi walking around the room. The user
// said chibis already fit the furniture at full size, and
// they do: they are small figures perched on the seat.
//   * Live couch (60px tall, seat centre y370, back top y340):
//     the head sits above the couch back (a perched chibi,
//     not sunk into the sofa) and the feet land 5-8px below
//     the seat point, on the floor in front of the couch
//     front (couch bottom y400).
//   * Practice couch (107px tall, seat centre y298, back top
//     y245): the head sits at or just above the back-top
//     line, feet on the floor in front of the seat.
//   * Table seats: the same perched sprite at the table, feet
//     on the open floor — the same "sitting in a chair you
//     can't see" read as Milo's chair pose at a pedestal table.
// A proper per-model chibi sit pose (tucked legs, tail curled,
// ears down) would still need new art — this is the stated
// placeholder, not the final pose. It does not block sitting.
// v1.1 note: the placeholder is now full-size, not squashed.
//
// No Phaser here — pure math + constants, so the tests can
// drive it directly. SpriteAvatarBase owns the pose swap and
// the hop; VillageScene owns the seat placement (it branches
// Milo vs chibi sizing in _sitDown).

export const CHIBI_SIT_MARKER = 'sq-chibi-sit-v1.1';

// How much of the standing height the seated sprite keeps:
// v1.1 — ALL of it. The v1 squash (0.72) and widen (1.06)
// are gone: a seated chibi is exactly as tall and wide as
// standing. The constants stay (at 1) so callers that scale
// the sprite by them keep working unchanged.
export const CHIBI_SIT_SQUASH_Y = 1;
export const CHIBI_SIT_WIDEN_X = 1;

// Where the seat line sits in the perched sprite: the feet
// dangle this fraction of the sit height BELOW the seat point
// — the butt lands on the seat, the feet on the floor in front
// of the couch front, instead of the whole figure perching on
// top of the seat. Milo's rule is 15%; a perched chibi dangles
// less (12%).
export const CHIBI_SIT_FOOT_DROP_FRACTION = 0.12;

// The hop up onto the seat: 12px up and back down, 130ms each
// way (~260ms total) — snappy, not a float. The sprite is
// already in its seated pose when the hop plays, so the bounce
// reads as the little jump onto the seat. Hop unchanged in
// v1.1 — it is a 12px bounce, independent of the sit size.
export const CHIBI_SIT_HOP_HEIGHT = 12;
export const CHIBI_SIT_HOP_MS = 130;

/** Display height for a seated chibi — v1.1: exactly the
 *  standing height, no squash. A 64px Bunny sits 64px tall, a
 *  40px Wisp 40px: the same size as the chibi walking around
 *  the room, perched on the seat. */
export function chibiSitDisplayHeight(targetHeight) {
  return Math.round(CHIBI_SIT_SQUASH_Y * (Number(targetHeight) || 0));
}

/** How far below the seat point the seated chibi's feet hang
 *  (butt on the seat, feet dangling): 12% of the sit height —
 *  3-6px across the eight models. */
export function chibiSitFootDrop(sitHeight) {
  return Math.round(CHIBI_SIT_FOOT_DROP_FRACTION * (Number(sitHeight) || 0));
}
