// agoraPractice.js — the Agora PRACTICE room (`sq-practice-room-v1.1`).
//
// A separate room that is IDENTICAL to the user's reference
// illustration (`image-c3522aeb.png`, the Agora illustration) — a
// clean sandbox for perfecting the look, without touching the live
// Agora ground floor. The live room has been through many
// perspective/wall kits (v1, v1.1, v1.2, v2, v2.1, image v1, image
// v2, image v2.1) and still looks wrong live; this room gets the
// look right first, and whatever works here can be ported back
// later.
//
// HOW IT WORKS — the reference image IS the room, SCALED DOWN:
// * v1 drew the 1280x854 illustration 1:1 as the world, and the
//   player (a ~52px-tall chibi, targetHeight 52 in
//   SpriteAvatarBase) came out very, very tiny next to it —
//   screenshot `image-4fed4fa8.png`: the bunny is a speck next
//   to the teal couch, the rug, the bar and the tables.
// * v1.1 (`sq-practice-room-v1.1`) does NOT enlarge the player.
//   The image is the problem, not the player: the illustration
//   is a dollhouse close-up, so its furniture is drawn far bigger
//   than game scale. The whole room is shrunk by
//   PRACTICE_ROOM_SCALE = 0.55, so the furniture matches the
//   normal player size, like the live Agora (1200x700 ground
//   floor). The player, the avatar system and the live Agora
//   are untouched — only this room's world is smaller.
// * The scale was picked from two yardsticks that agree:
//   - Milo: the painted Milo's VISIBLE height (beanie top ~y115
//     to the counter top ~y330) is ~215px in the illustration;
//     the live Milo's display height is 120px (miloState.js),
//     so 120 / 215 ≈ 0.56. NOTE (`sq-human-avatar-milo-v1.3`):
//     that 215px is only her head + shoulders — her legs are
//     hidden behind the bar — so it is NOT her full height and
//     must never be compared to a player's full body. The head
//     is the real yardstick: painted head ~108px in the
//     illustration (beanie top ~y130, chin ~y238), ~59px at
//     0.55; sprite head ~183px of a 751px figure, so a
//     head-matched Milo PLAYER is 244px here
//     (PRACTICE_MILO_PLAYER_TARGET_HEIGHT, miloState.js).
//     v1.1's 285px used sprite head 161 (chin guessed at y175;
//     the face actually runs to ~y197) and was oversized, and
//     v1.2 masked the painted Milo out and put a code NPC at
//     the bar at 180px — reverted in v1.3 at the user's word:
//     the ORIGINAL painted barista stays, no code sprite.
//   - The rug: ~550px wide in the illustration, 320px wide in
//     the live Agora, so 320 / 550 ≈ 0.58.
//   Both land at ~0.55–0.58, so 0.55 it is: the painted Milo's
//   VISIBLE upper body reads ~118px tall at 0.55 — but that is
//   head + shoulders only, NOT her full height (see the Milo
//   note above: a head-matched Milo PLAYER is 244px, v1.3).
//   The rug is ~303px wide (vs live 320px). The room is 704x470.
// * Every coordinate below is the v1 1:1 measurement (kept in
//   the comments) passed through `s()` — one scale, applied
//   everywhere, so the picture, the zones, the Milo hit areas
//   and the exit strip all stay in register. RoomLayout draws
//   the illustration at PRACTICE_ROOM_W x PRACTICE_ROOM_H, so
//   the picture shrinks with the world — no warp, the aspect
//   ratio is preserved (704/470 ≈ 1280/854).
// * Milo is the PAINTED Milo in the illustration — no code Milo
//   sprite is spawned (the sprite is 41px wide; the painted
//   Milo is ~155px wide at 1:1, so a live sprite would double
//   her, or read as a small doll in front of her). Talking to
//   her works through PRACTICE_MILO below: VillageScene's
//   painted-Milo fallback (click her face / press E near the
//   bar) opens her normal dialogue panel with the same drinks,
//   2 coins each. The cat is the PAINTED sleeping cat (bottom
//   right) — no live cat spawns here (CafeCat is gated to
//   'agora-houston').
// * The bar still sells coffee: the invisible counter zone
//   registers in interactZones, so E at the bar buys a coffee
//   for 2 coins through the normal instant buy (the practice
//   room is not 'agora-houston', so no decor shop opens).
// * The west door is a REAL exit to the patio (floor 1, the
//   live Agora's patio, reused verbatim — same tables, string
//   lights, return door). Walk into the floor strip in front of
//   the painted door, or click the painted door (tap-to-move
//   clamps the click to the boundary, inside the strip).
// * NO quest content lives here: every quest system gates on
//   roomId === 'agora-houston', so the puzzle, tree, lights,
//   hat, present, key and cat systems are all no-ops in this
//   room. The practice room is look + walk + talk + coffee only.
//
// WIRING (same pattern as the live Agora):
// * rooms.js has the 'agora-practice' featured room (same GPS
//   spot as the Agora, nudged ~11m north so its map pin does
//   not sit exactly on top of the Agora's), and accessPolicy.js
//   lists it as open-access, so ?openRoom=agora-practice and
//   the landing-page button both enter it with no GPS gate.
// * layoutPicker.js returns this layout for 'agora-practice'
//   BEFORE the 'agora' catch-all (which would otherwise return
//   the live Agora layout), and VillageCanvas.jsx forces it the
//   same way it forces the live Agora layout.
// * The landing page (app.jsx RetroLandingPage) has an
//   "Agora, practice" button next to the other room buttons.

