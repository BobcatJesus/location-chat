// agoraPractice.js — the Agora PRACTICE room (`sq-practice-room-v1`).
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
// HOW IT WORKS — the whole reference image IS the room:
// * The world is exactly the illustration's size, 1280x854, so
//   game coordinates ARE image pixels, 1:1, nothing warped.
// * RoomLayout draws the illustration itself
//   (`public/assets/sprites/agora-practice-room.jpg`, a JPEG of
//   the reference) as the full-scene background on the ground
//   floor — floor, north and west walls, bar, couches, tables,
//   rug, tree, cat, jukebox, door and window, posters and signs,
//   all painted exactly as in the picture.
// * Nothing code-drawn doubles it: in the practice room
//   RoomLayout draws NO zone art at all (see _draw's practice
//   branch) — zones exist only as invisible solids and
//   interact/escalator registrations, measured from the
//   illustration itself (see the grid-measured rects below).
// * Milo is the PAINTED Milo in the illustration — no code Milo
//   sprite is spawned (the sprite is 41px wide; the painted
//   Milo is ~155px wide, so a live sprite would double her, or
//   read as a small doll in front of her). Talking to her works
//   through PRACTICE_MILO below: VillageScene's painted-Milo
//   fallback (click her face / press E near the bar) opens her
//   normal dialogue panel with the same drinks, 2 coins each.
//   The cat is the PAINTED sleeping cat (bottom right) — no live
//   cat spawns here (CafeCat is gated to 'agora-houston').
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

export const PRACTICE_ROOM_MARKER = 'sq-practice-room-v1';
export const PRACTICE_ROOM_ID = 'agora-practice';
export const PRACTICE_ROOM_NAME = 'Agora Practice';

// The reference illustration itself, as the room's background.
// JPEG (the picture is fully opaque, so no alpha channel is
// needed): 1280x854, copied from `image-c3522aeb.png`.
export const PRACTICE_ROOM_IMAGE_KEY = 'agora-practice-room';
export const PRACTICE_ROOM_IMAGE_PATH = '/assets/sprites/agora-practice-room.jpg';
export const PRACTICE_ROOM_W = 1280;
export const PRACTICE_ROOM_H = 854;

// The PAINTED Milo in the illustration (measured from the
// reference, in image pixels = game coords). She stands behind
// the bar: head top ~y115, face centre ~(620, 165), shoulders
// x 545..700, counter hiding her below ~y330. There is no code
// Milo sprite in this room — this is where she is talked to:
// click her face (CLICK_CENTRE, 60px radius) or press E within
// TALK_RADIUS of TALK_POINT (standing at the bar, south of the
// counter). The dialogue panel anchors at PANEL_ANCHOR.
export const PRACTICE_MILO = {
  // Where her face is in the picture (click target).
  CLICK_CENTRE: { x: 620, y: 165 },
  CLICK_RADIUS: 70,
  // Where the player stands to talk (in front of the bar).
  TALK_POINT: { x: 615, y: 380 },
  TALK_RADIUS: 150,
  ORDER_RADIUS: 170,
  // Where her dialogue panel anchors (over the bar).
  PANEL_ANCHOR: { x: 615, y: 320 },
};

// Pure helpers for the painted-Milo interaction (no Phaser, so
// they are unit-testable — VillageScene calls these).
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
// itself is x ~75..200, y ~40..360 on the west wall, wreath at
// ~(110..170, 130..210). The exit strip is the floor in front
// of it, inside the walkable boundary, clear of the teal couch
// (solid from y445) and the bar counter (solid from y360):
// reachable by walking north up the west side at y ~435, or by
// clicking the painted door (tap-to-move clamps to the
// boundary, y 430, which is inside the strip — the escalator
// check is inclusive on both edges).
export const PRACTICE_WEST_DOOR_EXIT = { x: 60, y: 385, w: 150, h: 45 };
export const PRACTICE_WEST_DOOR_EXIT_LABEL = { x: 135, y: 345 };

// The walkable floor, measured from the illustration: the open
// floor starts just south of the bar front (y ~430) and runs to
// the entrance at the bottom (y ~830) — except for a notch at
// the west door (x 40..280, y 385..430): the floor in front of
// the painted door, so the exit strip sits INSIDE the boundary
// and the player can actually stand in it. Furniture solids
// (below) keep the player out of the painted couches, tables,
// tree and jukebox.
export const PRACTICE_BOUNDARY = [
  { x: 40, y: 385 }, { x: 280, y: 385 }, { x: 280, y: 430 },
  { x: 1240, y: 430 }, { x: 1240, y: 830 }, { x: 40, y: 830 },
];

const GROUND_ZONES = [
  // The wall zone carries the world size; its art is the
  // practice image, not a drawn wall (see RoomLayout).
  { type: 'wall', x: 0, y: 0, w: PRACTICE_ROOM_W, h: PRACTICE_ROOM_H, solid: true, color: 0xfcc960 },
  { type: 'wall_polygon', points: PRACTICE_BOUNDARY, solid: false },

  // Entrance (bottom centre) — spawn is just inside it, west of
  // the lower cafe table.
  { type: 'entry', x: 420, y: 800, w: 160, h: 30, label: 'Entrance' },

  // Coffee bar: the painted counter's front face (x 280..800,
  // y 360..430 in the picture). Invisible and solid — the player
  // stands south of it and presses E; _nearestBar finds it by
  // its 'Bar' label, so coffee still sells (2 coins, instant
  // buy — this room is not 'agora-houston', so no decor shop).
  { type: 'counter', x: 280, y: 360, w: 520, h: 70, label: '☕ Coffee Bar', interact: true, solid: true },

  // The west door exit to the patio (see PRACTICE_WEST_DOOR_EXIT).
  { type: 'door', x: PRACTICE_WEST_DOOR_EXIT.x, y: PRACTICE_WEST_DOOR_EXIT.y, w: PRACTICE_WEST_DOOR_EXIT.w, h: PRACTICE_WEST_DOOR_EXIT.h, label: '🌿 Outside', toFloor: 1, solid: false, westDoorExit: true },

  // Painted furniture, as invisible solids (measured from the
  // illustration — no art is drawn for them, the picture IS the
  // art). The rug and the sleeping cat are not solid.
  { type: 'couch', x: 20, y: 445, w: 320, h: 195, label: 'Couch', solid: true },
  { type: 'couch', x: 20, y: 620, w: 340, h: 210, label: 'Couch', solid: true },
  { type: 'cafe_table', x: 700, y: 540, w: 280, h: 170, label: 'Table 1', solid: true },
  { type: 'cafe_table', x: 620, y: 680, w: 280, h: 150, label: 'Table 2', solid: true },
  { type: 'plant', x: 1050, y: 430, w: 230, h: 190, label: 'Christmas Tree', solid: true },
  { type: 'plant', x: 830, y: 430, w: 170, h: 60, label: 'Jukebox', solid: true },
  { type: 'plant', x: 285, y: 400, w: 75, h: 35, label: 'Plant', solid: true },
];

export const agoraPractice = {
  id: PRACTICE_ROOM_ID,
  name: PRACTICE_ROOM_NAME,
  // Marker string kept on the live object (not just in a
  // comment) so it survives minification into the built bundle.
  marker: PRACTICE_ROOM_MARKER,
  spawnF1: { x: 500, y: 800 },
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
