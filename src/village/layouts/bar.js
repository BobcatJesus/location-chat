// Lola's Depot — dive bar layout for room "lolas-depot".
// Features a working jukebox (type 'jukebox', interact: true, solid: true),
// a bar counter, tables, a pool-table sign, and a bartender employee NPC.

export const FLOOR_W = 1600;
export const FLOOR_H = 900;

export const C = {
  WALL: 0x2a1a12, // dark wood
  ENTRY: 0x1e3a2f, // green entry mat
  DOOR: 0x0f2a22,
  COUNTER: 0x5a3a1e,
  COUNTER_TOP: 0x7a5230,
  TABLE: 0x4a3220,
  NEON_CYAN: 0x35e0ff,
  NEON_PINK: 0xff3da6,
  NEON_AMBER: 0xffb02e,
};

const BAR_BOUNDARY = [
  { x: 160, y: 120 }, { x: 1440, y: 120 }, { x: 1440, y: 780 },
  { x: 1280, y: 780 }, { x: 1280, y: 840 }, { x: 320, y: 840 },
  { x: 320, y: 780 }, { x: 160, y: 780 },
];

const bartenderPatrol = [
  { x: 560, y: 300 }, { x: 640, y: 300 }, { x: 720, y: 300 },
  { x: 800, y: 300 }, { x: 880, y: 300 },
];

const F1_ZONES = [
  // Dark wood room shell
  { type: 'wall', x: 0, y: 0, w: FLOOR_W, h: FLOOR_H, solid: true, color: C.WALL },
  { type: 'wall_polygon', points: BAR_BOUNDARY, solid: false },

  // Entry (bottom center)
  { type: 'entry', x: 700, y: 780, w: 200, h: 40, label: 'Entrance' },
  { type: 'sign', x: 680, y: 820, w: 240, h: 18, label: 'ENTRANCE' },

  // Notice board (boards in every location,
  // `sq-notice-board-everywhere-v1`) — on the south wall, just west
  // of the entrance, mirroring Agora's spot. Not solid (it hangs on
  // the wall); interact:true so E opens it. The south wall here is
  // y=840 for x 320-1280, so the board sits just above it.
  { type: 'notice_board', x: 480, y: 775, w: 180, h: 60, label: 'Notice Board', interact: true, solid: false },

  // Bar counter along the north wall
  { type: 'counter', x: 420, y: 140, w: 760, h: 64, label: 'Bar', interact: true, solid: true },
  { type: 'sign', x: 420, y: 236, w: 760, h: 20, label: "LOLA'S DEPOT" },

  // THE JUKEBOX — northeast corner, against the wall
  { type: 'jukebox', x: 1260, y: 130, w: 64, h: 48, label: 'Jukebox', interact: true, solid: true },

  // Bar tables (reuse book_table rendering)
  { type: 'bar_table', x: 300, y: 420, w: 110, h: 72, label: 'Table 1', interact: false, solid: false },
  { type: 'bar_table', x: 1160, y: 420, w: 110, h: 72, label: 'Table 4', interact: false, solid: false },

  // Pool table sign in the west corner
  { type: 'sign', x: 200, y: 160, w: 170, h: 22, label: '🎱 POOL' },

  // Neon wall decor
  { type: 'sign', x: 1210, y: 320, w: 180, h: 22, label: '🍺 COLD BEER' },
  { type: 'sign', x: 200, y: 640, w: 180, h: 22, label: 'DARTS →' },

  // Bartender employee NPC, patrols behind the counter
  { type: 'employee', x: 720, y: 300, w: 40, h: 56, label: 'Bartender', patrol: bartenderPatrol },

  // Agora & Lola's new areas v1 (`sq-agora-lola-areas-v1`): the
  // door out to the beer garden. Walk-through zone with a toFloor
  // (the bookstore escalator pattern). South wall east of the
  // entrance, clear of the entry (x<=900) and the notice board
  // (x<=660); inside the boundary (the south edge is y=840 for
  // x 320-1280), and its centre is 25px inside the beer garden
  // floor's south edge too, so it is walkable on both floors.
  // The beer garden floor carries the return door at the same spot.
  { type: 'door', x: 1050, y: 770, w: 100, h: 50, label: '🍺 Beer Garden', toFloor: 1, solid: false },
];