import { agora } from './agora.js';

export const PRACTICE_ROOM_MARKER = 'sq-practice-room-v1.1';
export const PRACTICE_ROOM_V13_MARKER = 'sq-human-avatar-milo-v1.3';
export const PRACTICE_ROOM_ID = 'agora-practice';
export const PRACTICE_ROOM_NAME = 'Agora Practice';

// Practice Room v1.1 (`sq-practice-room-v1.1`): the whole room
// is the reference illustration scaled DOWN by this factor — see
// the header for why (painted Milo ~215px visible vs live Milo
// 120px; rug ~550px vs live 320px; both ≈ 0.55–0.58).
// The player is NOT resized: the normal ~52px chibi now reads
// correctly next to the furniture, like in the live Agora.
export const PRACTICE_ROOM_SCALE = 0.55;

// The reference illustration's own size, before scaling.
export const PRACTICE_IMAGE_W = 1280;
export const PRACTICE_IMAGE_H = 854;

// Scale one v1 (1:1, image-pixel) measurement into the v1.1
// world. Math.round, so every coordinate is a whole pixel.
const s = (v) => Math.round(v * PRACTICE_ROOM_SCALE);

// The reference illustration itself, as the room's background.
// JPEG (the picture is fully opaque, so no alpha channel is
// needed): 1280x854, copied from `image-c3522aeb.png`, drawn at
// the scaled size below — same picture, same aspect, smaller.
export const PRACTICE_ROOM_IMAGE_KEY = 'agora-practice-room';
// v1.3 (`sq-human-avatar-milo-v1.3`): back to the ORIGINAL image
// with the PAINTED Milo behind the bar. v1.2 used a masked
// version (`agora-practice-room-v12.jpg`, painted Milo painted
// over, code NPC at the bar) — reverted at the user's word: the
// original barista stays, a code sprite there is a cut-out that
// does not sit in the bar environment.
export const PRACTICE_ROOM_IMAGE_PATH = '/assets/sprites/agora-practice-room.jpg';
export const PRACTICE_ROOM_W = s(PRACTICE_IMAGE_W);
export const PRACTICE_ROOM_H = s(PRACTICE_IMAGE_H);

