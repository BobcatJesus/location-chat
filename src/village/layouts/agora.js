// Agora — the cafe room for room "agora-houston".
//
// Base: the very large empty-space template (layouts/default.js) — a
// full 1600x900 room, spawn by the entrance — furnished for the first
// time in the Agora furniture pass (`agora-furniture-v1`):
//   - a notice board on the south wall, just west of the entrance
//     (Notice Board v1, `sq-notice-board-v1`): walk up and press E,
//     or click it, to read the flyers pinned here. Everyone in the
//     room sees the same board (server state); pinning happens from
//     the inventory, on a flyer in your pocket.
//   - a coffee bar along the north wall, with the Barista NPC behind it
//     (buy a coffee there: -2 coins, reusing the existing drink system)
//   - a clear entrance at the bottom centre, spawn just inside it
//   - plants in the corners, a trash can by the bar (it hides puzzle
//     piece 5 — see PuzzleQuest.js), a rug with two couches facing each
//     other, a framed portrait on the north wall, and four cafe tables
//     (the puzzle pieces hide under three of them)
//
// Walkways are kept clear: the centre aisle from the entrance to the
// puzzle table is open, and nothing solid blocks the bar, the table,
// the couches, or the cat's sunbeam (south-east, ~1117,583).
//
// Wiring: layoutPicker.js returns this layout for agora-houston, and
// VillageCanvas.jsx forces it (forceAgoraLayout) so the auto-generated
// two-level scaffold for Agora's building:levels=2 never replaces it.
// An approved user layout from the server still wins over this file
// (explicitLayout), as with every other room.

export const FLOOR_W = 1600;
export const FLOOR_H = 900;

// agora-furniture-v1 — marker for the furniture-pass landing check.
export const AGORA_FURNITURE_MARKER = 'agora-furniture-v1';

const AGORA_BOUNDARY = [
  { x: 80, y: 80 }, { x: 1520, y: 80 }, { x: 1520, y: 820 }, { x: 80, y: 820 },
];

