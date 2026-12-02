// agoraWestWall.js — Agora west wall, 3/4 Perspective v2
// (`sq-agora-perspective-34-v2`). Pure geometry for the ANGLED
// west wall (no Phaser dependency, so it is unit-testable).
//
// WHY v1.1 FAILED — and why this is a fresh rewrite, not a tweak
// of the old skew values. The user pushed v1.1 (marker confirmed
// True in his clone) and live STILL showed the door and window
// facing the wrong way (screenshot `image-82207a45.png`: upright
// rectangles flat on a straight yellow wall, "Grab a light"
// banner floating across them). Three separate bugs, all in the
// v1.1 geometry:
//
// (1) The skew was invisible. v1.1 shifted the door's top edge
// west by 10px over a 260px height — about 2 degrees. On screen
// that reads as a perfectly upright rectangle, i.e. flat, facing
// sideways. A skew has to be big enough to SEE: v2 uses 34px
// (door) and 26px (window), about 8-9 degrees, so the door and
// window are unmistakable parallelograms.
//
// (2) The door and window were mostly NOT on the angled face.
// v1.1's diagonal ran only from y=0 to y=200, but the door was
// moved down to y=150 to clear the Menu button — so 210 of its
// 260px sat on the straight wall below the diagonal, facing
// east. v2's diagonal runs the full height of the door and
// window: it starts at the top corner (x=104, y=0) and runs down
// to (x=200, y=360), and the door (y=100..360) and window
// (y=100..260) sit entirely ON it, facing southeast toward the
// viewer, like the reference image.
//
// (3) The banner in the screenshot was never clamped. v1.1
// clamped only the drinkPrompt ("Coffee bar"), but the banner
// floating across the door was the LIGHTS prompt ("Grab a light
// string…") — a different prompt object, which v1.1 never
// touched. v2 clamps EVERY player-following prompt on the Agora
// ground floor (see VillageScene: one loop over all of them),
// not just the drink one.
//
// Geometry: the wall's top inner corner sits 96px west of the
// room's west edge (x=104 at y=0) and its inner edge runs
// diagonally down to (200, 360), then straight south along
// x=200 to the floor's south edge — a pentagon face, narrow at
// the top (104px) and full at the bottom (200px), receding to
// the back so its face points southeast, toward the viewer, like
// the reference image's west wall. The north wall extends west
// to that top corner so the two walls meet cleanly with no
// dimmed notch. The door and window sit ON the angled face as
// strong parallelograms (top edges shifted west by their skew),
// side by side at the same height: door with vertical planks
// that follow the skew, wreath with red bow, brass knob;
// window with sky, clouds, mullions that follow the skew, sill
// and a small plant. The door stays decorative: visual only, no
// zone, no solid, no interact. The room coordinates, the
// walkable boundary, the bar zone, the quest spots and the
// spawn do not move — only the rendering of the west wall (and
// the door/window on it) changes. The monstera stays the
// moderate potted plant from v1.1.

export const AGORA_PERSPECTIVE_34_V2_MARKER = 'sq-agora-perspective-34-v2';

// How far west the wall's top inner corner recedes from the
// room's west edge (minX). 96px over the 360px diagonal is
// about 15 degrees from vertical — the same strong diagonal as
// the reference image's west wall, and big enough to see at a
// glance, unlike v1.1's 64px over 200px (which the door mostly
// sat below anyway).
export const AGORA_WEST_WALL_ANGLE = 96;

// The y where the diagonal meets the room's west edge and the
// wall runs straight south from there. 360 is the door's bottom
// edge, so the whole door — and the whole window — sits on the
// angled face, never on the straight part.
export const AGORA_WEST_WALL_DIAG_END_Y = 360;

// x of the wall's inner edge at height y (minX = room west edge).
// Above the diagonal end the edge is the diagonal; at and below
// it, it is the room's west edge.
export function westWallInnerEdgeX(y, minX = 200, diagEndY = AGORA_WEST_WALL_DIAG_END_Y) {
  if (y <= 0) return minX - AGORA_WEST_WALL_ANGLE;
  if (y >= diagEndY) return minX;
  return minX - AGORA_WEST_WALL_ANGLE + (AGORA_WEST_WALL_ANGLE * y) / diagEndY;
}

// The wall face as a pentagon: outer edge, top edge, diagonal
// inner edge down to (minX, diagEndY), then straight south along
// minX to the floor's south edge.
export function westWallFacePoints(minX = 200, diagEndY = AGORA_WEST_WALL_DIAG_END_Y, maxY = 650) {
  return [
    { x: 0, y: 0 },
    { x: minX - AGORA_WEST_WALL_ANGLE, y: 0 },
    { x: minX, y: diagEndY },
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
// face, facing southeast toward the viewer. The skews are LARGE
// on purpose (v1.1's 10px/8px were invisible): 34px over 260px
// and 26px over 160px, about 8-9 degrees, so the parallelogram
// is obvious at a glance. Both sit ON the diagonal (top y=100,
// door bottom y=360 = the diagonal end, window bottom y=260),
// side by side at the same height, and both stay west of the
// diagonal inner edge at their top (door top-right x=62 and
// window top-right x=126, both west of the edge at y=100,
// x=130.7) and west of the wainscot (x < 178).
export const AGORA_WEST_DOOR = { x: 36, y: 100, w: 60, h: 260, skew: 34 };
export const AGORA_WEST_WINDOW = { x: 104, y: 100, w: 48, h: 160, skew: 26 };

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

// The monstera, kept from v1.1 as a moderate potted plant (the
// v1 leaves were ~130px tall and dominated the corner). Pot
// (138, 520, 30, 24); five leaves, the tallest reaching y~425 —
// below the door's bottom edge and the window sill, clear of the
// wainscot (x < 178) and the stairs (x >= 215).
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
// 8px. Agora ground floor only (minX 200, diagonal end 360).
// v2: this is applied to EVERY player-following prompt in
// VillageScene, not just the drink prompt — v1.1 clamped only
// the drink prompt and the lights prompt ("Grab a light
// string…") still floated across the door in the screenshot.
export function clampAgoraPromptX(x, width, y, minX = 200, diagEndY = AGORA_WEST_WALL_DIAG_END_Y) {
  const edge = westWallInnerEdgeX(y, minX, diagEndY);
  return Math.max(x, edge + 8 + width / 2);
}
