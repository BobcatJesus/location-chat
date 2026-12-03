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
//   The rug is ~303px wide (vs live 320px). The room was
//   704x470 (v1.1-v2); Practice Room Bigger v1
//   (`sq-practice-room-bigger-v1`) makes the world 704x700
//   with the picture still 704x470 on top — see
//   PRACTICE_ROOM_BIGGER_MARKER below.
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
// Practice Furniture Revert v1 (`sq-practice-furniture-revert-v1`):
// the human-scale code couches are GONE — Practice Furniture
// Human Scale v1 drew bigger flat code rectangles over the
// painted couches (teal 212x162, mustard 212x176) and the user
// tested them live and called them horrible: giant flat blocks
// with no shading, halftone or detail, eating half the room
// (screenshot `image-9ee198e1.png`). Reverted to the clean
// painted state: the reference image IS the furniture again,
// seats and sit size back to the v1.5 values below. The resize
// is tried again AFTER this revert, a different way (image
// crops of the painted couches, not code rectangles).
export const PRACTICE_FURNITURE_REVERT_MARKER = 'sq-practice-furniture-revert-v1';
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
// Practice Room Bigger v1 (`sq-practice-room-bigger-v1`): the
// WORLD is 704x700 but the PICTURE is still 704x470 — the image
// is anchored at the top (0,0) and the y470-700 strip is
// code-drawn wood floor (see RoomLayout's practice branch).
// PRACTICE_ROOM_W/H are the world size (what the floor, the
// boundary and the camera use); PRACTICE_ROOM_IMAGE_W/H are
// the picture's size (what RoomLayout draws the image at).
// Do not confuse them: the old code used one size for both,
// which was only true while the room WAS the picture.
export const PRACTICE_ROOM_IMAGE_W = s(PRACTICE_IMAGE_W);
export const PRACTICE_ROOM_IMAGE_H = s(PRACTICE_IMAGE_H);
export const PRACTICE_ROOM_W = PRACTICE_ROOM_IMAGE_W;
export const PRACTICE_ROOM_H = 700;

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
// Practice Furniture Resize v2 (`sq-practice-furniture-resize-v2`):
// the couches grow again — but NOT as flat code rectangles
// (v1, reverted: the user called them horrible live). This
// time the furniture IS the painted furniture: the teal couch
// and the mustard chair are CROPPED OUT of the reference
// illustration itself (`image-c3522aeb.png`, 1280x854) —
// halftone, shading, star pillow and plaid blanket intact —
// scaled up uniformly by PRACTICE_COUCH_SCALE (1.13x, measured
// off the image, see below) and placed as image sprites over
// the painted couches (RoomLayout's practice branch, depth
// GROUND + 2, above the picture, below the actors). Same art,
// just bigger, so the edges blend instead of reading as flat
// blocks. Verified by compositing the crops onto the room
// image before shipping (see the v2 test file).
//
// HOW THE CROPS WERE CUT (image px, 1280x854 source):
// * Teal: (40,355,395,605) — 355x250, blanket top to front
//   bottom, west arm to east arm (the plaid pillow's east
//   sliver, x 395..430, is cut — the feather fades it into
//   the original pillow underneath). The monstera pot + leaf
//   tips hanging over its top-east corner are ERASED to
//   transparent in the crop (crop-relative rect
//   (230,0,340,40)), so the PAINTED pot shows through in
//   front of the couch, exactly as in the original — the pot
//   occludes the couch, the crop does not occlude the pot.
// * Mustard: TWO pieces, so the painted cactus stays in
//   front: main body (15,600,330,830) and east arm top
//   (330,600,435,685). The cactus (x 330..400, y 690..830)
//   is NOT in either crop — the chair's east arm below y685
//   simply ends behind the plant, as it does in the original.
//   The shared cut (x 330) is hard above the cactus and
//   feathered below it, so no seam shows on the chair back.
// * All outer crop edges are feathered ~7px, so each scaled
//   crop fades into the identical art underneath instead of
//   ending in a hard rectangle.
// * Uniform scale only (1.13x): teal 355x250 -> 221x155
//   world, mustard 420x230 -> 261x143 world. The v1 code art
//   (212x162 / 212x176) stretched the couches non-uniformly;
//   these keep the painted proportions. The mustard chair is
//   wider and lower than v1's code chair (261x143 vs 212x176)
//   — its back top is lower (y314), so a head-matched sitter
//   shows more torso above the back, like sitting in a
//   low-backed chair. That is the painted chair, just bigger.
export const PRACTICE_COUCH_RESIZE_V2_MARKER = 'sq-practice-furniture-resize-v2';
// Practice Room Bigger v1 (`sq-practice-room-bigger-v1`): the room
// ITSELF grows, because the user diagnosed the real problem:
// "there just isn't room" — the 704x470 room only has y198-457
// of west wall for both couches, so the v2 1.13x grow was the most
// that fit without overlapping the door / each other / the floor,
// which is why it looked like no difference. Scaling the whole
// image up cannot fix that: it preserves every ratio, so the
// couches stay the same size RELATIVE to Milo. Instead the
// world grows SOUTH: the room is now 704x700, the picture stays
// 704x470 anchored at the top (PRACTICE_ROOM_IMAGE_W/H below),
// and the new y470-700 strip is code-drawn wood floor in the
// picture's own honey tones (RoomLayout's practice branch —
// diagonal planks, like the painted floor; the first attempt
// drew horizontal bands with vertical seams and read as a
// brick wall). The couches are the same painted crops, now
// scaled 1.45x (PRACTICE_COUCH_SCALE below), and the mustard
// crop shifts south into the new space: teal (8,198,283,199),
// mustard (8,365,335,183). The player (Milo 244px standing,
// head 58.1px) and the painted Milo behind the bar are
// untouched — only the world got bigger, so the furniture
// finally has room to BE bigger relative to her.
export const PRACTICE_ROOM_BIGGER_MARKER = 'sq-practice-room-bigger-v1';
// Practice Sit Trigger v1 (`sq-practice-sit-trigger-v1`):
// the couch solids below are back strips only — see the
// comment on the couch zones. The art footprints above are
// unchanged; only the blocking shrank, so the player can
// walk right up to the seat and the "Sit [E]" prompt fires.
export const PRACTICE_SIT_TRIGGER_MARKER = 'sq-practice-sit-trigger-v1';
// Practice Room Bigger v1 (`sq-practice-room-bigger-v1`): the
// couches grow again, to 1.45x — now that the room itself is
// 704x700 there is finally room for them. Same painted crops,
// same method (see the v2 comment above): resampling the v2
// PNGs preserves the feather + the monstera erase. The mustard
// crop moves south (y314 -> y365) into the new floor space, so
// the two couches no longer squeeze each other: teal
// y198-397, mustard y365-548, overlapping 32px exactly like
// the original painting (teal bottom 353, mustard top 314 —
// 39px there). The mustard footprint's east edge (x343) meets
// the lower table's west edge (x341) by 2px — the chair's east
// arm touching the table, natural, not an overlap of the art.
// CACTUS WINDOW: the painted cactus (green body + blue pot,
// image x300-365, y714-832 -> world x165-201, y393-458, in
// front of the mustard chair's east arm — measured off the
// reference; the v2 test's CACTUS rect had the right x but the
// wrong y) would vanish under the bigger mustard crop, whose
// east edge even contains a magnified sliver of the cactus's
// black outline. So the main crop has a feathered window cut
// in it (PRACTICE_CACTUS_WINDOW below, world rect) and the
// painted cactus shows through it at its original size, in
// front of the chair — exactly as in the original painting.
// No window in the teal crop: it only touches the cactus's
// top 4px (y393-397), invisible.
export const PRACTICE_COUCH_SCALE = 1.45;
// The painted cactus, in world px — what the crop window
// must reveal (see above). The window is (160,390,45,70):
// it contains this rect with room to spare.
export const PRACTICE_CACTUS_RECT = { x: 165, y: 393, w: 36, h: 65 };
export const PRACTICE_CACTUS_WINDOW = { x: 160, y: 390, w: 45, h: 70 };
export const PRACTICE_COUCH_TEAL_CROP = {
  key: 'agora-practice-couch-teal',
  path: '/assets/sprites/agora-practice-couch-teal.png',
  // Crop rect in the 1280x854 source, and where the scaled
  // crop sits in the 704x700 practice world.
  crop: { x: 40, y: 355, w: 355, h: 250 },
  x: 8, y: 198, w: 283, h: 199,
};
export const PRACTICE_COUCH_MUSTARD_MAIN_CROP = {
  key: 'agora-practice-chair-mustard',
  path: '/assets/sprites/agora-practice-chair-mustard.png',
  crop: { x: 15, y: 600, w: 315, h: 230 },
  x: 8, y: 365, w: 251, h: 183,
};
export const PRACTICE_COUCH_MUSTARD_TOP_CROP = {
  key: 'agora-practice-chair-mustard-top',
  path: '/assets/sprites/agora-practice-chair-mustard-top.png',
  crop: { x: 330, y: 600, w: 105, h: 85 },
  x: 259, y: 365, w: 84, h: 68,
};
// Footprints the sit-fit tests measure against (the teal
// footprint is one rect; the mustard footprint is the union
// of its two crop pieces).
export const PRACTICE_COUCH_TEAL = { x: 8, y: 198, w: 283, h: 199 };
export const PRACTICE_COUCH_MUSTARD = { x: 8, y: 365, w: 335, h: 183 };