// The PAINTED Milo in the illustration (measured from the
// reference, in image pixels, then scaled by `s()` — see the
// v1 numbers in the comments). She stands behind the bar: head
// top ~y130, face centre ~(620, 185), shoulders x 545..700,
// counter hiding her below ~y330. There is no code Milo sprite
// in this room — this is where she is talked to: click her face
// (CLICK_CENTRE, CLICK_RADIUS) or press E within TALK_RADIUS
// of TALK_POINT (standing at the bar, south of the counter).
// The dialogue panel anchors at PANEL_ANCHOR. Measured v1.3:
// head top ~y130, chin ~y238 (head 108px), face centre
// ~(620, 185), counter top at her x ~y310.
export const PRACTICE_MILO = {
  // Where her face is in the picture (click target).
  // v1: (620, 165), radius 70.
  CLICK_CENTRE: { x: s(620), y: s(165) },
  CLICK_RADIUS: s(70),
  // Where the player stands to talk (in front of the bar).
  // v1: (615, 380), radius 150.
  TALK_POINT: { x: s(615), y: s(380) },
  TALK_RADIUS: s(150),
  ORDER_RADIUS: s(170),
  // Where her dialogue panel anchors (over the bar).
  // v1: (615, 320).
  PANEL_ANCHOR: { x: s(615), y: s(320) },
};

// v1.3 (`sq-human-avatar-milo-v1.3`): NO code Milo NPC in this
// room — the PAINTED Milo is the barista (see PRACTICE_MILO
// above). v1.2's PRACTICE_MILO_NPC + employee zone are gone:
// the code sprite floated in front of the counter instead of
// being part of the bar environment, which is exactly what the
// user called out. Talking to her works through the
// painted-Milo fallback in VillageScene (click her face / press
// E near the bar), as in v1.
export function isPaintedMiloTalkPoint(px, py) {
  return Math.hypot(px - PRACTICE_MILO.TALK_POINT.x, py - PRACTICE_MILO.TALK_POINT.y)
    <= PRACTICE_MILO.TALK_RADIUS;
}

export function isPaintedMiloClick(wx, wy) {
  return Math.hypot(wx - PRACTICE_MILO.CLICK_CENTRE.x, wy - PRACTICE_MILO.CLICK_CENTRE.y)
    <= PRACTICE_MILO.CLICK_RADIUS;
}

export function isPaintedMiloOrderRange(px, py) {
  return Math.hypot(px - PRACTICE_MILO.TALK_POINT.x, py - PRACTICE_MILO.TALK_POINT.y)
    <= PRACTICE_MILO.ORDER_RADIUS;
}
// The west door exit: the painted door on the west wall — the
// door itself is x ~75..200, y ~40..360 on the west wall, wreath
// at ~(110..170, 130..210), all at 1:1. The exit strip is the
// floor in front of it, inside the walkable boundary, clear of
// the teal couch (solid from y445 at 1:1) and the bar counter
// (solid from y360 at 1:1): reachable by walking north up the
// west side at y ~435 at 1:1, or by clicking the painted door
// (tap-to-move clamps to the boundary, y 430 at 1:1, which is
// inside the strip — the escalator check is inclusive on both
// edges). v1 strip: x 60, y 385, w 150, h 45.
export const PRACTICE_WEST_DOOR_EXIT = { x: s(60), y: s(385), w: s(150), h: s(45) };
export const PRACTICE_WEST_DOOR_EXIT_LABEL = { x: s(135), y: s(345) };

// The walkable floor, measured from the illustration at 1:1:
// the open floor starts just south of the bar front (y ~430)
// and runs to the entrance at the bottom (y ~830) — except for
// a notch at the west door (x 40..280, y 385..430): the floor
// in front of the painted door, so the exit strip sits INSIDE
// the boundary and the player can actually stand in it.
// Furniture solids (below) keep the player out of the painted
// couches, tables, tree and jukebox.
export const PRACTICE_BOUNDARY = [
  { x: s(40), y: s(385) }, { x: s(280), y: s(385) }, { x: s(280), y: s(430) },
  { x: s(1240), y: s(430) }, { x: s(1240), y: s(830) }, { x: s(40), y: s(830) },
];

