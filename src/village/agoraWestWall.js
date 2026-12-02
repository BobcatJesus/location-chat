// agoraWestWall.js — Agora west wall, image-panel version
// (`sq-agora-walls-image-v2`). Pure geometry + panel
// constants for the west wall (no Phaser dependency, so it is
// unit-testable). The door and window are NOT drawn in code
// any more — they are the user's reference illustration itself.
//
// V2 fixes to the v1 panel, from the user's "ok needs some
// work" (he then asked to extend the same approach to the
// north wall, including the bar — see agoraNorthWall.js):
// * The v1 panel floated: rect y=60 left a 60px yellow gap
//   above it, so the wall read as two strips. v2 aligns the
//   panel to the wall top (y=0) — the panel IS the wall now.
// * The v1 crop (x 0-300) cut the door's right side: the
//   painted door's top-right was clipped by the trapezoid
//   mask. v2 widens the crop to x 0-320, so the whole door
//   (x 100-300 in the reference) fits with room to spare.
// * The v1 crop's uniform scale was slightly off (0.667 wide
//   vs 0.683 tall). v2 is exact: 200/320 = 241/385 = 0.625.
// * The v1 threshold rail was painted by the build script;
//   v2 keeps it, in the door's own wood tone (192, 134, 81).
//
// WHY THE DRAWN VERSIONS FAILED — measured, not guessed.
// v1.1's skew was invisible (10px over 260px, ~2 degrees).
// v2 leaned the door 34px and the window 26px, but the wall's
// diagonal was 96px over 360px (15 degrees) — the door still
// read as upright next to it. v2.1 gave door, window and wall
// ONE shared 15-degree lean, and the user pushed it, and live
// STILL showed the door wrong (screenshot `image-099ab043.png`:
// the window leaned but the door read as a tall upright slab).
// Four drawn versions failed because the drawing kept guessing
// at the reference. The reference door is nearly front-on —
// measured from the illustration itself, its inner edge is only
// ~3-4 degrees from vertical, and the door is 177px wide x
// 335px tall on screen (a 0.53 width/height ratio), NOT the
// tall thin 60x260 slab the code kept drawing. The 96px wall
// diagonal was the root cause: it forced a steep lean AND
// squeezed the door to half its reference width. This version
// stops drawing and uses the illustration:
//
// * The wall diagonal is gentle now — 24px over 360px, about
//   4 degrees, like the reference's own inner edge.
// * The west wall face is a panel cut from the reference image
//   (`image-c3522aeb.png`, the Agora illustration): crop
//   x 0-300, y 0-385 of the 1280x854 original — the west wall
//   with its window (left edge, sky + clouds, sill plants) and
//   its door (vertical planks, wreath with red bow, brass knob).
//   The crop is scaled UNIFORMLY (200/300 wide, 263/385 tall),
//   so the painted door keeps the reference's 0.53 ratio —
//   118px wide x 221px tall on the wall — instead of being
//   warped thin. The crop's bottom is cut just above the couch
//   that hides the door's foot in the illustration, and the
//   door's bottom is finished with a threshold rail in its own
//   wood tone, so the painted door reads as complete.
// * The panel's alpha is masked to the wall face's trapezoid
//   (narrow at the top, full at the bottom), so no yellow
//   corner of the picture hangs over the floor.
// * The painted door is still the REAL exit to the patio
//   (AGORA_WEST_DOOR_EXIT, unchanged from v2.1): the floor
//   strip in front of it switches to floor 2, same pattern as
//   the south patio door. The window stays decorative.
//
// The room coordinates, the walkable boundary, the bar zone,
// the quest spots and the spawn do not move — only the west
// wall's rendering changes (gentler diagonal + image panel),
// plus the exit label moving under the painted door's foot.
// The monstera stays the moderate potted plant from v1.1.
// The prompt clamp from v2/v2.1 stays: every player-following
// prompt is clamped east of the wall face.

export const AGORA_PERSPECTIVE_34_V2_MARKER = 'sq-agora-perspective-34-v2';
export const AGORA_PERSPECTIVE_34_V21_MARKER = 'sq-agora-perspective-34-v2.1';
export const AGORA_WEST_WALL_IMAGE_MARKER = 'sq-agora-west-wall-image-v1';
export const AGORA_WALLS_IMAGE_V2_MARKER = 'sq-agora-walls-image-v2';