const F1_ZONES = [
  // Big empty room shell (the default template's footprint).
  // Agora Graphic-Novel v1 (`sq-agora-graphic-novel-v1`): the wall
  // is the reference image's warm golden yellow (#fcc960), sampled
  // from the image — the old charcoal is gone.
  { type: 'wall', x: 0, y: 0, w: FLOOR_W, h: FLOOR_H, solid: true, color: 0xfcc960 },
  { type: 'wall_polygon', points: AGORA_BOUNDARY, solid: false },

  // Entrance (bottom centre) — spawn is just inside it.
  { type: 'entry', x: 700, y: 780, w: 200, h: 40, label: 'Entrance' },

  // Notice board (Notice Board v1, `sq-notice-board-v1`) — on the
  // south wall, just west of the entrance, so everyone walks past it
  // coming in. Not solid (it hangs on the wall, like the portrait);
  // interact:true so E opens it. The north wall was considered
  // first, but it is full: bar counter, AGORA sign, portrait.
  { type: 'notice_board', x: 480, y: 745, w: 180, h: 60, label: 'Notice Board', interact: true, solid: false },

  // Coffee bar along the north wall. Type 'counter' + a label with
  // "Bar" in it is what the existing drink system looks for
  // (VillageScene._nearestBar / _tryBuyDrink): walk up, press E,
  // -2 coins, instant buy — there is no "Bartender" NPC here, the
  // Barista serves coffee, so no beer drink card ever appears.
  { type: 'counter', x: 420, y: 110, w: 760, h: 64, label: '☕ Coffee Bar', interact: true, solid: true },
  { type: 'sign', x: 560, y: 186, w: 480, h: 20, label: '☕ AGORA COFFEE BAR' },

  // The Barista, patrolling in front of the counter. She is the NPC
  // the puzzle's "ask the barista" piece comes from (any nearby NPC
  // works for that — see VillageScene sendChatMessage).
  { type: 'employee', x: 800, y: 212, w: 40, h: 56, label: 'Barista', patrol: [[560, 212], [800, 212], [1040, 212]] },

  // Framed portrait on the north wall, east end.
  { type: 'portrait', x: 1300, y: 92, w: 110, h: 64, label: 'Portrait', solid: false },

  // Trash can by the bar — puzzle piece 5 hides in it (PuzzleQuest.js
  // resolves it from this zone; it replaces the old bookshelf spot).
  { type: 'trash_can', x: 1230, y: 120, w: 36, h: 36, label: 'Trash Can', interact: true, solid: true },

  // Plants in the corners / along the edges — small solid footprints,
  // never in a walkway.
  { type: 'plant', x: 130, y: 180, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 130, y: 690, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 1470, y: 260, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 1470, y: 690, w: 48, h: 48, label: 'Plant', solid: true },

  // Central seating: rug with two couches facing each other across it
  // (west of the centre aisle, so the puzzle table keeps room centre).
  { type: 'rug', x: 480, y: 430, w: 320, h: 160, label: 'Rug', solid: false },
  { type: 'couch', x: 540, y: 360, w: 200, h: 60, label: 'Couch', solid: true },
  { type: 'couch', x: 540, y: 600, w: 200, h: 60, label: 'Couch', solid: true },

  // Cafe tables — the same 60px circles every other Agora table uses.
  // Pieces 0-2 of the group puzzle hide under Tables 1-3.
  { type: 'cafe_table', x: 300, y: 280, label: 'Table 1', interact: true },
  { type: 'cafe_table', x: 1180, y: 300, label: 'Table 2', interact: true },
  { type: 'cafe_table', x: 1260, y: 640, label: 'Table 3', interact: true },
  { type: 'cafe_table', x: 300, y: 640, label: 'Table 4', interact: true },

  // Agora & Lola's new areas v1 (`sq-agora-lola-areas-v1`): the
  // transitions out of the ground floor. Both are walk-through
  // zones with a toFloor (the bookstore escalator pattern — the
  // scene's escalator check switches floors when the player steps
  // on one, with a 1500ms cooldown so there is no bounce-back).
  // Stairs up, west wall, clear of Table 1 (x>=270), the west
  // plants (y 180-228 / 690-738) and the rug (x>=480).
  { type: 'stairs', x: 130, y: 300, w: 100, h: 200, label: '▲ Upstairs', toFloor: 1, solid: false },
  // Patio door, south wall east of the entrance, clear of Table 3
  // (y 610-670) and the notice board (x<=660). The patio floor
  // carries the return door at the same spot.
  { type: 'door', x: 1050, y: 770, w: 100, h: 50, label: '🌿 Patio', toFloor: 2, solid: false },

  // Agora Graphic-Novel v1 (`sq-agora-graphic-novel-v1`): the wall
  // signs and posters from the user's reference image, as 'poster'
  // decor zones (wooden boards, drawn by RoomLayout). Decor only —
  // solid: false, never an interact zone, so they block nothing and
  // hide nothing. Placed on the walls, clear of every solid and
  // every interact zone: the AGORA sign hangs on the north wall
  // above the coffee bar (the old small '☕ AGORA' sign is gone —
  // this replaces it); the live-music poster hangs on the west wall
  // between the north plant and the stairs, clear of Table 1; the
  // open sign hangs on the east wall below the portrait and above
  // the east plant; the gingerbread-latte special hangs on the south
  // wall west of the notice board, clear of the west plant and
  // Table 4. Wording is exact from the image.
  { type: 'poster', x: 600, y: 82, w: 400, h: 26, label: 'AGORA', size: 'large', solid: false },
  { type: 'poster', x: 90, y: 232, w: 170, h: 44, label: 'LIVE MUSIC FRIDAY — 6PM!', solid: false },
  { type: 'poster', x: 1330, y: 175, w: 170, h: 30, label: 'OPEN 8AM–8PM', solid: false },
  { type: 'poster', x: 150, y: 750, w: 300, h: 44, label: "TODAY'S SPECIAL: GINGERBREAD LATTE!", solid: false },
];

const UPSTAIRS_BOUNDARY = [
  { x: 80, y: 80 }, { x: 1520, y: 80 }, { x: 1520, y: 820 }, { x: 80, y: 820 },
];

// Upstairs (floor 1): a quieter second floor — a reading nook
// along the north wall plus more seating. Nothing here is a quest
// spot: the ground-floor systems (puzzle, tree, lights, hat,
// present, key) are gated to floor 0 (see areaFloors.js), so none
// of them leak up here. The shelves are decor only (interact:
// false): the shelf panel's header is hardcoded to the library,
// so opening it in the Agora would be wrong.
const F2_ZONES = [
  { type: 'wall', x: 0, y: 0, w: FLOOR_W, h: FLOOR_H, solid: true, color: 0x2b2b33 },
  { type: 'wall_polygon', points: UPSTAIRS_BOUNDARY, solid: false },

  // Stairs back down, same spot as the ground-floor stairs up.
  { type: 'stairs', x: 130, y: 300, w: 100, h: 200, label: '▼ Down', toFloor: 0, solid: false },

  // Reading nook: four decor shelves along the north wall.
  { type: 'book_shelf', x: 500, y: 110, w: 55, h: 180, label: 'Fiction', solid: true, interact: false },
  { type: 'book_shelf', x: 580, y: 110, w: 55, h: 180, label: 'Fiction', solid: true, interact: false },
  { type: 'book_shelf', x: 700, y: 110, w: 55, h: 180, label: 'Poetry', solid: true, interact: false },
  { type: 'book_shelf', x: 780, y: 110, w: 55, h: 180, label: 'Poetry', solid: true, interact: false },
  { type: 'sign', x: 1000, y: 110, w: 240, h: 22, label: '📚 Reading Nook' },

  // More seating, east side: rug with two couches facing each other.
  { type: 'rug', x: 900, y: 430, w: 320, h: 160, label: 'Rug', solid: false },
  { type: 'couch', x: 960, y: 360, w: 200, h: 60, label: 'Couch', solid: true },
  { type: 'couch', x: 960, y: 600, w: 200, h: 60, label: 'Couch', solid: true },

  // Two more cafe tables, west side.
  { type: 'cafe_table', x: 300, y: 300, label: 'Table 1', interact: true },
  { type: 'cafe_table', x: 300, y: 600, label: 'Table 2', interact: true },

  // Plants in the corners.
  { type: 'plant', x: 130, y: 180, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 1470, y: 180, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 130, y: 690, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 1470, y: 690, w: 48, h: 48, label: 'Plant', solid: true },
];