const GROUND_ZONES = [
  // The wall zone carries the world size; its art is the
  // practice image, not a drawn wall (see RoomLayout).
  { type: 'wall', x: 0, y: 0, w: PRACTICE_ROOM_W, h: PRACTICE_ROOM_H, solid: true, color: 0xfcc960 },
  { type: 'wall_polygon', points: PRACTICE_BOUNDARY, solid: false },

  // Entrance (bottom centre) — spawn is just inside it, west of
  // the lower cafe table. v1: x 420, y 800, w 160, h 30.
  { type: 'entry', x: s(420), y: s(800), w: s(160), h: s(30), label: 'Entrance' },

  // Coffee bar: the painted counter's front face (x 280..800,
  // y 360..430 in the picture at 1:1). Invisible and solid —
  // the player stands south of it and presses E; _nearestBar
  // finds it by its 'Bar' label, so coffee still sells (2
  // coins, instant buy — this room is not 'agora-houston', so
  // no decor shop).
  { type: 'counter', x: s(280), y: s(360), w: s(520), h: s(70), label: '☕ Coffee Bar', interact: true, solid: true },

  // The painted Milo is the barista here — no code Milo NPC
  // (v1.3 reverted v1.2's employee zone; see PRACTICE_MILO above).

  // The west door exit to the patio (see PRACTICE_WEST_DOOR_EXIT).
  { type: 'door', x: PRACTICE_WEST_DOOR_EXIT.x, y: PRACTICE_WEST_DOOR_EXIT.y, w: PRACTICE_WEST_DOOR_EXIT.w, h: PRACTICE_WEST_DOOR_EXIT.h, label: '🌿 Outside', toFloor: 1, solid: false, westDoorExit: true },

  // Painted furniture, as invisible solids (measured from the
  // illustration at 1:1, then scaled — no art is drawn for
  // them, the picture IS the art). The rug and the sleeping cat
  // are not solid. v1 rects in the comments.
  // Couch 1 (teal): v1 x 20, y 445, w 320, h 195.
  { type: 'couch', x: s(20), y: s(445), w: s(320), h: s(195), label: 'Couch', solid: true },
  // Couch 2 (mustard): v1 x 20, y 620, w 340, h 210.
  { type: 'couch', x: s(20), y: s(620), w: s(340), h: s(210), label: 'Couch', solid: true },
  // Table 1: v1 x 700, y 540, w 280, h 170.
  { type: 'cafe_table', x: s(700), y: s(540), w: s(280), h: s(170), label: 'Table 1', solid: true },
  // Table 2: v1 x 620, y 680, w 280, h 150.
  { type: 'cafe_table', x: s(620), y: s(680), w: s(280), h: s(150), label: 'Table 2', solid: true },
  // Christmas tree: v1 x 1050, y 430, w 230, h 190. The tree
  // runs to the picture's right edge (x 1280 at 1:1), so its
  // width is the scaled right edge minus its scaled left edge —
  // rounding x and w separately would overshoot the 704px room
  // by 1px (578 + 127 = 705).
  { type: 'plant', x: s(1050), y: s(430), w: s(1050 + 230) - s(1050), h: s(190), label: 'Christmas Tree', solid: true },
  // Jukebox: v1 x 830, y 430, w 170, h 60.
  { type: 'plant', x: s(830), y: s(430), w: s(170), h: s(60), label: 'Jukebox', solid: true },
  // Plant by the bar: v1 x 285, y 400, w 75, h 35.
  { type: 'plant', x: s(285), y: s(400), w: s(75), h: s(35), label: 'Plant', solid: true },
];

