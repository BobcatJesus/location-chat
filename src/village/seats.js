// seats.js — where you can SIT in Side Quest
// (Milo Sit v1, `sq-milo-sit-v1`).
//
// Per-room seat map: one entry per seat, with the exact spot the
// seated avatar stands on (x, y) and how close the player must be
// to sit there (radius). The scene (VillageScene) turns these into
// the "Sit [E]" prompt, the E / click-to-sit actions, and the
// stand-up spot (you return to where you sat down from).
//
// SCOPE — Agora ground floor + practice room ground floor only,
// Milo human avatar only (see the notes below). The upstairs,
// patio and Lola's have no seats yet: adding them is a data-only
// change (more entries in SEATS), no scene change.
//
// WHERE THE SEATS COME FROM (measured from the layouts):
// * Agora ground (src/village/layouts/agora.js, 1200x700,
//   boundary x 200..1100, y 200..650): the two couches are the
//   zones at (240,340,200x60) and (240,430,200x60) — seat at each
//   couch's centre, ON the couch. The four cafe tables are the
//   60px circles at (480,345), (850,345), (850,580), (500,575) —
//   seat 45-50px off the table's centre, on the open floor, so the
//   seated figure sits AT the table with the table behind them
//   (the front-facing sit pose faces the viewer; sitting on the
//   far side would put the tabletop art over the figure's legs).
//   Table 3 sits on its NORTH side: its south side is the patio
//   door zone (800,615,90x35) — walking there would whisk you
//   outside before you could press E. Table 4 sits on its north
//   side too: its south side is 5px from the entrance zone.
// * Practice room ground (src/village/layouts/agoraPractice.js,
//   704x470 at 0.55 scale): the painted couches are the zones at
//   (11,245,176x107) and (11,341,187x116) — seat at each centre.
//   The painted tables are big rects, (385,297,154x94) and
//   (341,374,154x83), overlapping each other: Table 1's south
//   side IS Table 2 and Table 2's south side is outside the
//   boundary, so Table 1 sits on its WEST side and Table 2 on its
//   EAST side — the only open floor next to each.
//
// WHY MILO ONLY: sitting needs a seated pose, and only Milo has
// one (public/assets/sprites/milo-sit.png). The eight chibi
// animals have no sit art — a chibi "sitting" would need a
// per-model squashed pose or new art, so the scene gates sitting
// on avatarModel === 'milo' and chibis simply never see a seat
// prompt. Nothing about the seat map itself is Milo-specific:
// if a chibi ever gets sit art, the gate is the only thing to
// change.
//
// No Phaser here — pure data + geometry, so the tests can drive
// it directly.

export const MILO_SIT_MARKER = 'sq-milo-sit-v1';
// Milo Sit v1.2 (`sq-milo-sit-v1.2`): the practice table seats
// moved ONTO the painted chairs (see below), and table seats
// now use the upright chair pose instead of the cross-legged one.
export const MILO_SIT_V12_MARKER = 'sq-milo-sit-v1.2';

// Tap the seat itself to sit (click/tap within this many px of the
// seat's sit point, while already standing next to it).
export const SIT_CLICK_RADIUS = 36;

// One seat: where the seated avatar goes (x, y), how close the
// player must be to sit (radius), and what the prompt calls it.
const SEATS = [
  // Agora ground floor — room 'agora-houston', floor 0.
  { id: 'agora-couch-teal', roomId: 'agora-houston', floor: 0, kind: 'couch', label: 'the teal couch', x: 340, y: 370, radius: 120 },
  { id: 'agora-couch-mustard', roomId: 'agora-houston', floor: 0, kind: 'couch', label: 'the mustard chair', x: 340, y: 460, radius: 120 },
  { id: 'agora-table-1', roomId: 'agora-houston', floor: 0, kind: 'table', label: 'Table 1', x: 480, y: 395, radius: 70 },
  { id: 'agora-table-2', roomId: 'agora-houston', floor: 0, kind: 'table', label: 'Table 2', x: 850, y: 395, radius: 70 },
  { id: 'agora-table-3', roomId: 'agora-houston', floor: 0, kind: 'table', label: 'Table 3', x: 850, y: 535, radius: 70 },
  { id: 'agora-table-4', roomId: 'agora-houston', floor: 0, kind: 'table', label: 'Table 4', x: 500, y: 530, radius: 70 },
  // Practice room ground floor — room 'agora-practice', floor 0.
  // v1.2 (`sq-milo-sit-v1.2`): the table seats moved ONTO the
  // painted chairs. The v1 seats sat on open floor EAST of the
  // tables — Table 2's (520,415) put her on the sleeping cat
  // (screenshot `image-4bc0a451.png`), and the cross-legged pose
  // there read as sitting on the floor beside the chair. The
  // chairs are the painted wooden chairs on the NORTH side of
  // each table, facing the viewer: Table 1's north-west chair
  // seat is (374,382), Table 2's north chair seat is (470,424)
  // — both verified by compositing the chair pose onto the
  // practice image at those points: she sits IN the chair, head
  // above the chair back, feet on the floor, table to her side.
  // The seat points sit INSIDE the tables' zone rects (the rects
  // are bounding boxes that over-approximate the painted
  // tabletops, and a chair behind a table is inside its rect by
  // definition) — the "not inside a table" check in the tests
  // does not apply to practice table seats for that reason; the
  // renders are the proof. Table 1's north chairs have no clear
  // floor in front of them (the lower table is right there), so
  // the north-west chair is the only seat for Table 1.
  { id: 'practice-couch-teal', roomId: 'agora-practice', floor: 0, kind: 'couch', label: 'the teal couch', x: 99, y: 298, radius: 120 },
  { id: 'practice-couch-mustard', roomId: 'agora-practice', floor: 0, kind: 'couch', label: 'the mustard chair', x: 104, y: 399, radius: 120 },
  { id: 'practice-table-1', roomId: 'agora-practice', floor: 0, kind: 'table', label: 'Table 1', x: 374, y: 382, radius: 60 },
  { id: 'practice-table-2', roomId: 'agora-practice', floor: 0, kind: 'table', label: 'Table 2', x: 470, y: 424, radius: 60 },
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