const PATIO_BOUNDARY = [
  { x: 80, y: 80 }, { x: 1520, y: 80 }, { x: 1520, y: 820 }, { x: 80, y: 820 },
];

// Patio (floor 2): the outdoor patio, `outdoor: true` so the
// snowfall gate treats it as outside (snowfall.js). Grass carpet
// (the park interior green) so it reads as outside, not as
// another carpeted room. Five outdoor tables, string lights along
// the north edge, plants and a flowerbed. The cat wanders out
// here — CafeCat respawns inside the current floor's bounds on
// every floor switch, so she is on the patio when you are.
const F3_ZONES = [
  { type: 'wall', x: 0, y: 0, w: FLOOR_W, h: FLOOR_H, solid: true, color: 0x2b2b33 },
  { type: 'wall_polygon', points: PATIO_BOUNDARY, solid: false },

  // Door back inside, same spot as the ground-floor patio door.
  { type: 'door', x: 1050, y: 770, w: 100, h: 50, label: '🚪 Inside', toFloor: 0, solid: false },

  // Outdoor tables.
  { type: 'cafe_table', x: 300, y: 300, label: 'Patio Table 1', interact: true },
  { type: 'cafe_table', x: 700, y: 280, label: 'Patio Table 2', interact: true },
  { type: 'cafe_table', x: 1100, y: 300, label: 'Patio Table 3', interact: true },
  { type: 'cafe_table', x: 450, y: 600, label: 'Patio Table 4', interact: true },
  { type: 'cafe_table', x: 950, y: 620, label: 'Patio Table 5', interact: true },

  // String lights along the north edge.
  { type: 'sign', x: 350, y: 130, w: 300, h: 24, label: '✨ String Lights ✨' },
  { type: 'sign', x: 950, y: 130, w: 300, h: 24, label: '✨ String Lights ✨' },

  // Plants in the corners, two big bushes mid-room, a flowerbed.
  { type: 'plant', x: 130, y: 180, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 1470, y: 180, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 130, y: 690, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 1470, y: 690, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 200, y: 450, w: 80, h: 80, label: 'Bush', solid: true },
  { type: 'plant', x: 1400, y: 450, w: 80, h: 80, label: 'Bush', solid: true },
  { type: 'planter_border', x: 700, y: 700, w: 200, h: 60, label: 'Flowerbed', solid: false },
];

export const agora = {
  id: 'agora-houston',
  name: 'Agora',
  // Marker string for the landing check — kept on the live object (not
  // just in a comment) so it survives minification into the built bundle.
  marker: AGORA_FURNITURE_MARKER,
  spawnF1: { x: 800, y: 720 },
  floors: [
    {
      id: 'ground',
      name: 'Ground Floor',
      width: FLOOR_W,
      height: FLOOR_H,
      // Agora Graphic-Novel v1 (`sq-agora-graphic-novel-v1`): warm
      // honey-wood carpet (#c98f4e) and golden-yellow walls (#fcc960),
      // both sampled from the user's reference image. The old pale
      // butter carpet and charcoal walls are gone. The comic wood
      // floor (RoomLayout._drawAgoraFloor) paints over the interior;
      // the carpet is the base the mask repaints with. The wall
      // yellow is now actually painted, not just data: Agora Real
      // Walls v1 (`sq-agora-real-walls-v1`) draws the north and west
      // walls from this wallColor (RoomLayout._drawAgoraWalls) —
      // south and east stay open, dollhouse view.
      carpet: 0xc98f4e,
      wallColor: 0xfcc960,
      zones: F1_ZONES,
    },
    {
      id: 'upstairs',
      name: 'Upstairs',
      width: FLOOR_W,
      height: FLOOR_H,
      carpet: 0xfef3c7,
      wallColor: 0x2b2b33,
      // Where the player lands stepping up the stairs: east of
      // the stairs return zone, clear of the tables and shelves.
      spawn: { x: 300, y: 400 },
      zones: F2_ZONES,
    },
    {
      id: 'patio',
      name: 'Patio',
      width: FLOOR_W,
      height: FLOOR_H,
      carpet: 0x8bd77a,
      wallColor: 0x2b2b33,
      outdoor: true,
      // Where the player lands stepping out the patio door: just
      // north of the door, clear of the flowerbed and tables.
      spawn: { x: 1100, y: 700 },
      zones: F3_ZONES,
    },
  ],
};