// Milo Sit v1.3 (`sq-milo-sit-v1.3`): TABLE FOREGROUND OVERLAYS —
// the fix for "the sitting animation blocks the other table"
// (screenshot `image-c2f201f9.png`). The practice room's whole
// scene is ONE flat background image (drawn at DEPTH.GROUND + 1),
// so nothing in it can ever occlude an avatar: a Milo seated at
// the upper table (seat 374,382, feet at y399) draws ON TOP of
// the lower table's painted top (rect 341..495, 374..457) — her
// shoes land on the lower table's coffee cup, blocking the table
// behind her. In a 3/4 dollhouse view the foreground table
// should be IN FRONT of her legs: anything south of her (larger
// y, closer to the viewer) occludes her.
//
// Milo Sit v1.4 (`sq-milo-sit-v1.4`): v1.3 did NOT fix it live
// (screenshot `image-e2c86982.png` — her shoes still on the lower
// table's coffee cup). ROOT CAUSE, measured from Phaser 4.2.1
// itself: `setCrop` does NOT resize the Game Object — the Crop
// docs say it "does not change its size, dimensions, physics
// body or hit area, it just changes what is shown", and
// `setDisplaySize` sets scale from the FULL frame's realWidth /
// realHeight (1280x854), not from the crop. v1.3 placed the
// overlay at the table rect's centre (418,415) at the table
// rect's display size (154x83), so scale was 154/1280 = 0.120
// x 83/854 = 0.097 — and the cropped region renders at
// crop x scale = 280 x 0.120 = 34px wide, 151 x 0.097 = 15px
// tall, offset from the frame centre, i.e. a ~34x15 sliver at
// (416..449, 440..455), nowhere near her legs (x 351..397,
// y 289..399). The overlay was effectively invisible where it
// mattered — which is exactly what the live screenshot shows.
// The depth was never the problem (lower overlay 457 > her
// feet 399); the overlay's rendered size and position were.
//
// The v1.4 fix: place each overlay at the FULL background
// size and position — centre (352,235), display 704x470, the
// same as the background image — and let `setCrop` do the
// cutting. Then scale is 704/1280 = 0.55 both ways, and the
// cropped region renders at crop x 0.55, exactly on the table
// rect: lower (620,680,280,151) -> (341,374,154,83), upper
// (700,540,280,171) -> (385,297,154,94). Pixel-identical to
// the background, so where no avatar overlaps it the overlay
// is invisible. `practiceOverlayVisibleRect()` below computes
// the rendered rect from Phaser's crop semantics, and the
// tests assert it equals the table rect — v1.3's tests only
// checked the crop/display numbers as written, which is why
// they passed while the game showed nothing.
// The fix is y-sorted foreground copies of the two painted
// tables: each table's own rect, cropped out of the SAME
// illustration texture and drawn again at depth
// ACTOR_MIN + (table bottom y) — the same depth rule avatars
// use (avatar depth = ACTOR_MIN + feet y), so whichever is
// further south draws in front:
//   * Lower table, bottom y457: depth 457 > the upper-table
//     seat's feet y399, so it covers her legs below y374 (her
//     head/torso, y272..374, stay visible above its top edge).
//   * Upper table, bottom y391: depth 391 < the lower-table
//     seat's feet y441, so a Milo seated at the lower table
//     draws OVER the upper table — correct, she is in front
//     of it.
// The overlays are not interactive (no setInteractive), so clicks
// still reach the scene's pointer handler. As a bonus, a
// STANDING player walking behind a foreground table now gets
// the same correct occlusion — previously they drew over it.
// Couches get no overlay (the couch sit works as-is, and a
// seated figure belongs ON the couch, in front of it).
// The LIVE Agora needs no overlay: its tables are code-drawn
// pedestals spaced ~180px apart vertically, and no seated
// figure there overlaps any OTHER table (asserted in
// tests/miloSitTableDepth.test.js) — a seated Milo there sits
// SOUTH of her own table, in front of it, which is already
// correct. Changing the live tables' single-graphics drawing
// to y-sorted pieces would be a much bigger refactor for no
// visible gain, so it is deliberately NOT done here.
export const PRACTICE_TABLE_OVERLAY_MARKER = 'sq-milo-sit-v1.3';
export const PRACTICE_TABLE_OVERLAY_V14_MARKER = 'sq-milo-sit-v1.4';

