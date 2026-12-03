// seats.js — where you can SIT in Side Quest
// (Milo Sit v1, `sq-milo-sit-v1`; Chibi Sit v1.1, `sq-chibi-sit-v1.1`).
//
// Per-room seat map: one entry per seat, with the exact spot the
// seated avatar stands on (x, y) and how close the player must be
// to sit there (radius). The scene (VillageScene) turns these into
// the "Sit [E]" prompt, the E / click-to-sit actions, and the
// stand-up spot (you return to where you sat down from).
//
// SCOPE — Agora ground floor + practice room ground floor only,
// every avatar model (Milo sits with her sit art, chibis perch
// — see the notes below). The upstairs, patio and Lola's have
// no seats yet: adding them is a data-only change (more entries
// in SEATS), no scene change.
//
// WHERE THE SEATS COME FROM (measured from the layouts):
// * Agora ground (src/village/layouts/agora.js, 1200x700,
//   boundary x 200..1100, y 200..650): Furniture Human Scale v1
//   (`sq-furniture-human-scale-v1`) — the two couches are the
//   zones at (230,330,220x100) and (230,450,220x100), seat at
//   each couch's centre, ON the couch. The four cafe tables are
//   the 84x46 tops at (500,345), (850,345), (850,575),
//   (500,575) — seat 50px south of a table's centre (T1, T2)
//   or 49px north of it (T3, T4), on the open floor, so the
//   seated figure sits AT the table with the table behind them
//   (the front-facing sit pose faces the viewer; sitting on the
//   far side would put the tabletop art over the figure's legs).
//   Table 3 sits on its NORTH side: its south side is the patio
//   door zone (800,615,90x35) — walking there would whisk you
//   outside before you could press E. Table 4 sits on its north
//   side too: its south side is 5px from the entrance zone.
// * Practice room ground (src/village/layouts/agoraPractice.js,
//   704x700 at 0.55 scale, picture 704x470 on top — Practice
//   Room Bigger v1, `sq-practice-room-bigger-v1`): the couches
//   are the painted crops at 1.45x, teal (8,198,283,199) and
//   mustard (8,365,335,183) — seat at each centre. The painted
//   tables are big rects, (385,297,154x94) and
//   (341,374,154x83), overlapping each other: Table 1's south
//   side IS Table 2 and Table 2's south side is outside the
//   boundary, so Table 1 sits on its WEST side and Table 2 on its
//   EAST side — the only open floor next to each.
//
// WHY MILO USED TO BE THE ONLY SITTER — and why she isn't
// anymore: sitting needs a seated pose, and only Milo has one
// (public/assets/sprites/milo-sit.png). The eight chibi animals
// have no sit art — so since Chibi Sit v1 (`sq-chibi-sit-v1`)
// a chibi "sits" PERCHED: its normal sprite at full standing
// height (v1.1 — v1 squashed it to 72% and the user said there
// was no need), with a little hop up onto the seat (see
// src/game/entities/chibiSit.js and SpriteAvatarBase.setSitting).
// The scene no longer gates sitting on avatarModel at all, and
// nothing about the seat map itself ever was Milo-specific: the
// same 10 seats serve Milo's sit art and the chibis' perch.
//
// No Phaser here — pure data + geometry, so the tests can drive
// it directly.

