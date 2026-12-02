// bnBarrier.js — Barnes & Noble Barrier Extension v1 (`sq-barnes-noble-barrier-v1`).
//
// The B&N room boundary is the real building footprint (OSM way
// 207778027, the River Oaks retail building, projected into the
// 1600x900 floor by RoomLayout._projectSceneRoomShape). That
// polygon's southwest edge is the diagonal (370,389) -> (489,419)
// -> (615,475) -> (691,528), and the whole Children's-shelf area
// (y 560-700) plus the Check Out counter column (x 60-240, y
// 540-755) lie southwest of it — outside the room. That is why
// the Krampus doll v1 was unreachable (the hiding spot sat 134px
// outside the polygon) and why v1.1 + v1.2 were workarounds: a
// hiding spot in the open floor at (530,405) and a register
// interaction point at (420,380).
//
// This kit replaces both workarounds with the correct fix: a
// custom boundary polygon for Barnes & Noble ONLY that bulges
// southwest to include the toy section (the Children's shelves)
// and the Check Out counter. The doll hides among the shelves
// again (the v1 spot, (437,545), 15px north of the third shelf)
// and the register is the real Check Out counter — the (420,380)
// point is gone (see krampusState.js).
//
// The polygon is the real footprint with ONE chain replaced: the
// diagonal F(238.4,377.9) -> G(370.4,389) -> H(489.5,419.9) ->
// I(615.2,475.6) -> J(691.9,528.1) becomes F -> (120,430) ->
// (40,470) -> (40,780) -> (300,780) -> (520,760) -> J. Every
// other vertex is untouched, so the new polygon is a strict
// superset of the old one (pinned by test: every original vertex
// is inside-or-on it, and every new chain point is outside the
// original). The west leg (x=40) sits 20px west of the counter
// column; the south edge (y=780) sits 25px south of the
// Circulation Desk; the Story Corner table (y 790+) and the Grand
// Entrance (y 840+) stay outside, exactly as before.
//
// FLOOR ART: nothing extra to draw. RoomLayout.drawFloor fills
// the whole 1600x900 with carpet, then _drawOutsideRoomMask dims
// everything outside roomBoundary and repaints the boundary
// polygon's interior with carpet + strokes the edge. The mask is
// computed from roomBoundary, so the moment the boundary extends,
// the carpet, the edge trim and the corner dressings follow it —
// the shelves and the counter sit on carpet, not on void. Pinned
// by test: every point that must show carpet (shelf centres,
// counter corners, hiding spot, cafe point) is inside the new
// polygon.
//
// The override lives in RoomLayout._computeBoundary (checked
// first, before the wall_polygon / projected-footprint / fallback
// paths) and fires ONLY for Barnes & Noble (room id
// osm-2180297848, or a room named Barnes & Noble — the gate is
// isBarnesAndNobleRoom in krampusState.js, shared with the doll
// and the cafe so the three B&N features can never drift apart).
// Other bookshops share the bookstore layout but keep the
// standard boundary: the override never fires for them. No server
// change: the server never reads the boundary, the hiding spot,
// or the register point.
//
// Pure logic, no Phaser and no Node APIs, so it is testable in
// vitest and importable from RoomLayout.

import { isBarnesAndNobleRoom } from './krampusState.js';

export const BN_BARRIER_MARKER = 'sq-barnes-noble-barrier-v1';

// The real B&N footprint before the extension: OSM way 207778027
// (retail, 26 points), projected to floor coords by
// RoomLayout._projectSceneRoomShape (scale 1498216.4 px/deg, 72px
// padding). 25 points (closing point removed). Kept here so the
// superset test can pin that the extension only ADDS area.
export const BN_ORIGINAL_FOOTPRINT_POINTS = [
  { x: 241.9, y: 84.9 }, { x: 241.9, y: 203.5 },
  { x: 175.5, y: 207.0 }, { x: 182.6, y: 350.1 },
  { x: 241.3, y: 350.7 }, { x: 238.4, y: 377.9 },
  { x: 370.4, y: 389.0 }, { x: 489.5, y: 419.9 },
  { x: 615.2, y: 475.6 }, { x: 691.9, y: 528.1 },
  { x: 765.1, y: 447.8 }, { x: 768.1, y: 403.0 },
  { x: 807.0, y: 402.4 }, { x: 824.5, y: 712.9 },
  { x: 897.7, y: 828.0 }, { x: 1424.5, y: 828.0 },
  { x: 1423.9, y: 696.0 }, { x: 1351.2, y: 695.4 },
  { x: 1345.4, y: 400.0 }, { x: 1344.6, y: 358.3 },
  { x: 1343.8, y: 285.8 }, { x: 1037.8, y: 289.4 },
  { x: 1036.9, y: 222.4 }, { x: 814.0, y: 225.1 },
  { x: 812.2, y: 72.0 },
];

// The extended B&N boundary: the original footprint with the
// southwest diagonal chain replaced by the bulge below (27
// points). Verified by grid scan (see tests/bnBarrier.test.js):
// simple (no self-intersections), a strict superset of the
// original, the Children's shelves and the whole counter column
// inside with margin, the hiding spot (437,545) 194px inside,
// a walkable buy stance at (300,730) 81px from the Check Out
// counter, and the cafe counter/point untouched (east side).
export const BN_EXTENDED_BOUNDARY_POINTS = [
  { x: 241.9, y: 84.9 }, { x: 241.9, y: 203.5 },
  { x: 175.5, y: 207.0 }, { x: 182.6, y: 350.1 },
  { x: 241.3, y: 350.7 }, { x: 238.4, y: 377.9 },
  { x: 120, y: 430 }, { x: 40, y: 470 }, { x: 40, y: 780 },
  { x: 300, y: 780 }, { x: 520, y: 760 },
  { x: 691.9, y: 528.1 },
  { x: 765.1, y: 447.8 }, { x: 768.1, y: 403.0 },
  { x: 807.0, y: 402.4 }, { x: 824.5, y: 712.9 },
  { x: 897.7, y: 828.0 }, { x: 1424.5, y: 828.0 },
  { x: 1423.9, y: 696.0 }, { x: 1351.2, y: 695.4 },
  { x: 1345.4, y: 400.0 }, { x: 1344.6, y: 358.3 },
  { x: 1343.8, y: 285.8 }, { x: 1037.8, y: 289.4 },
  { x: 1036.9, y: 222.4 }, { x: 814.0, y: 225.1 },
  { x: 812.2, y: 72.0 },
];

/**
 * The extended boundary for this room, or null. Barnes & Noble
 * ONLY — every other room (including other bookshops sharing the
 * bookstore layout) gets null and keeps its standard boundary.
 * Returns a fresh copy so callers cannot mutate the canonical
 * polygon.
 */
export function getBnExtendedBoundary(roomId, roomName) {
  if (!isBarnesAndNobleRoom(roomId, roomName)) return null;
  return BN_EXTENDED_BOUNDARY_POINTS.map((p) => ({ x: p.x, y: p.y }));
}
