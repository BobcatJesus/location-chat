// chibiSit.js — SITTING for the eight chibi avatars
// (Chibi Sit v1, `sq-chibi-sit-v1`).
//
// Milo sits with dedicated sit art (milo-sit.png /
// milo-sit-chair.png). The chibis have no sit art, so a seated
// chibi reuses its normal standing sprite, PERCHED: squashed
// to 72% of its standing height and widened a touch (a
// squash-and-stretch sit, no new art), perched on the couch or
// chair with its feet dangling just below the seat point — the
// same foot-drop rule as Milo, only smaller (12% instead of
// 15%). Sitting reads as a little HOP up onto the seat: the
// sprite bounces 12px up and back down over ~260ms when the
// sit starts (see SpriteAvatarBase._playSitHop).
//
// SIZING — fit the furniture, like the Milo sit v1.1 couch-fit
// fix, but a chibi is already small, so the seated height is
// just the standing height squashed — never scaled UP to the
// couch. Standing heights by model (see the avatar classes):
// OG Demon / Bunny 64, Bat 51, Turtle / Snake / Sheep 43,
// Wisp / Gator 40. Seated that is 46 / 37 / 31 / 29px:
//   * Live couch (60px tall, seat centre y370, back top y340):
//     the biggest chibi's head sits 10px above the couch back,
//     the smallest 4px below it — nestled IN the couch, never
//     towering over it, never invisible. Feet land 3-6px below
//     the seat point, on the floor in front of the couch front
//     (couch bottom y400).
//   * Practice couch (107px tall, seat centre y298, back top
//     y245): the head sits below the back-top line, inside the
//     couch — the avatar draws over the flat painted image, so
//     it still reads as sitting in the middle of the sofa, the
//     same size as the chibi walking around the room.
//   * Table seats: the same perched sprite at the table, feet
//     on the open floor — the same "sitting in a chair you
//     can't see" read as Milo's chair pose at a pedestal table.
// A proper per-model chibi sit pose (tucked legs, tail curled,
// ears down) would still need new art — this is the stated
// placeholder, not the final pose. It does not block sitting.
//
// No Phaser here — pure math + constants, so the tests can
// drive it directly. SpriteAvatarBase owns the pose swap and
// the hop; VillageScene owns the seat placement (it branches
// Milo vs chibi sizing in _sitDown).

export const CHIBI_SIT_MARKER = 'sq-chibi-sit-v1';

// How much of the standing height the seated sprite keeps:
// squashed to 72% (legs tucked under, perched), widened 6%
// so the squash reads as a squash, not a shrink.
export const CHIBI_SIT_SQUASH_Y = 0.72;
export const CHIBI_SIT_WIDEN_X = 1.06;

// Where the seat line sits in the perched sprite: the feet
// dangle this fraction of the sit height BELOW the seat point
// — the butt lands on the seat, the feet on the floor in front
// of the couch front, instead of the whole figure perching on
// top of the seat. Milo's rule is 15%; a perched chibi dangles
// less (12%).
export const CHIBI_SIT_FOOT_DROP_FRACTION = 0.12;

// The hop up onto the seat: 12px up and back down, 130ms each
// way (~260ms total) — snappy, not a float. The sprite is
// already in its squashed seated pose when the hop plays, so
// the bounce reads as the little jump onto the seat.
export const CHIBI_SIT_HOP_HEIGHT = 12;
export const CHIBI_SIT_HOP_MS = 130;

/** Display height for a seated chibi — the standing height,
 *  squashed to 72%. A 64px Bunny sits 46px tall, a 40px Wisp
 *  29px: a small figure perched on the seat, never scaled up
 *  to the couch. */
export function chibiSitDisplayHeight(targetHeight) {
  return Math.round(CHIBI_SIT_SQUASH_Y * (Number(targetHeight) || 0));
}

/** How far below the seat point the seated chibi's feet hang
 *  (butt on the seat, feet dangling): 12% of the sit height —
 *  3-6px across the eight models. */
export function chibiSitFootDrop(sitHeight) {
  return Math.round(CHIBI_SIT_FOOT_DROP_FRACTION * (Number(sitHeight) || 0));
}
