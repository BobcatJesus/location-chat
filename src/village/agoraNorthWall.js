// agoraNorthWall.js — Agora north wall, image-panel version
// (`sq-agora-walls-image-v2`). Pure geometry + panel
// constants for the north wall (no Phaser dependency, so it is
// unit-testable). Same approach as the west wall in
// agoraWestWall.js: the wall face is a panel cut from the
// user's reference illustration (`image-c3522aeb.png`), not
// code-drawn shapes.
//
// WHY: the west panel v1 worked, and the user asked to expand
// the same approach to the north wall, including the bar —
// match the reference on both walls. The north wall in the
// reference holds the AGORA sign above the bar, the LIVE MUSIC
// poster, the OPEN sign, TODAY'S SPECIAL, a hanging plant, a
// framed portrait and a guitar — all now painted in the panel.
//
// WHAT IS MASKED OUT (transparent in the PNG since v2.1, so
// the code wall underneath shows through — v2 filled these
// with flat wall tone and that read as a blank orange band):
// * The espresso machine, grinder and cups/steam — the code
//   bar counter (barCounter.js) already draws them, aligned
//   to the same bar zone. A painted machine would double it.
// * Milo's head and beanie — Milo is a live NPC sprite
//   (miloState.js, 41x120 at (580, 300), head top y180); a
//   painted head would double her and float above her body.
// * The jukebox arch top and the countertop sliver — the
//   jukebox and the counter are code-drawn below the panel.
// * The Christmas tree's top and star — the code tree
//   (x 1010+, y 250+) is the tree; the painted top would
//   float above it, disconnected.
// * The cookie jars and plant at the counter's west end —
//   the code jars sit on the counter there.
// Restored on top of the masks (they overlap a mask rect):
// TODAY'S SPECIAL sign and the portrait, which are painted
// decor with no code twin.
//
// ALIGNMENT WITH THE BAR (the panel is visual only — the bar
// still works exactly as before):
// * The panel is 765x200 at game (255, 0): its bottom edge
//   (y=200) is the wall/floor line, the bar zone's top
//   (280, 210) sits 10px below it, and the code bar counter
//   (countertop y ~212) lands exactly where the painted
//   countertop was masked out.
// * Milo's sprite (41x120 at (580, 300), head top y180)
//   stands in front of the transparent Milo mask in the panel
//   — her head is against the wall above the counter, like
//   the reference, and the panel can never cover her.
// * The '☕ AGORA COFFEE BAR' sign zone (410, 282) is a
//   'sign' zone, not a 'poster' — it is NOT suppressed and
//   still draws under the panel.
// * The 4 code 'poster' zones, the 'portrait' zone and the
//   code hanging plant are suppressed on the ground floor
//   (see RoomLayout.js) — they are all painted in the panel
//   now. Their LAYOUT zones stay in layouts/agora.js (tests
//   assert the zone list); only their drawing is skipped.
// * No prompt banner may float across either panel: the v2
//   clamp (clampAgoraPromptX) already covers all 15 prompts
//   against the west wall, and the north panel sits above the
//   floor (y 0..200) where prompts never go.
//
// The room coordinates, the walkable boundary, the bar zone,
// the quest spots and the spawn do not move — only the north
// wall's rendering changes (image panel + suppression of the
// code posters/portrait/hanging plant on the ground floor).
// Patio, upstairs, Lola's untouched.

export const AGORA_WALLS_IMAGE_V2_MARKER = 'sq-agora-walls-image-v2';

// Walls image v2.1 (`sq-agora-walls-image-v2.1`): the v2 panel
// looked wrong live (screenshot `image-830fb287.png`) because the
// masks below were filled with FLAT orange (238,168,89) — a
// ~120px-tall blank band across the wall, since the code bar
// (counter y210, items top y212) and Milo's head (top y204) sit
// BELOW the panel and nothing filled the band. v2.1 rebuilds the
// PNG with the masks TRANSPARENT (alpha 0, 2px feather) instead,
// so the code wall fill underneath (yellow + light/dark bands +
// wainscot + dots) shows through — a normal wall, not a blank
// band. The painted signs that overlap a mask (TODAY'S SPECIAL,
// portrait) are pasted back opaque on top, as in the reference,
// and a 3px ink line is baked into the panel's bottom edge (the
// wall/floor line at game y=200, which the panel otherwise
// covers). The crop, panel rect and painted-element rects are
// unchanged from v2 — only the PNG's masked pixels changed.
export const AGORA_WALLS_IMAGE_V21_MARKER = 'sq-agora-walls-image-v2.1';
export const AGORA_NORTH_WALL_MASK_MODE = 'transparent';