/** The rect of a table overlay as Phaser actually renders it
 *  (v1.4, `sq-milo-sit-v1.4`). Phaser's `setCrop` does not
 *  resize the Game Object: the visible region is the crop
 *  rect, scaled by display / frame, positioned at the same
 *  offset from the Game Object's centre as the crop is from
 *  the frame's centre. With the overlay placed at the full
 *  background size/position (centre 352,235, display 704x470
 *  on a 1280x854 frame), scale is 0.55 both ways and the
 *  visible rect is simply crop x 0.55 — i.e. the table rect.
 *  Returns { x, y, w, h } in world px. */
export function practiceOverlayVisibleRect(ov) {
  const scaleX = ov.display.w / PRACTICE_IMAGE_W;
  const scaleY = ov.display.h / PRACTICE_IMAGE_H;
  // Top-left of the full frame in world px, then the crop's
  // offset inside it, scaled.
  const frameLeft = ov.centre.x - ov.display.w / 2;
  const frameTop = ov.centre.y - ov.display.h / 2;
  return {
    x: frameLeft + ov.crop.x * scaleX,
    y: frameTop + ov.crop.y * scaleY,
    w: ov.crop.w * scaleX,
    h: ov.crop.h * scaleY,
  };
}

/** Foreground overlays for the practice room's painted tables.
 *  One entry per `cafe_table` zone in GROUND_ZONES: the rect to
 *  crop (source px), where to draw it, and the depth it draws
 *  at (its bottom y — the 3/4 sort key).
 *
 *  PLACEMENT (v1.4): `centre` / `display` are the FULL
 *  background's centre and size (352,235 / 704x470), NOT the
 *  table rect's — see the root-cause note above. Placing the
 *  overlay at the table rect's centre/size (v1.3) rendered a
 *  ~34x15 sliver instead of the table. */
export function practiceTableOverlays() {
  return GROUND_ZONES.filter((z) => z.type === 'cafe_table').map((z) => ({
    label: z.label,
    // Zone rect, world px.
    rect: { x: z.x, y: z.y, w: z.w, h: z.h },
    // Same rect in illustration source px (world / 0.55, ±1px).
    crop: {
      x: Math.round(z.x / PRACTICE_ROOM_SCALE),
      y: Math.round(z.y / PRACTICE_ROOM_SCALE),
      w: Math.round(z.w / PRACTICE_ROOM_SCALE),
      h: Math.round(z.h / PRACTICE_ROOM_SCALE),
    },
    // Drawn at the FULL background size and position (v1.4):
    // centre (352,235), display 704x470 — the crop does the
    // cutting, so the rendered region lands exactly on the
    // table rect. See practiceOverlayVisibleRect().
    centre: { x: PRACTICE_ROOM_W / 2, y: PRACTICE_ROOM_H / 2 },
    display: { w: PRACTICE_ROOM_W, h: PRACTICE_ROOM_H },
    // Depth sort key: the table's bottom edge, world px.
    depthY: z.y + z.h,
  }));
}

export const agoraPractice = {
  id: PRACTICE_ROOM_ID,
  name: PRACTICE_ROOM_NAME,
  // Marker string kept on the live object (not just in a
  // comment) so it survives minification into the built bundle.
  marker: PRACTICE_ROOM_MARKER,
  // v1 spawn: (500, 800) at 1:1.
  spawnF1: { x: s(500), y: s(800) },
  floors: [
    {
      id: 'ground',
      name: 'Ground Floor',
      width: PRACTICE_ROOM_W,
      height: PRACTICE_ROOM_H,
      carpet: 0xc98f4e,
      wallColor: 0xfcc960,
      zones: GROUND_ZONES,
    },
    {
      // The patio is the live Agora's patio, reused verbatim
      // (same tables, string lights, plants, and the return
      // door to floor 0) — the practice room's outside is the
      // Agora's outside, so there is only one patio to keep.
      id: 'patio',
      name: 'Patio',
      width: 1600,
      height: 900,
      carpet: agora.floors[2].carpet,
      wallColor: agora.floors[2].wallColor,
      outdoor: true,
      spawn: agora.floors[2].spawn,
      zones: agora.floors[2].zones,
    },
  ],
};
