// barCounter.js — Agora coffee bar redesign v1 (`sq-agora-bar-redesign-v1`).
//
// Pure data for the Agora's coffee bar look, so the layout, the
// renderer and the tests all agree on what the bar looks like and
// where its counter items sit. No Phaser here — RoomLayout owns
// all rendering.
//
// The bar comes from the user's close-up of the counter: a white
// tile countertop, an orange base with a yellow front panel, and
// the counter items in the picture's left-to-right order — jars of
// cookies, a cake stand with croissants and muffins, a plate of
// croissants, a coffee cup, a bowl of lemons, a small potted plant
// and a coffee grinder. The one deliberate change from the
// close-up: the espresso machine goes at the WEST end of the bar
// (the user was explicit — west wall, by the door), not the east
// end where the close-up has it. So west to east the items run:
// espresso machine, jars, cake stand, croissants, cup, lemons,
// plant, grinder.
//
// This is a LOOK change only. The bar zone itself (agora.js) is
// untouched — same position (280, 210, 600x64), same label, same
// solid, same interact — so the drink purchase, the buy range
// (110px in VillageScene._nearestBar) and the Say Hello to the
// Bartender quest all keep working exactly as they do now, and
// Milo stays behind the bar at (580, 300). The coffee cup sits
// right in front of her (cx 580), like the picture — her hands
// around it.

export const BAR_REDESIGN_MARKER = 'sq-agora-bar-redesign-v1';

// Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`): the
// dollhouse view — the Agora ground floor renders in 3/4
// perspective like the user's reference image (floor + north and
// west wall faces, furniture with fronts), not flat top-down.
// This kit deepens the bar's countertop so the white tile surface
// reads as a surface you look down on slightly, and the counter
// items sit on it visibly from the front. The bar zone itself is
// untouched — same rect, label, solid, interact — so the drink
// purchase, the 110px buy range and the bartender quest all keep
// working exactly as before.
export const AGORA_PERSPECTIVE_34_MARKER = 'sq-agora-perspective-34-v1';

// The bar counter, from layouts/agora.js — the items below are
// positioned against this rect (absolute x, same coordinate space).
export const BAR_COUNTER_RECT = { x: 280, y: 210, w: 600, h: 64 };

// Colours, sampled from the user's close-up:
// white tile countertop, warm grey grout, the existing orange base
// (#e07840, kept from the graphic-novel reskin), mustard yellow
// front panel (the same mustard as the comic armchair), darker
// orange trim along the bottom edge, warm near-black comic ink
// (the same ink as AGORA_INK in RoomLayout.js).
export const BAR_TILE = 0xfdfdf6;
export const BAR_TILE_GROUT = 0xcfc8b8;
export const BAR_BASE = 0xe07840;
export const BAR_PANEL = 0xf6b649;
export const BAR_TRIM = 0xb85c2e;
export const BAR_INK = 0x2b2118;

// The counter items, west to east. `cx` is the item's centre x in
// room coordinates (bar spans x 280..880). The espresso machine
// is first — the westernmost item on the bar, by the door — and
// the grinder is last, at the east end. Every item sits on the
// tile countertop with its base on the countertop surface line
// (the bottom of the tile band, counter y + 26) and rises at most
// ~32px, so no item crosses the wall/floor ink line at y 200.
export const BAR_ITEMS = [
  { id: 'espresso-machine', label: 'Espresso machine', cx: 310 },
  { id: 'jars', label: 'Cookie jars', cx: 385 },
  { id: 'cake-stand', label: 'Cake stand', cx: 460 },
  { id: 'croissant-plate', label: 'Plate of croissants', cx: 530 },
  { id: 'coffee-cup', label: 'Coffee cup', cx: 580 },
  { id: 'lemon-bowl', label: 'Bowl of lemons', cx: 650 },
  { id: 'potted-plant', label: 'Potted plant', cx: 720 },
  { id: 'grinder', label: 'Coffee grinder', cx: 805 },
];

// The countertop surface line the items sit on, as an offset from
// the counter zone's top edge (the tile band runs y + 4 .. y + 34).
// Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`): the tile
// band deepened from 22px to 30px so the countertop reads as a
// surface in the dollhouse view, and the surface line moved with
// it (was 26). The front panel moved down with it (y + 40 in
// RoomLayout) and the nameplate to y + 51, so the panel stays
// centred on the orange base below the deeper tile band.
export const BAR_ITEM_BASE_DY = 34;

// The tallest item (the espresso machine) rises 32px above the
// countertop surface line — its top stays below the wall/floor
// ink line at y 200 (counter y 210 + 34 - 32 = 212).
export const BAR_ITEM_MAX_HEIGHT = 32;