// How far west the wall's top inner corner recedes from the
// room's west edge (minX). 24px over the 360px diagonal is
// about 4 degrees from vertical — the reference image's own
// inner edge (~3-4 degrees), not v2/v2.1's 96px (15 degrees),
// which forced the steep lean that made every drawn door read
// wrong and squeezed it to half its reference width.
export const AGORA_WEST_WALL_ANGLE = 24;

// The y where the diagonal meets the room's west edge and the
// wall runs straight south from there. Unchanged from v2.1.
export const AGORA_WEST_WALL_DIAG_END_Y = 360;

// The image panel: the reference illustration's west wall,
// as a Phaser texture. The PNG is 200x263 with the trapezoid
// mask baked into its alpha — transparent outside the wall
// face — so the game just draws it flat at PANEL x/y, no
// runtime warp, no mesh, nothing to drift.
export const AGORA_WEST_WALL_IMAGE_KEY = 'agora-west-wall';
export const AGORA_WEST_WALL_IMAGE_PATH = '/assets/sprites/agora-west-wall.png';

// Where the panel came from, so anyone can rebuild it: the
// crop of the 1280x854 reference illustration
// (`image-c3522aeb.png`), x 0-320, y 0-385 — the west wall
// face with its window and door. v2 widens the crop from 300
// to 320 so the whole door (x 100-300 in the reference) fits
// instead of being clipped by the mask at its top-right.
// Bottom cut just above the couch that hides the door's foot
// in the illustration.
export const AGORA_WEST_WALL_IMAGE_CROP = { x: 0, y: 0, w: 320, h: 385 };

// The panel's rect on the wall face, in world coords. Uniform
// scale from the crop (200/320 wide, 241/385 tall — both
// 0.625), so the painted door keeps the reference's
// proportions. v2 aligns the panel to the wall top (y=0):
// the v1 panel floated at y=60, leaving a 60px yellow gap
// above it.
export const AGORA_WEST_WALL_PANEL = { x: 0, y: 0, w: 200, h: 241 };

// The baked-in trapezoid mask's right edge, in panel-local
// coords: the wall's inner edge at the panel's top (game y=0)
// and bottom (game y=241), from westWallInnerEdgeX. The PNG is
// transparent east of this edge.
export const AGORA_WEST_WALL_PANEL_MASK = { topRightX: 176, bottomRightX: 192 };

// The painted door's rect on the wall face, in world coords —
// measured from the crop (door x 100-300, y 62-385 in the
// reference) through the panel's uniform scale. 111x202 is a
// 0.55 width/height ratio, the reference door's own ratio.
// The exit strip (AGORA_WEST_DOOR_EXIT) sits on the floor in
// front of this rect's lower half.
export const AGORA_WEST_WALL_PAINTED_DOOR = { x: 62, y: 39, w: 111, h: 202 };

// The painted window's rect, same derivation (crop x 0-93,
// y 0-350). It is cut off by the panel's left edge, exactly as
// it is cut off by the illustration's left edge. Decorative.
export const AGORA_WEST_WALL_PAINTED_WINDOW = { x: 0, y: 0, w: 58, h: 219 };

// The walk-through trigger for the west door exit: the floor in
// front of the painted door, inside the boundary (200..1100,
// 200..650). Clear of the bar (x >= 280), the teal couch
// (y >= 340) and the stairs (y >= 500) — reachable by walking
// north up the west wall, and by clicking the door (tap-to-move
// clamps the click to the boundary, inside this strip). Stepping
// on it switches to the patio, exactly like the south door.
// Unchanged from v2.1: the painted door moved, the strip still
// overlaps its lower half.
export const AGORA_WEST_DOOR_EXIT = {
  x: 200, y: 210, w: 70, h: 120, label: '🌿 Outside', toFloor: 2,
};
// Where the '🌿 Outside' label is painted on the wall: under
// the painted door's foot (its centre x, just below its
// bottom edge at y=241).
export const AGORA_WEST_DOOR_EXIT_LABEL = { x: 118, y: 258 };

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

// The monstera, kept from v1.1 as a moderate potted plant (the
// v1 leaves were ~130px tall and dominated the corner). Pot
// (138, 520, 30, 24); five leaves, the tallest reaching y~425 —
// below the painted door's bottom edge and the window sill, clear of the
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
