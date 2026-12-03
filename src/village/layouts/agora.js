// Agora — the cafe room for room "agora-houston".
//
// Furniture Human Scale v1 (`sq-furniture-human-scale-v1`): the
// ground-floor couches and tables are HUMAN scale now, not
// chibi scale. The user called it out himself: when Milo sits,
// her head shrinks (80px sit, 22px head, vs 120px standing,
// 28.6px head) — and a seated person gets SHORTER because the
// legs fold, the head does NOT shrink. The old furniture was
// the problem, not the avatar: the couches were 200x60, built
// for ~52px chibis, so a head-matched 104px sitter towered over
// them (v1.1 shrank her to fit instead). Now the couches are
// 220x100 and the tables are 84x46 tops (RoomLayout), so a
// head-matched Milo (104px couch / 119px chair live, same head
// as standing — see miloState.js) sits IN the furniture, head
// ~38px above the couch back, feet on the floor. The upstairs
// and patio keep their old furniture (out of scope — only the
// ground floor, where Milo sits, is human-scale), and the
// PRACTICE room keeps its painted furniture (it is a picture —
// its couches cannot grow, so its sit sizes stay couch-fit;
// see miloState.js).
//
// Moving the furniture moved three neighbours with it:
//   - the south-west plant moves south (300,500 -> 300,570) so
//     it clears the bigger mustard couch; it is still the
//     south-west plant (PuzzleQuest sorts plants by x-y, and
//     300-570 = -270 is still the smallest), so puzzle piece 6
//     still hides behind it.
//   - the stairs move south (215,500,70x110 -> 215,555,70x95)
//     so they clear the bigger mustard couch too (they used to
//     end at y610, 10px below the old couch; the new couch ends
//     at y550). The upstairs return stairs move to the same
//     spot, so up and down stay in register. The west-door exit
//     strip (y210-330) just touches the new teal couch top
//     (y330) without overlapping it.
//   - Table 1 moves east (480,345 -> 500,345) so its bigger
//     top (84 wide) clears the bigger teal couch (east edge
//     x450) by 8px; Table 3 moves 5px north (850,580 ->
//     850,575) so its bigger base clears the patio door top
//     (y615) by 4px. Tables 2 and 4 stay put. Puzzle pieces
//     0-2 resolve from the table zone centres, so they move
//     with the tables; piece 4 resolves from the teal couch
//     zone, so it moves with the couch.
//
// Agora Shrink + Walls v1 (`sq-agora-shrink-walls-v1`): the ground
// floor shrank from 1600x900 to 1200x700 to match the user's
// reference image — a cozy, compact cafe, not a big hall. The
// boundary is x 200..1100, y 200..650 (interior 900x450), so the
// north wall (y 0..200) and the west wall (x 0..200) are tall,
// readable walls like the picture's dollhouse view, and every
// zone, quest spot and transition was re-laid-out to match the
// picture: coffee bar along the north wall with Milo behind it,
// jukebox east of the bar (placed decor — see DecorSystem, which
// clamps placed decor into the new boundary), Christmas tree in
// the north-east corner, teal couch and mustard chair on the west
// side, cafe tables centre/south, rug in the centre, cat sunbeam
// south-east by the tree, plants scattered, entrance bottom
// centre, patio door south wall east of the entrance, stairs up
// on the west wall. The upstairs and the patio keep their own
// 1600x900 sizes — only the ground floor shrank — but their
// return transitions moved to match the ground floor's new
// stairs/door spots, and the upstairs Table 2 moved so it no
// longer crowds the return stairs.
//
// Base: the very large empty-space template (layouts/default.js) —
// furnished for the first time in the Agora furniture pass
// (`agora-furniture-v1`):
//   - a notice board on the south wall, just west of the entrance
//     (Notice Board v1, `sq-notice-board-v1`): walk up and press E,
//     or click it, to read the flyers pinned here. Everyone in the
//     room sees the same board (server state); pinning happens from
//     the inventory, on a flyer in your pocket.
//   - a coffee bar along the north wall, with Milo the barista behind it
//     (buy a coffee there: -2 coins, reusing the existing drink system)
//   - a clear entrance at the bottom centre, spawn just inside it
//   - plants in the corners, a trash can by the bar (it hides puzzle
//     piece 5 — see PuzzleQuest.js), a rug with two couches facing each
//     other, a framed portrait on the north wall, and four cafe tables
//     (the puzzle pieces hide under three of them)
//
// Walkways are kept clear: the centre aisle from the entrance to the
// puzzle table is open, and nothing solid blocks the bar, the table,
// the couches, or the cat's sunbeam (south-east, by the tree).
//
// Wiring: layoutPicker.js returns this layout for agora-houston, and
// VillageCanvas.jsx forces it (forceAgoraLayout) so the auto-generated
// two-level scaffold for Agora's building:levels=2 never replaces it.
// An approved user layout from the server still wins over this file
// (explicitLayout), as with every other room.

