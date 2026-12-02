// agoraWestWall.js — Agora west wall, 3/4 Perspective v1.1
// (`sq-agora-perspective-34-v1.1`). Pure geometry for the ANGLED
// west wall (no Phaser dependency, so it is unit-testable).
//
// The perspective v1 kit drew the west wall as a straight vertical
// strip (x 0..200) with the door and window standing upright on
// it, facing EAST (into the room). From the viewer's seat that
// reads as sideways — the user said "the door and window are
// facing the wrong way" (live screenshot `image-a18f1cae.png`).
// In the reference image the west wall is NOT a straight strip:
// it is ANGLED, receding to the back (northwest), so its face
// points SOUTHEAST, toward the viewer — and the door and window
// on it face southeast too, so you see their fronts.
//
// Geometry: the wall's top inner corner sits AGORA_WEST_WALL_ANGLE
// px west of the room's west edge, and the inner edge runs
// diagonally from there down to (minX, minY), where it meets the
// room's west edge and runs straight south. The north wall extends
// west to that top corner so the two walls meet cleanly with no
// dimmed notch. The door and window sit ON the angled face as
// slight parallelograms (their top edges shifted west by `skew`),
// so they read as standing on the angled plane, facing southeast.
// The door stays decorative: visual only, no zone, no solid, no
// interact. The room coordinates, the walkable boundary, the bar
// zone, the quest spots and the spawn do not move — only the
// rendering of the west wall (and the door/window on it) changes.
//
// The screenshot also showed three more things this kit fixes:
// (1) the white "Coffee bar" banner floating across the wall is
// the drinkPrompt — a player-following prompt, not the nameplate
// on the bar front (that one is already correctly placed in
// RoomLayout). `clampAgoraPromptX` keeps it east of the wall
// face. (2) The monstera was oversized — giant leaves dominating
// the corner. It is scaled down to a moderate potted plant here.
// (3) The door/window sat too high — the wreath was cut off by
// the top UI. They move down (top y=150 now) and the wainscot
// follows the angled inner edge, so the lower wall reads as a
// composed scene, not bare yellow.

export const AGORA_PERSPECTIVE_34_V11_MARKER = 'sq-agora-perspective-34-v1.1';

// How far west the wall's top inner corner recedes from the
// room's west edge (minX). 64px over the 200px north-wall height
// is ~18 degrees from vertical — the same strong diagonal as the
// reference image's west wall.
export const AGORA_WEST_WALL_ANGLE = 64;

// x of the wall's inner edge at height y (minX = room west edge,
// minY = room north edge, i.e. where the diagonal meets the
// straight south run). Above minY the edge is the diagonal;
// at and below minY it is the room's west edge.
export function westWallInnerEdgeX(y, minX = 200, minY = 200) {
  if (y <= 0) return minX - AGORA_WEST_WALL_ANGLE;
  if (y >= minY) return minX;
  return minX - AGORA_WEST_WALL_ANGLE + (AGORA_WEST_WALL_ANGLE * y) / minY;
}

// The wall face as a pentagon: outer edge, top edge, diagonal
// inner edge down to (minX, minY), then straight south along
// minX to the floor's south edge.
export function westWallFacePoints(minX = 200, minY = 200, maxY = 650) {
  return [
    { x: 0, y: 0 },
    { x: minX - AGORA_WEST_WALL_ANGLE, y: 0 },
    { x: minX, y: minY },
    { x: minX, y: maxY },
    { x: 0, y: maxY },
  ];
}

// x of a point on a skewed vertical at height y: the skew shifts
// the top of a vertical line west by `skew` over its height
// (bottomY - height .. bottomY).
export function skewedX(xBottom, y, bottomY, height, skew) {
  return xBottom - (skew * (bottomY - y)) / height;
}

// Door / window: bottom-left based rects; the top edge is shifted
// west by `skew`, so each reads as standing on the angled wall
// face, facing southeast toward the viewer. Both sit lower than
// the v1 door/window (top y=150, not y=30) so the wreath is clear
// of the top UI. Both stay clear of the wainscot (the diagonal
// band at their heights is east of x=160) and of the stairs
// (x >= 215) and the floor interior (x >= 200).
export const AGORA_WEST_DOOR = { x: 12, y: 150, w: 64, h: 260, skew: 10 };
export const AGORA_WEST_WINDOW = { x: 88, y: 150, w: 64, h: 160, skew: 8 };

// The four corners of a skewed rect, clockwise from the top-left:
// top edge shifted west by `skew`, bottom edge unshifted.
export function skewedRectCorners(r) {
  const bottom = r.y + r.h;
  return [
    { x: r.x - r.skew, y: r.y },
    { x: r.x + r.w - r.skew, y: r.y },
    { x: r.x + r.w, y: bottom },
    { x: r.x, y: bottom },
  ];
}

// The monstera, scaled down to a moderate potted plant (the
// perspective v1 leaves were ~130px tall and dominated the
// corner, like the screenshot's giant green mass). Pot (138, 520,
// 30, 24); five leaves, the tallest reaching y~425 — below the
// door's bottom edge and the window sill, clear of the wainscot
// (x < 178) and the stairs (x >= 215).
export const AGORA_WEST_MONSTERA = {
  pot: { x: 138, y: 520, w: 30, h: 24 },
  leaves: [
    { cx: 148, cy: 470, w: 16, h: 60 },
    { cx: 158, cy: 460, w: 18, h: 70 },
    { cx: 140, cy: 485, w: 14, h: 50 },
    { cx: 163, cy: 480, w: 16, h: 60 },
    { cx: 153, cy: 495, w: 14, h: 45 },
  ],
};

// Clamp a player-following prompt (centre x, laid-out width,
// baseline y) so its left edge never crosses the west wall face:
// it stays over the room floor, east of the wall, instead of
// floating across the door and window. The prompt is wide (the
// "Coffee bar" text is ~380px), so even when the player stands
// east of the wall its left half can hang over the wall — the
// clamp shifts it east until its left edge clears the face by
// 8px. Agora ground floor only (minX 200, minY 200).
export function clampAgoraPromptX(x, width, y, minX = 200, minY = 200) {
  const edge = westWallInnerEdgeX(y, minX, minY);
  return Math.max(x, edge + 8 + width / 2);
}