export const MILO_SIT_MARKER = 'sq-milo-sit-v1';
// Milo Sit v1.2 (`sq-milo-sit-v1.2`): the practice table seats
// moved ONTO the painted chairs (see below), and table seats
// now use the upright chair pose instead of the cross-legged one.
export const MILO_SIT_V12_MARKER = 'sq-milo-sit-v1.2';
// Furniture Human Scale v1 (`sq-furniture-human-scale-v1`):
// the live couches grew to 220x100 and the tables to 84x46
// tops, so the live seats moved with them — couch seats to
// the new seat centres, table seats to 50px south / 49px north
// of the bigger tables (see below). Practice seats are
// unchanged (painted furniture, cannot grow).
export const FURNITURE_HUMAN_SCALE_MARKER = 'sq-furniture-human-scale-v1';
// Milo Sit v1.5 (`sq-milo-sit-v1.5`): practice Table 1 moved to
// the upper table's WEST chair (407,347) — v1.2's (374,382) was
// the lower table's chair, and its feet landed inside the lower
// table, so the foreground overlay cut her legs mid-shin.
export const MILO_SIT_V15_MARKER = 'sq-milo-sit-v1.5';
// Practice Furniture Revert v1 (`sq-practice-furniture-revert-v1`):
// the practice seats are back to the v1.5 values — couch
// (99,298) / (104,399), Table 1 (407,347) the upper table's
// real west chair, Table 2 (470,424) the lower table's east
// side. The human-scale kit had moved them to (113,301) /
// (113,395) / (407,330) / (450,424) for its bigger code
// couches; those couches are reverted, so the seats come back
// with them. (The task's (360,344) / (520,415) are the ORIGINAL
// v1 table seats, superseded by v1.2/v1.5 — v1's Table 2 seat
// put the sitter on the sleeping cat — so v1.5, not v1, is the
// restored state.)
export const PRACTICE_FURNITURE_REVERT_MARKER = 'sq-practice-furniture-revert-v1';
// Practice Furniture Resize v2 (`sq-practice-furniture-resize-v2`):
// the practice seats move with the resized crops — couch seats
// to the new footprint centres (teal (118,301), mustard
// (138,421)), Table 1 17px north on the same west chair
// (407,330) and Table 2 20px west to (450,424), exactly as the
// reverted v1 kit had them (its seat math was right — only its
// flat code furniture was wrong). Teal seat y301: chin 19px
// above the 198 back top, feet 333, front 353. Mustard seat
// y421: feet 457, on the floor edge at the chair's front;
// the chair is lower than v1's code chair (143 vs 176), so
// the seat sits lower and she shows more torso above the
// back — like sitting in a low-backed chair.
export const PRACTICE_COUCH_RESIZE_V2_MARKER = 'sq-practice-furniture-resize-v2';
// Practice Sit Trigger v1 (`sq-practice-sit-trigger-v1`):
// the practice seats are easier to trigger now. Measured
// with the real collision rule (16px circle around the
// player's feet) against the v2 solids, the nearest open
// floor was 127px from the teal couch seat and 147px from
// the mustard chair seat — both outside the old 120px
// radius, so the user walked right up to the couches and
// no "Sit [E]" prompt ever appeared. The couch solids
// are back strips only now (see agoraPractice.js), so the
// player can walk right up to the seat point itself —
// but the radii grow too, belt and braces, so the prompt
// appears as soon as they are beside the couch, without
// threading the corridor between the two couches.
// Table 2 had the same bug by 1px: its nearest open
// floor is 61px away, just outside its old 60px radius.
export const PRACTICE_SIT_TRIGGER_MARKER = 'sq-practice-sit-trigger-v1';
// Practice Room Bigger v1 (`sq-practice-room-bigger-v1`):
// the room is 704x700 now and the couches are the painted
// crops at 1.45x — teal (8,198,283,199), mustard
// (8,365,335,183) — so the couch seats move to the new
// footprint centres, at the same 59-64% depth that kept
// Milo's chin just above the back in v2 (see miloState.js):
// teal (150,315), chin 5px above the 198 back top, feet 347,
// front bottom 397; mustard (180,482), chin 5px above the
// 365 back top, feet 514, front bottom 548. The table seats
// are unchanged — the tables are still painted, in the
// picture. Radii are the trigger kit's (150 / 170 / 90).
export const PRACTICE_ROOM_BIGGER_MARKER = 'sq-practice-room-bigger-v1';

// Tap the seat itself to sit (click/tap within this many px of the
// seat's sit point, while already standing next to it).
export const SIT_CLICK_RADIUS = 36;