// Furniture Human Scale v1 (`sq-furniture-human-scale-v1`):
// the ground floor is human-scale now — see the header. The
// marker is kept on a live const so it survives minification.
export const FURNITURE_HUMAN_SCALE_MARKER = 'sq-furniture-human-scale-v1';

export const FLOOR_W = 1600;
export const FLOOR_H = 900;

// Agora Shrink + Walls v1 (`sq-agora-shrink-walls-v1`): the ground
// floor is 1200x700; the upstairs and patio keep 1600x900.
export const GROUND_FLOOR_W = 1200;
export const GROUND_FLOOR_H = 700;

// agora-furniture-v1 — marker for the furniture-pass landing check.
export const AGORA_FURNITURE_MARKER = 'agora-furniture-v1';

const AGORA_BOUNDARY = [
  { x: 200, y: 200 }, { x: 1100, y: 200 }, { x: 1100, y: 650 }, { x: 200, y: 650 },
];

const F1_ZONES = [
  // Big empty room shell (the default template's footprint).
  // Agora Graphic-Novel v1 (`sq-agora-graphic-novel-v1`): the wall
  // is the reference image's warm golden yellow (#fcc960), sampled
  // from the image — the old charcoal is gone.
  { type: 'wall', x: 0, y: 0, w: GROUND_FLOOR_W, h: GROUND_FLOOR_H, solid: true, color: 0xfcc960 },
  { type: 'wall_polygon', points: AGORA_BOUNDARY, solid: false },

  // Entrance (bottom centre) — spawn is just inside it.
  { type: 'entry', x: 520, y: 615, w: 160, h: 30, label: 'Entrance' },

  // Notice board (Notice Board v1, `sq-notice-board-v1`) — on the
  // south wall, just west of the entrance, so everyone walks past it
  // coming in. Not solid (it hangs on the wall, like the portrait);
  // interact:true so E opens it. The north wall was considered
  // first, but it is full: bar counter, AGORA sign, portrait.
  { type: 'notice_board', x: 250, y: 610, w: 150, h: 35, label: 'Notice Board', interact: true, solid: false },

  // Coffee bar along the north wall. Type 'counter' + a label with
  // "Bar" in it is what the existing drink system looks for
  // (VillageScene._nearestBar / _tryBuyDrink): walk up, press E,
  // -2 coins, instant buy — Milo serves coffee here (Milo NPC v1,
  // `sq-milo-npc-v1`), so no beer drink card ever appears.
  { type: 'counter', x: 280, y: 210, w: 600, h: 64, label: '☕ Coffee Bar', interact: true, solid: true },
  { type: 'sign', x: 410, y: 282, w: 340, h: 20, label: '☕ AGORA COFFEE BAR' },

  // Milo, the barista, standing at the coffee bar (Milo NPC v1,
  // `sq-milo-npc-v1`). She is the NPC players talk to at the bar:
  // click her or press E near her for her dialogue — her portrait,
  // her lines, and the drink options (coffee, cocoa, iced coffee,
  // 2 coins each, the bar's existing purchases). She stays at the
  // bar (no patrol — she is behind the bar, not wandering the
  // room) and only appears on the ground floor (employees are
  // per-floor zones; the upstairs and patio carry no NPC). She
  // replaces the old patrolling "Barista" animal avatar — do not
  // leave both; the Barista label is gone.
  { type: 'employee', x: 580, y: 300, w: 40, h: 56, label: 'Milo', sprite: 'milo' },

  // Framed portrait on the north wall, east end.
  { type: 'portrait', x: 980, y: 60, w: 100, h: 60, label: 'Portrait', solid: false },

  // Trash can by the bar — puzzle piece 5 hides in it (PuzzleQuest.js
  // resolves it from this zone; it replaces the old bookshelf spot).
  { type: 'trash_can', x: 890, y: 222, w: 36, h: 36, label: 'Trash Can', interact: true, solid: true },

  // Plants — small solid footprints, never in a walkway. The
  // north-east plant sits east of the trash can by the bar; the
  // south-west plant is south of the couches and east of the
  // stairs (puzzle piece 6 hides behind it — PuzzleQuest picks
  // the most south-west plant); the south plant is west of the
  // patio door. Furniture Human Scale v1
  // (`sq-furniture-human-scale-v1`): the south-west plant moves
  // south (300,500 -> 300,570) to clear the bigger mustard
  // couch (which now ends at y550); it is still the
  // south-west plant, so piece 6 still hides behind it.
  { type: 'plant', x: 940, y: 215, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 300, y: 570, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 730, y: 595, w: 48, h: 48, label: 'Plant', solid: true },

  // Central seating: rug in the centre, teal couch and mustard
  // chair on the west side facing it (the picture's arrangement —
  // the old north/south pair across the rug is gone).
  // Furniture Human Scale v1 (`sq-furniture-human-scale-v1`):
  // the couches grow from 200x60 to 220x100 so a head-matched
  // Milo (104px sitting, head 28.6px — the same head as
  // standing, see miloState.js) fits them: seat centres
  // (340,380) and (340,500), head ~38px above each back, feet
  // on the floor in front of the front face. The old 60px
  // couches were built for ~52px chibis.
  { type: 'rug', x: 490, y: 345, w: 320, h: 160, label: 'Rug', solid: false },
  { type: 'couch', x: 230, y: 330, w: 220, h: 100, label: 'Couch', solid: true },
  { type: 'couch', x: 230, y: 450, w: 220, h: 100, label: 'Couch', solid: true },

  // Cafe tables — Furniture Human Scale v1
  // (`sq-furniture-human-scale-v1`): the tops grow in
  // RoomLayout (84x46, was 60x38), so Table 1 moves east
  // (480,345 -> 500,345) to clear the bigger teal couch, and
  // Table 3 moves 5px north (850,580 -> 850,575) so its bigger
  // base clears the patio door. Pieces 0-2 of the group puzzle
  // hide under Tables 1-3; the present (and the Table 4 note)
  // hide under Table 4.
  { type: 'cafe_table', x: 500, y: 345, label: 'Table 1', interact: true },
  { type: 'cafe_table', x: 850, y: 345, label: 'Table 2', interact: true },
  { type: 'cafe_table', x: 850, y: 575, label: 'Table 3', interact: true },
  { type: 'cafe_table', x: 500, y: 575, label: 'Table 4', interact: true },

  // Agora & Lola's new areas v1 (`sq-agora-lola-areas-v1`): the
  // transitions out of the ground floor. Both are walk-through
  // zones with a toFloor (the bookstore escalator pattern — the
  // scene's escalator check switches floors when the player steps
  // on one, with a 1500ms cooldown so there is no bounce-back).
  // Stairs up, west wall south section, clear of the couches
  // (north of them) and the notice board (east of it). The patio
  // door is on the south wall east of the entrance, clear of
  // Table 3. The upstairs / patio floors carry the return
  // transitions at the same spots.
  // Furniture Human Scale v1 (`sq-furniture-human-scale-v1`):
  // the stairs move south (215,500,70x110 -> 215,555,70x95)
  // to clear the bigger mustard couch (which now ends at
  // y550); they still end at the boundary (y650).
  { type: 'stairs', x: 215, y: 555, w: 70, h: 95, label: '▲ Upstairs', toFloor: 1, solid: false },
  { type: 'door', x: 800, y: 615, w: 90, h: 35, label: '🌿 Patio', toFloor: 2, solid: false },

  // Agora 3/4 Perspective v2.1 (`sq-agora-perspective-34-v2.1`):
  // the WEST door is a real exit now — the user asked for the
  // door on the west wall to lead to the outside area. This is
  // the same walk-through pattern as the south patio door above:
  // type 'door', toFloor 2, solid false, so the scene's
  // escalator check switches the player to the patio (the same
  // outside area, landing at the patio spawn by the south door).
  // The painted door itself sits OUTSIDE the walkable boundary
  // (on the wall, x 1..130), so the player can never step on
  // it — this strip is the floor in front of it, inside the
  // boundary, clear of the bar (x >= 280), the teal couch
  // (y >= 330 — Furniture Human Scale v1,
  // `sq-furniture-human-scale-v1`: the strip ends at y330,
  // exactly where the bigger couch begins, no overlap) and
  // the stairs (y >= 555). Reachable by walking
  // north up the west wall, or by clicking the door (tap-to-move
  // clamps the click to the boundary, inside this strip).
  // `westDoorExit` tells RoomLayout's 'door' case to register
  // the escalator zone WITHOUT painting a lit gold rectangle on
  // the floor — the painted door IS the door, a second floor
  // rectangle would be a fake one. Its '🌿 Outside' label is
  // painted under the door on the wall instead (RoomLayout
  // _drawAgoraWallItems).
  { type: 'door', x: 200, y: 210, w: 70, h: 120, label: '🌿 Outside', toFloor: 2, solid: false, westDoorExit: true },

  // Agora Graphic-Novel v1 (`sq-agora-graphic-novel-v1`): the wall
  // signs and posters from the user's reference image, as 'poster'
  // decor zones (wooden boards, drawn by RoomLayout). Decor only —
  // solid: false, never an interact zone, so they block nothing and
  // hide nothing. Agora Shrink + Walls v1
  // (`sq-agora-shrink-walls-v1`): all four now hang ON the north
  // wall itself (the tall wall the shrink made room for), exactly
  // where the picture has them — the AGORA sign above the coffee
  // bar, the live-music poster west of it, the open sign east of
  // it, the gingerbread-latte special below it — instead of
  // floating just inside the room. Wording is exact from the image.
  { type: 'poster', x: 400, y: 70, w: 400, h: 30, label: 'AGORA', size: 'large', solid: false },
  { type: 'poster', x: 240, y: 85, w: 150, h: 40, label: 'LIVE MUSIC FRIDAY — 6PM!', solid: false },
  { type: 'poster', x: 810, y: 85, w: 110, h: 30, label: 'OPEN 8AM–8PM', solid: false },
  { type: 'poster', x: 700, y: 130, w: 170, h: 40, label: "TODAY'S SPECIAL: GINGERBREAD LATTE!", solid: false },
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

  // Stairs back down, same spot as the ground-floor stairs up
  // (Agora Shrink + Walls v1, `sq-agora-shrink-walls-v1`).
  // Furniture Human Scale v1 (`sq-furniture-human-scale-v1`):
  // moved south with the ground-floor stairs (215,555,70x95)
  // so up and down stay in register.
  { type: 'stairs', x: 215, y: 555, w: 70, h: 95, label: '▼ Down', toFloor: 0, solid: false },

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

  // Two more cafe tables, west side. Table 2 moved east
  // (Agora Shrink + Walls v1, `sq-agora-shrink-walls-v1`): it
  // used to sit at (300,600), crowding the return stairs.
  { type: 'cafe_table', x: 300, y: 300, label: 'Table 1', interact: true },
  { type: 'cafe_table', x: 420, y: 620, label: 'Table 2', interact: true },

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

  // Door back inside, same spot as the ground-floor patio door
  // (Agora Shrink + Walls v1, `sq-agora-shrink-walls-v1`).
  { type: 'door', x: 800, y: 615, w: 90, h: 35, label: '🚪 Inside', toFloor: 0, solid: false },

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
  spawnF1: { x: 600, y: 560 },
  floors: [
    {
      id: 'ground',
      name: 'Ground Floor',
      width: GROUND_FLOOR_W,
      height: GROUND_FLOOR_H,
      // Agora Graphic-Novel v1 (`sq-agora-graphic-novel-v1`): warm
      // honey-wood carpet (#c98f4e) and golden-yellow walls (#fcc960),
      // both sampled from the user's reference image. The old pale
      // butter carpet and charcoal walls are gone. The comic wood
      // floor (RoomLayout._drawAgoraFloor) paints over the interior;
      // the carpet is the base the mask repaints with. The wall
      // yellow is now actually painted, not just data: Agora Real
      // Walls v1 (`sq-agora-real-walls-v1`) draws the north and west
      // walls from this wallColor (RoomLayout._drawAgoraWalls) —
      // south and east stay open, dollhouse view. Agora Shrink +
      // Walls v1 (`sq-agora-shrink-walls-v1`): the floor is now
      // 1200x700, so the walls are 200px tall/wide — tall and
      // readable like the picture, not the old 80px strips.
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
      spawn: { x: 350, y: 555 },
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
      spawn: { x: 845, y: 570 },
      zones: F3_ZONES,
    },
  ],
};