const BEER_GARDEN_BOUNDARY = [
  { x: 80, y: 80 }, { x: 1520, y: 80 }, { x: 1520, y: 820 }, { x: 80, y: 820 },
];

// Beer garden (floor 1): the outdoor patio, `outdoor: true` so the
// snowfall gate treats it as outside (snowfall.js). Grass carpet
// (the park interior green). Picnic tables, string lights along
// the north edge, plants and shrubs. The jukebox stays inside —
// its music is room-level audio, so it still plays out here.
const F2_ZONES = [
  { type: 'wall', x: 0, y: 0, w: FLOOR_W, h: FLOOR_H, solid: true, color: C.WALL },
  { type: 'wall_polygon', points: BEER_GARDEN_BOUNDARY, solid: false },

  // Door back inside, same spot as the ground-floor beer garden door.
  { type: 'door', x: 1050, y: 770, w: 100, h: 50, label: '🚪 Inside', toFloor: 0, solid: false },

  // Picnic tables (the bar's own table rendering, walk-through
  // like the indoor bar tables).
  { type: 'bar_table', x: 300, y: 300, w: 110, h: 72, label: 'Picnic Table 1', interact: false, solid: false },
  { type: 'bar_table', x: 700, y: 280, w: 110, h: 72, label: 'Picnic Table 2', interact: false, solid: false },
  { type: 'bar_table', x: 1100, y: 300, w: 110, h: 72, label: 'Picnic Table 3', interact: false, solid: false },
  { type: 'bar_table', x: 500, y: 600, w: 110, h: 72, label: 'Picnic Table 4', interact: false, solid: false },
  { type: 'bar_table', x: 1000, y: 600, w: 110, h: 72, label: 'Picnic Table 5', interact: false, solid: false },

  // String lights along the north edge.
  { type: 'sign', x: 350, y: 130, w: 300, h: 24, label: '✨ String Lights ✨' },
  { type: 'sign', x: 950, y: 130, w: 300, h: 24, label: '✨ String Lights ✨' },
  { type: 'sign', x: 650, y: 110, w: 300, h: 22, label: '🍺 BEER GARDEN' },

  // Plants in the corners, two big bushes mid-room, shrubs.
  { type: 'plant', x: 130, y: 180, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 1470, y: 180, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 130, y: 690, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 1470, y: 690, w: 48, h: 48, label: 'Plant', solid: true },
  { type: 'plant', x: 200, y: 450, w: 80, h: 80, label: 'Bush', solid: true },
  { type: 'plant', x: 1400, y: 450, w: 80, h: 80, label: 'Bush', solid: true },
  { type: 'plant', x: 200, y: 650, w: 60, h: 60, label: 'Shrub', solid: true },
  { type: 'plant', x: 1300, y: 650, w: 60, h: 60, label: 'Shrub', solid: true },
];

export const bar = {
  id: 'lolas-depot',
  name: "Lola's Depot",
  spawnF1: { x: 800, y: 720 },
  floors: [
    {
      id: 'ground',
      name: 'Ground Floor',
      width: FLOOR_W,
      height: FLOOR_H,
      zones: F1_ZONES,
    },
    {
      id: 'beer-garden',
      name: 'Beer Garden',
      width: FLOOR_W,
      height: FLOOR_H,
      carpet: 0x8bd77a,
      outdoor: true,
      // Where the player lands stepping out the beer garden door:
      // just north of the door, clear of the picnic tables.
      spawn: { x: 1100, y: 700 },
      zones: F2_ZONES,
    },
  ],
};