// One seat: where the seated avatar goes (x, y), how close the
// player must be to sit (radius), and what the prompt calls it.
const SEATS = [
  // Agora ground floor — room 'agora-houston', floor 0.
  { id: 'agora-couch-teal', roomId: 'agora-houston', floor: 0, kind: 'couch', label: 'the teal couch', x: 340, y: 380, radius: 120 },
  { id: 'agora-couch-mustard', roomId: 'agora-houston', floor: 0, kind: 'couch', label: 'the mustard chair', x: 340, y: 500, radius: 120 },
  { id: 'agora-table-1', roomId: 'agora-houston', floor: 0, kind: 'table', label: 'Table 1', x: 500, y: 395, radius: 70 },
  { id: 'agora-table-2', roomId: 'agora-houston', floor: 0, kind: 'table', label: 'Table 2', x: 850, y: 395, radius: 70 },
  { id: 'agora-table-3', roomId: 'agora-houston', floor: 0, kind: 'table', label: 'Table 3', x: 850, y: 526, radius: 70 },
  { id: 'agora-table-4', roomId: 'agora-houston', floor: 0, kind: 'table', label: 'Table 4', x: 500, y: 526, radius: 70 },
  // Practice room ground floor — room 'agora-practice', floor 0.
  // v1.2 (`sq-milo-sit-v1.2`): the table seats moved ONTO the
  // painted chairs. The v1 seats sat on open floor EAST of the
  // tables — Table 2's (520,415) put her on the sleeping cat
  // (screenshot `image-4bc0a451.png`), and the cross-legged pose
  // there read as sitting on the floor beside the chair.
  // v1.5 (`sq-milo-sit-v1.5`): v1.2's Table 1 seat (374,382) was
  // NOT the upper table's chair — it is the top of the LOWER
  // table's west chair, and her feet (y399) landed INSIDE the
  // lower table's rect, so the v1.3/v1.4 foreground overlay cut
  // her legs at its top edge (y374), mid-shin, feet gone
  // (screenshot `image-2e9baae9.png`, user: "the legs are cut
  // off weirdly as an attempt to hide them behind the table").
  // The overlays are deleted in v1.5 (see agoraPractice.js) and
  // the seats moved to REAL painted chairs, composite-verified
  // (chair pose pasted onto the practice image at the seat):
  //   * Table 1 — the WEST chair of the upper table, (407,347):
  //     butt on the chair seat, head above the chair back, feet
  //     y364 on open floor, 10px clear of the lower table's top
  //     (374) — no table overlaps her legs at all.
  //   * Table 2 — KEPT at (470,424), the EAST side of the lower
  //     table: feet y441 on the floor east of the table, table
  //     to her west. The north chair (432,402) reads well in a
  //     composite but is nearly unreachable — only a 6-point
  //     sliver of open floor within its 60px prompt radius —
  //     and the east chair (495,440) puts her ON the sleeping
  //     cat. (470,424) has 522 reachable open points, nearest
  //     (496,424).
  //     Practice Furniture Resize v2
  //     (`sq-practice-furniture-resize-v2`): the head-matched
  //     242px chair sitter is 102px wide (the 110px sitter was
  //     46px), so Table 1 moves 17px north on the same west
  //     chair to (407,330) — feet y366, still 8px clear of the
  //     lower table's top — and Table 2 moves 20px west to
  //     (450,424), so her east side just brushes the sleeping
  //     cat's paws (~19px) instead of covering its face. Her
  //     feet (460) land just south of her own table, on open floor.
  // The seat points sit INSIDE the tables' zone rects (the rects
  // are bounding boxes that over-approximate the painted
  // tabletops, and a chair behind a table is inside its rect by
  // definition) — the "not inside a table" check in the tests
  // does not apply to practice table seats for that reason; the
  // renders are the proof. Table 1's north chairs have no clear
  // floor in front of them (the lower table is right there), so
  // the west chair is the only seat for Table 1.
  { id: 'practice-couch-teal', roomId: 'agora-practice', floor: 0, kind: 'couch', label: 'the teal couch', x: 150, y: 315, radius: 150 },
  { id: 'practice-couch-mustard', roomId: 'agora-practice', floor: 0, kind: 'couch', label: 'the mustard chair', x: 180, y: 482, radius: 170 },
  { id: 'practice-table-1', roomId: 'agora-practice', floor: 0, kind: 'table', label: 'Table 1', x: 407, y: 330, radius: 90 },
  { id: 'practice-table-2', roomId: 'agora-practice', floor: 0, kind: 'table', label: 'Table 2', x: 450, y: 424, radius: 90 },
];

/** All seats in this room on this floor — [] where sitting is not built yet. */
export function seatsForRoom(roomId, floorIndex) {
  const floor = Number(floorIndex) || 0;
  return SEATS.filter((s) => s.roomId === roomId && s.floor === floor);
}

/** The nearest seat within its sit radius of (x, y) — or null. */
export function nearestSeat(roomId, floorIndex, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const seat of seatsForRoom(roomId, floorIndex)) {
    const d = Math.hypot(x - seat.x, y - seat.y);
    if (d <= seat.radius && d < bestD) {
      bestD = d;
      best = seat;
    }
  }
  return best;
}

/** The seat whose sit point is within SIT_CLICK_RADIUS of a click
 *  at (x, y) — or null. The scene also requires the player to be
 *  standing next to it (nearestSeat) before the click sits them. */
export function seatAtPoint(roomId, floorIndex, x, y, radius = SIT_CLICK_RADIUS) {
  let best = null;
  let bestD = Infinity;
  for (const seat of seatsForRoom(roomId, floorIndex)) {
    const d = Math.hypot(x - seat.x, y - seat.y);
    if (d <= radius && d < bestD) {
      bestD = d;
      best = seat;
    }
  }
  return best;
}