// The image panel: the reference illustration's north wall,
// as a Phaser texture. The PNG is 765x200 — the wall face
// itself, no mask baked in (the north wall is a straight
// rectangle, unlike the west wall's trapezoid), so the game
// just draws it flat at PANEL x/y.
export const AGORA_NORTH_WALL_IMAGE_KEY = 'agora-north-wall';
export const AGORA_NORTH_WALL_IMAGE_PATH = '/assets/sprites/agora-north-wall.png';

// Where the panel came from, so anyone can rebuild it: the
// crop of the 1280x854 reference illustration
// (`image-c3522aeb.png`), x 285-1280, y 0-260 — the north
// wall face above the bar, from the west wall's inner edge
// (x 285, just east of the door) to the illustration's right
// edge. The crop's bottom (y 260) is the countertop line:
// everything below it is the code bar counter, Milo and the
// tree, not wall.
export const AGORA_NORTH_WALL_IMAGE_CROP = { x: 285, y: 0, w: 995, h: 260 };

// The panel's rect on the wall face, in world coords. Uniform
// scale from the crop (765/995 wide, 200/260 tall — both
// 0.769), so nothing is warped. x=255 starts the panel just
// east of the west wall's inner edge (176..200 at y 0..200),
// so the two panels meet at the corner with no gap and no
// overlap; the panel runs to the room's east edge (1020) and
// the wall fill behind it covers the rest to x 1100.
export const AGORA_NORTH_WALL_PANEL = { x: 255, y: 0, w: 765, h: 200 };

// The painted elements' rects on the wall face, in world
// coords — measured from the crop through the panel's uniform
// scale. These are what the panel carries; the code versions
// of the posters/portrait/hanging plant are suppressed on the
// ground floor because they would double these.
export const AGORA_NORTH_WALL_PAINTED = {
  // The big AGORA sign above the bar (crop x 565-825, y 10-105).
  sign: { x: 470, y: 8, w: 200, h: 73 },
  // LIVE MUSIC FRIDAY — 6PM! poster, west of the sign
  // (crop x 375-485, y 10-110).
  liveMusic: { x: 324, y: 8, w: 85, h: 77 },
  // OPEN 8AM–8PM sign, east of the sign (crop x 840-900, y 115-165).
  open: { x: 682, y: 88, w: 46, h: 39 },
  // TODAY'S SPECIAL: GINGERBREAD LATTE! (crop x 845-905, y 165-230).
  special: { x: 686, y: 127, w: 46, h: 50 },
  // Hanging plant, east end (crop x 920-1040, y 0-185).
  hangingPlant: { x: 743, y: 0, w: 93, h: 142 },
  // Framed portrait, east end (crop x 1055-1170, y 55-200).
  portrait: { x: 847, y: 42, w: 89, h: 112 },
  // Guitar leaning by the sign (crop x 540-600, y 100-170).
  guitar: { x: 451, y: 77, w: 46, h: 54 },
};

// What the build script masked out of the panel, in reference
// image coords — the record of what was removed so the code
// versions underneath are the only ones you see. v2 filled these
// with flat wall tone (238, 168, 89) — v2.1 makes them
// TRANSPARENT (alpha 0, see AGORA_NORTH_WALL_MASK_MODE): the
// flat fill was the blank orange band in screenshot
// `image-830fb287.png`. The code versions sit below the panel
// (counter y210, Milo head y180 after the v2.1 size change —
// see miloState.js), so the wall fill showing through the masks
// is the correct backdrop.
export const AGORA_NORTH_WALL_MASKS = {
  westCounterJars: { x: 285, y: 185, w: 85, h: 75 },
  espressoMachine: { x: 335, y: 105, w: 200, h: 155 },
  grinderEdge: { x: 535, y: 150, w: 20, h: 110 },
  miloHead: { x: 600, y: 130, w: 165, h: 130 },
  jukeboxArch: { x: 825, y: 190, w: 235, h: 70 },
  countertopSliver: { x: 285, y: 245, w: 545, h: 15 },
  christmasTreeTop: { x: 1100, y: 150, w: 180, h: 110 },
};

// The Milo-head mask in GAME coords (crop x285, scale 765/995
// wide, 200/260 tall, panel at x255): the transparent window
// Milo's head stands in front of. Her head top is
// MILO_POSITION.y - MILO_DISPLAY_HEIGHT (300 - 120 = 180),
// inside this rect's y range (100..200) and x range (497..624),
// so the panel can never cover her — she is in front of wall,
// like the reference, where her head is against the wall above
// the counter.
export const AGORA_NORTH_WALL_MILO_MASK_GAME = { x: 497, y: 100, w: 127, h: 100 };