export const PRACTICE_WEST_DOOR_EXIT = { x: s(60), y: s(385), w: s(150), h: s(45) };
export const PRACTICE_WEST_DOOR_EXIT_LABEL = { x: s(135), y: s(345) };

// The walkable floor, measured from the illustration at 1:1:
// the open floor starts just south of the bar front (y ~430)
// and runs to the entrance at the bottom — except for a notch
// at the west door (x 40..280, y 385..430): the floor in front
// of the painted door, so the exit strip sits INSIDE the
// boundary and the player can actually stand in it.
// Practice Room Bigger v1 (`sq-practice-room-bigger-v1`): the
// south edge is the new room height (700), not the picture's
// bottom (457) — the walkable floor now runs down the
// code-drawn wood floor to the entrance at the south edge.
// Furniture solids (below) keep the player out of the painted
// couches, tables, tree and jukebox.
export const PRACTICE_BOUNDARY = [
  { x: s(40), y: s(385) }, { x: s(280), y: s(385) }, { x: s(280), y: s(430) },
  { x: s(1240), y: s(430) }, { x: s(1240), y: 700 }, { x: s(40), y: 700 },
];

const GROUND_ZONES = [
  // The wall zone carries the world size; its art is the
  // practice image, not a drawn wall (see RoomLayout).
  { type: 'wall', x: 0, y: 0, w: PRACTICE_ROOM_W, h: PRACTICE_ROOM_H, solid: true, color: 0xfcc960 },
  { type: 'wall_polygon', points: PRACTICE_BOUNDARY, solid: false },

  // Entrance (bottom centre) — Practice Room Bigger v1
  // (`sq-practice-room-bigger-v1`): the entrance is at the new
  // south edge (y 683, room 700), on the code-drawn wood floor,
  // not the picture's bottom edge (y 440) — the picture's
  // bottom is floor now, mid-room. v1: x 420, y 800, w 160, h 30.
  { type: 'entry', x: s(420), y: 683, w: s(160), h: s(30), label: 'Entrance' },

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
  //
  // Practice Sit Trigger v1 (`sq-practice-sit-trigger-v1`):
  // the couch SOLIDS are back strips only now, not the full
  // footprints. WHY: the v2 solids were the whole painted
  // couches, and the two couches stack — the mustard chair
  // sits directly in front of the teal couch, its solid
  // covering the teal couch's whole front, and its own front
  // IS the room's bottom edge. Measured with the real
  // collision rule (16px circle around the player's feet):
  // the nearest open floor to the teal seat (118,301) was
  // 127px away (east side, x245) and to the mustard seat
  // (138,421) 147px away (east side, x285) — both outside
  // the 120px sit radius, so the user walked right up to
  // the couches and no "Sit [E]" prompt ever appeared
  // ("can't get close enough to trigger it"). The solids
  // were the visible footprints already, so shrinking the
  // ART was never the answer — the answer is to let the
  // player walk right up to the SEAT. A couch's backrest is
  // what actually blocks walking; the seat cushion is where
  // a person steps up to sit. So each solid is now only
  // the back portion: the player can walk up to the seat
  // point itself (teal: 3px away, mustard: 0px — see
  // tests/practiceSitTrigger.test.js, which grid-searches
  // the real layout), and still cannot walk THROUGH the
  // backrest, the bar, or the room edge. The art footprints
  // (PRACTICE_COUCH_TEAL / MUSTARD above) are UNCHANGED —
  // the couches look exactly the same size; only the
  // blocking shrank. The teal back strip keeps the notch
  // around the west-door exit strip (x 33..116, y 212..237),
  // exactly like the v2 solid did: the main block below
  // the strip plus a flank on each side of it, touching
  // the strip's edges but never overlapping it.
  //
  // Couch 1 (teal): back strip y198..258 — the painted
  // footprint is now (8,198,283,199) (Bigger v1, 1.45x), so the
  // notch pieces widen with it: the right flank runs to the
  // footprint's east edge (x291), the bottom rect spans the
  // full width (283).
  { type: 'couch', x: 8, y: 198, w: 25, h: 60, label: 'Couch', solid: true },
  { type: 'couch', x: 116, y: 198, w: 175, h: 60, label: 'Couch', solid: true },
  { type: 'couch', x: 8, y: 237, w: 283, h: 21, label: 'Couch', solid: true },
  // Couch 2 (mustard): back strip y365..431 — the footprint is
  // now (8,365,335,183) (Bigger v1, 1.45x, moved south into
  // the new floor space), so the strip is 335 wide, not 261.
  { type: 'couch', x: 8, y: 365, w: 335, h: 66, label: 'Couch', solid: true },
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

// Milo Sit v1.5 (`sq-milo-sit-v1.5`): THE TABLE OVERLAYS ARE GONE —
// v1.3/v1.4's foreground copies of the painted tables are deleted
// here, in RoomLayout (creation + destroy), and in the tests.
// WHY: the overlays were RECTANGLES (the tables' zone rects), and
// a rectangle cannot occlude a seated figure naturally. The
// upper-table seat put her feet inside the lower table's rect,
// so the lower overlay cut her at its top edge (y374) — across
// her SHINS, feet gone, legs ending in a flat horizontal line
// (screenshot `image-2e9baae9.png`, user: "the legs are cut off
// weirdly as an attempt to hide them behind the table").
// The cut is wrong because the table is a PEDESTAL table, open
// underneath: her shins are only ~44px long (knees ~y355 to feet
// ~y399 at the 110px sit height) while the table rect is 83px
// tall, so her feet can never reappear below the table's south
// edge — any foreground rect amputates her. A diamond-shaped
// tabletop overlay would cut her at a sloping edge instead, but
// it still hides feet that sit under the tabletop.
// The fix is to move the seats, not to hide the legs: the
// practice table seats now sit in REAL painted chairs (seats.js)
// where the seated figure's feet are on OPEN FLOOR, fully
// visible — upper table's west chair (407,347), feet y364,
// clear of the lower table's top (374); lower table's east
// seat (470,424), feet y441 on the floor east of the table.
// No seated figure overlaps any OTHER table, so no occlusion
// is needed at all, and nothing gets cut. A standing player
// walking behind a painted table draws over it — the same as
// the rest of this flat picture room (players draw over the
// couches, the bar front, everything); the overlay hack fixed
// one seated case by breaking the figure, so it goes.
// The LIVE Agora needs no overlay either (its tables are
// pedestals spaced ~180px apart, no seated figure overlaps
// any OTHER table — asserted in tests/miloSitTableDepth.test.js).
export const PRACTICE_MILO_SIT_V15_MARKER = 'sq-milo-sit-v1.5';

export const agoraPractice = {
  id: PRACTICE_ROOM_ID,
  name: PRACTICE_ROOM_NAME,
  // Marker string kept on the live object (not just in a
  // comment) so it survives minification into the built bundle.
  marker: PRACTICE_ROOM_MARKER,
  // v1 spawn: (500, 800) at 1:1. Practice Room Bigger v1
  // (`sq-practice-room-bigger-v1`): the spawn moves to the new
  // south floor, just north of the entrance at the room's south
  // edge — (275, 650), on open code-drawn wood floor, west of
  // the lower cafe table's southward line.
  spawnF1: { x: s(500), y: 650 },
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
