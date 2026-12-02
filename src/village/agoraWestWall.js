// agoraWestWall.js — Agora west wall, 3/4 Perspective v2.1
// (`sq-agora-perspective-34-v2.1`). Pure geometry for the ANGLED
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
// and a small plant. v2.1: the door is a REAL exit to the patio
// (see AGORA_WEST_DOOR_EXIT below) — it is no longer decorative
// only. The room coordinates, the walkable boundary, the bar
// zone, the quest spots and the spawn do not move — only the
// rendering of the west wall (and the door/window on it) changes,
// plus the one walk-through exit strip in front of the door. The
// monstera stays the moderate potted plant from v1.1.

export const AGORA_PERSPECTIVE_34_V2_MARKER = 'sq-agora-perspective-34-v2';
export const AGORA_PERSPECTIVE_34_V21_MARKER = 'sq-agora-perspective-34-v2.1';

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

// WHY v2 FAILED — measured, not guessed. The user pushed v2
// and live STILL showed the door reading as an upright rectangle
// while the window leaned (screenshot `image-099ab043.png`).
// I measured that screenshot's pixels: the v2 door DID lean in
// code — its left edge moves 0 -> 34px east over the visible
// height and its planks slant 31px — but it still READ as
// upright, for three reasons, all in the v2 geometry:
//
// (1) The lean was HALF the wall's. The wall's diagonal is 96px
// over 360px, about 15 degrees from vertical. The door leaned
// 34px over 260px (7.5 degrees) and the window 26px over 160px
// (9.2 degrees) — two DIFFERENT leans, neither of them the
// wall's. A shape sitting ON a face must lean WITH the face:
// its edges parallel to the face's diagonal. At 7.5 degrees the
// tall narrow door's edges look vertical next to the wall's
// 15-degree diagonal, so the eye reads "upright, not on the
// wall", while the short window's 9.2 degrees reads as a lean.
// v2.1 gives door and window ONE shared lean — the wall's own
// diagonal, 96/360 — computed from a single constant, so they
// can never drift apart again: door skew 69px, window skew 43px,
// both about 15 degrees.
//
// (2) Bits of the window did NOT follow the skew at all. The
// sill was an axis-aligned polygon, the plant pot a hard-coded
// fillRect at x=128, the leaves a hard-coded circle at
// (134, 246) and the clouds hard-coded circles — all drawn as
// if the window were upright, fighting the lean of the frame
// around them. v2.1 computes the sill, the plant and the clouds
// from the window constants via skewedX, like everything else.
//
// (3) The door's left edge sat ON the room's vertical outer ink
// line (x=0..2) and its top hid behind the Menu button, so the
// visible door was a vertical slab between two vertical lines.
// v2.1 moves the door's bottom east (bottom-left x=70) so the
// whole door sits visibly inside the angled face, and its lean
// is now unmistakable (69px over 260px).
//
// NEW in v2.1 — the door is REAL. The user asked for the west
// door to lead to the outside area: it now does. AGORA_WEST_DOOR
// _EXIT is a walk-through `door` zone in front of the painted
// door, inside the walkable boundary (the painted door itself
// sits outside the boundary, on the wall, so the player can
// never step on it — the trigger strip is the floor in front of
// it). Same pattern as the south patio door: type 'door',
// toFloor 2, solid false, so the scene's escalator check
// switches the player to the patio (floor 2, the same outside
// area, landing at the patio spawn by the south door). The
// generic 'door' floor drawing is skipped for it (the painted
// door IS the door — a lit gold rectangle on the floor would be
// a second, fake door); its '🌿 Outside' label is painted under
// the door on the wall instead (see RoomLayout).
export const AGORA_WEST_WALL_LEAN = AGORA_WEST_WALL_ANGLE / AGORA_WEST_WALL_DIAG_END_Y;

// The skew a rect of this height needs to lean WITH the wall
// face: height * the wall's diagonal ratio, rounded to a whole
// pixel. One function, one lean — the door and the window can
// never be given different angles again.
export function westWallLeanSkew(height) {
  return Math.round(height * AGORA_WEST_WALL_LEAN);
}

// The walk-through trigger for the west door exit: the floor in
// front of the painted door, inside the boundary (200..1100,
// 200..650). Clear of the bar (x >= 280), the teal couch
// (y >= 340) and the stairs (y >= 500) — reachable by walking
// north up the west wall, and by clicking the door (tap-to-move
// clamps the click to the boundary, inside this strip). Stepping
// on it switches to the patio, exactly like the south door.
export const AGORA_WEST_DOOR_EXIT = {
  x: 200, y: 210, w: 70, h: 120, label: '🌿 Outside', toFloor: 2,
};
// Where the '🌿 Outside' label is painted on the wall, under the
// door's foot (the door's centre x at its bottom edge, y=360).
export const AGORA_WEST_DOOR_EXIT_LABEL = { x: 100, y: 378 };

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
// face, facing southeast toward the viewer. The skews are the
// WALL's lean (v2.1): 69px over 260px and 43px over 160px, both
// about 15 degrees — the same angle as the wall diagonal, so the
// door and the window lean WITH the face and with each other.
// Both sit ON the diagonal (top y=100, door bottom y=360 = the
// diagonal end, window bottom y=260), side by side at the same
// height with a steady ~12px gap between them at every shared
// height, and both stay west of the diagonal inner edge at their
// top (door top-right x=61 and window top-right x=121, both west
// of the edge at y=100, x=130.7) and west of the wainscot
// (x < 178).
export const AGORA_WEST_DOOR = { x: 70, y: 100, w: 60, h: 260, skew: 69 };
export const AGORA_WEST_WINDOW = { x: 116, y: 100, w: 48, h: 160, skew: 43 };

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
