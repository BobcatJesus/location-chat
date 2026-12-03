import { DEPTH } from './depth.js';
import { C, SPINES } from './layouts/bookstore.js';
import { resolveNoticeBoardSpot } from './noticeBoardPlacement.js';
// Agora Graphic-Novel v1 (`sq-agora-graphic-novel-v1`): the
// `isComicStyleOn` import is gone — the Agora renders the comic
// treatment unconditionally now (see `_isComicAgora`); the toggle
// flag lives on in comicStyle.js for the menu button only.
import { getBnExtendedBoundary } from './bnBarrier.js';
// Agora Bar Redesign v1 (`sq-agora-bar-redesign-v1`): the bar's
// look — white tile countertop, orange base, yellow front panel,
// and the counter items in the picture's order (espresso machine
// at the west end) — lives in barCounter.js; this file only draws it.
import {
  BAR_ITEMS,
  BAR_TILE,
  BAR_TILE_GROUT,
  BAR_BASE,
  BAR_PANEL,
  BAR_TRIM,
  BAR_ITEM_BASE_DY,
} from './barCounter.js';
// Agora West Wall image panel v1 (`sq-agora-west-wall-image-v1`)
// + Walls image v2 (`sq-agora-walls-image-v2`): the drawn
// door/window are GONE — four code-drawn versions (v1, v1.1,
// v1.2, v2, v2.1) all failed to match the reference
// illustration, the last one still reading as an upright slab
// live (screenshot `image-099ab043.png`). The door and window
// are the reference image itself now, as a panel texture on the
// wall face (see AGORA_WEST_WALL_PANEL in agoraWestWall.js);
// this file only places that image, plus the exit label and the
// monstera. The west door is still a REAL exit to the patio
// (see AGORA_WEST_DOOR_EXIT in agoraWestWall.js /
// layouts/agora.js). The geometry lives in agoraWestWall.js as
// pure functions; this file only draws it.
// v2 extends the same approach to the NORTH wall, including
// the bar (see AGORA_NORTH_WALL_PANEL in agoraNorthWall.js):
// the AGORA sign, posters, hanging plant and portrait are the
// reference image too now, and the code versions of those are
// suppressed on the ground floor so they never double. The bar
// counter, Milo, the '☕ AGORA COFFEE BAR' sign and the tree
// stay code-drawn, in the gaps the north panel masks out.
import {
  AGORA_WEST_WALL_ANGLE,
  AGORA_WEST_WALL_DIAG_END_Y,
  AGORA_WEST_WALL_IMAGE_KEY,
  AGORA_WEST_WALL_PANEL,
  AGORA_WEST_MONSTERA,
  AGORA_WEST_DOOR_EXIT_LABEL,
  westWallInnerEdgeX,
  westWallFacePoints,
} from './agoraWestWall.js';
import {
  AGORA_NORTH_WALL_IMAGE_KEY,
  AGORA_NORTH_WALL_PANEL,
} from './agoraNorthWall.js';
// Agora Practice Room v1 (`sq-practice-room-v1`): the practice
// room's whole scene is the reference illustration itself —
// RoomLayout draws that image as the ground-floor background
// and draws NO zone art there (see _draw's practice branch).
import {
  PRACTICE_ROOM_MARKER,
  PRACTICE_ROOM_IMAGE_KEY,
  PRACTICE_ROOM_IMAGE_PATH,
  PRACTICE_ROOM_W,
  PRACTICE_ROOM_H,
  PRACTICE_WEST_DOOR_EXIT_LABEL,
  PRACTICE_COUCH_TEAL,
  PRACTICE_COUCH_MUSTARD,
  PRACTICE_FURNITURE_HUMAN_SCALE_MARKER,
} from './layouts/agoraPractice.js';
// Practice Furniture Human Scale v1
// (`sq-practice-furniture-human-scale-v1`): the practice
// room's couches are code-drawn, bigger, over the painted
// ones — see _drawPracticeFurniture below.
export const PRACTICE_FURNITURE_HUMAN_SCALE_V1_MARKER = PRACTICE_FURNITURE_HUMAN_SCALE_MARKER;

export const PRACTICE_ROOM_V1_MARKER = PRACTICE_ROOM_MARKER;

const LABEL_STYLE = {
  fontSize: '8px', fontFamily: 'Courier New, monospace',
  color: '#2b2b33', backgroundColor: '#faf0d7',
  padding: { x: 3, y: 2 },
};
const SIGN_STYLE = {
  fontSize: '9px', fontFamily: 'Courier New, monospace',
  color: '#faf0d7', backgroundColor: '#2b2b33',
  padding: { x: 4, y: 3 },
};
const OUTSIDE_ROOM_COLOR = 0x0f172a;
const OUTSIDE_ROOM_ALPHA = 0.62;
const ROOM_INTERIOR_BUTTER = 0xfef3c7;
const ROOM_INTERIOR_BUTTER_ALPHA = 1;
const PARK_INTERIOR_GRASS = 0x8bd77a;
const PARK_INTERIOR_GRASS_ALPHA = 1;
const ROOM_EDGE_CORE = 0xf8f1dc;
const ROOM_EDGE_TRIM = 0x6a8f5d;
const ROOM_EDGE_SHADOW = 0x000000;
const ROOM_INNER_SHADOW = 0x1f2937;

// Agora Graphic-Novel Reskin v1 (`sq-agora-reskin-v1`) + Agora
// Graphic-Novel v1 (`sq-agora-graphic-novel-v1`): warm comic palette
// + ink, sampled from the user's reference image (warm yellow walls
// #fcc960, wood floor #d9a05b, teal couch #457e86, mustard chair
// #f6b649, red jukebox #db5533, terracotta rug #d96c3f, orange
// counter #e07840).
//
// GRADUATION (`sq-agora-graphic-novel-v1`): the comic look is now
// the Agora's permanent look, NOT a toggleable test. The gate is
// `_isComicAgora()` = `_isAgora()` (layout id/name contains 'agora',
// e.g. the shipped layout's id 'agora-houston') or the scene's
// roomId — the localStorage test flag no longer gates it, so the new
// look shows even with the menu toggle off. The toggle itself is
// intact in comicStyle.js / VillageCanvas.jsx (it still flips its
// flag and updates its label); it just no longer changes the
// Agora's appearance. Every other room keeps its current look; no
// global palette or style is changed. No collision, zone position,
// size or gameplay geometry is changed anywhere.
// The outdoor Agora floor (the patio, `outdoor: true`) keeps its
// grass — the comic wood floor is for the indoor cafe floors only.
const AGORA_INK = 0x2b2118; // warm near-black comic ink
const AGORA_FLOOR_WOOD = 0xd9a05b;
const AGORA_PLANK_SEAM = 0xb57e3e;
// Agora Graphic-Novel v1 (`sq-agora-graphic-novel-v1`): the comic
// couch pair, sampled from the reference image — teal sofa and
// mustard armchair (the old pair was terracotta / sage).
const AGORA_COUCH_TEAL = 0x457e86;
const AGORA_COUCH_MUSTARD = 0xf6b649;
// Agora Graphic-Novel v1 (`sq-agora-graphic-novel-v1`): the red
// jukebox cabinet, sampled from the reference image.
const AGORA_JUKEBOX_RED = 0xdb5533;

// Agora Real Walls v1 (`sq-agora-real-walls-v1`): the wall-fill
// render path. The graphic-novel kit put the wall yellow in the
// layout data, but the engine never painted it — the `wall` zone
// only strokes a boundary (and the polygon boundary skips it), so
// the walls were invisible. This kit paints them for real, north
// and west sides only (the dollhouse view in the reference image:
// the north wall behind the coffee bar and the west wall with the
// door are the visible walls; south and east stay open so you can
// look into the room). The yellow comes from the layout data
// (`floor.wallColor`, 0xfcc960 for the Agora ground floor); the
// wainscot is the image's wood panelling below the yellow, with a
// darker rail between them and an ink outline where the wall meets
// the floor. Gated to the comic Agora ground floor only — every
// other room keeps its current look (many layouts define a
// wallColor, e.g. library/bookstore/home at 0x2b2b33, and painting
// north+west walls for all of them would change rooms the user
// never asked about). Visual only: no zone, no solid, no interact.
export const AGORA_REAL_WALLS_MARKER = 'sq-agora-real-walls-v1';
export const AGORA_WALL_WAINSCOT = 0x9c6b30; // warm medium wood panelling
export const AGORA_WALL_WAINSCOT_RAIL = 0x6b4423; // dark wood rail above the wainscot
const AGORA_WALL_BAND = 22; // wainscot height/depth in px along the wall's base edge

// Furniture Human Scale v1 (`sq-furniture-human-scale-v1`):
// the ground-floor cafe tables grow from 60x38 to 84x46 tops
// so they read as tables for a human sitting at them.
export const FURNITURE_HUMAN_SCALE_MARKER = 'sq-furniture-human-scale-v1';

// Agora Shrink + Walls v1 (`sq-agora-shrink-walls-v1`): the ground
// floor shrank to 1200x700, so the north and west walls are 200px
// tall/wide now, and the picture's wall content hangs on them —
// the door with its wreath and the window on the west wall, the
// hanging plant on the north wall. Also: the floor is smaller than
// the camera minimum (1600x900), so the void around the room gets
// a dark warm "table" color instead of the bare canvas background.
export const AGORA_SHRINK_WALLS_MARKER = 'sq-agora-shrink-walls-v1';
// Agora West Wall v1 (`sq-agora-west-wall-v1`): the west wall
// recomposed to match the reference image. The shrink kit's west
// wall was a bare wall with one big centered door (90x150) and a
// thin window floating far above it, and the wreath's "bow" was a
// single red dot. In the picture the west wall is a composed scene:
// a larger framed window with sky and plants on the sill sits
// directly above a shorter, wider door, the wreath on the door has
// a real red bow at its bottom, and a big monstera in a terracotta
// pot stands on the floor beside the door. This kit redraws the
// door (90x130), window (130x120), wreath + bow, and adds the
// monstera — all inside the west wall band (x < 200), clear of the
// wainscot, the stairs and the floor. The door stays decorative:
// visual only, no zone, no solid, no interact, exactly as before.
// Agora West Wall v1.1 (`sq-agora-west-wall-v1.1`): the close-up
// (`image-276f9408.png`) shows the door and the window SIDE BY
// SIDE — the door on the left (west), the window on the right
// (east) at the same height as the door's upper part. The v1 kit
// stacked the window above the door, which was wrong. v1.1 moves
// the window east of the door, makes the door tall and narrow
// with vertical planks and a brass knob on its right side, and
// puts the monstera on the floor below the window. The door
// stays decorative.
// Agora West Wall v1.2 (`sq-agora-west-wall-v1.2`): the v1.1 kit
// landed (marker True) but the user reports NO observable change
// — the tall vertical door and window lie flat on the left wall
// band where they read as thin stripes. His direction, confirmed:
// face them TOWARDS THE VIEWER. The door goes HORIZONTAL instead
// of vertical and the window rotates 90 degrees towards the
// room, so both read left-to-right like the north-wall posters
// instead of lying flat on the west wall. A literal full-size
// rotation (a 300x75 door) cannot fit the 200px-wide west band
// without crossing the wainscot, the floor and the coffee bar,
// so the assemblies are rotated 90 degrees clockwise and scaled
// to fit the band (door 166x80, window 166x90), every element
// rotating with them: the planks go horizontal, the mid rail goes
// vertical, the wreath moves to the door's right end with its bow
// below it, the knob lands on the door's bottom edge at its
// centre, the window's mullions swap so the long arm is
// horizontal, and the sill plant sits on the window's bottom
// edge. A soft drop shadow offset toward the room (southeast)
// makes both read as standing proud of the wall, facing you —
// unmistakable at a glance. The monstera moves down so its
// leaves clear the wider window. The door stays decorative.
export const AGORA_WEST_WALL_MARKER = 'sq-agora-west-wall-v1';
export const AGORA_WEST_WALL_V11_MARKER = 'sq-agora-west-wall-v1.1';
export const AGORA_WEST_WALL_V12_MARKER = 'sq-agora-west-wall-v1.2';
export const ROOM_VOID_COLOR = 0x241a12; // dark warm brown "table" under a small room

// Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`): the
// dollhouse view. The game was top-down, so the 3D-ish items
// (Milo's full-body sprite, the bar counter items, the door and
// window) looked pasted on — the west-wall rotations (v1, v1.1,
// v1.2) were workarounds for a perspective problem, and v1.2 is
// SUPERSEDED by this kit: the door and window go back to standing
// upright ON the west wall face, like the reference image, instead
// of lying flat and rotated. The Agora GROUND FLOOR ONLY renders
// in 3/4: diagonal floor planks (the reference's boards run
// diagonally, not in horizontal scanlines), north and west walls
// as vertical faces with light from above and a shadow where they
// meet the floor, the bar with a deeper countertop surface, and
// couches / cafe tables / the rug with fronts and height. The
// patio, the upstairs and every other room stay exactly as they
// are (still top-down). Rendering only: no zone, solid, quest
// spot, spawn, boundary or coordinate moves anywhere — the
// interaction geometry is identical, only how it is drawn changes.
// The Christmas tree (TrimTreeQuest) and the jukebox (placed
// decor, _drawJukebox) already stand tall with fronts, and Milo
// is already a full y-sorted figure, so they need no change here.
export const AGORA_PERSPECTIVE_34_MARKER = 'sq-agora-perspective-34-v1';
// Agora 3/4 Perspective v1.1 (`sq-agora-perspective-34-v1.1`):
// the west wall is ANGLED now — the v1 kit drew it as a straight
// vertical strip with the door and window standing upright on it,
// facing EAST (into the room), which reads as sideways from the
// viewer's seat (live screenshot `image-a18f1cae.png`: "the door
// and window are facing the wrong way"). In the reference image
// the west wall recedes to the back (northwest), so its face
// points SOUTHEAST, toward the viewer, and the door and window on
// it face southeast too. The wall's top inner corner sits 64px
// west of the room's west edge and its inner edge runs diagonally
// down to (minX, minY); the north wall extends west to that top
// corner so the two walls meet cleanly. The door and window are
// slight parallelograms on that angled face (top edges shifted
// west by their skew), moved down (top y=150) so the wreath is
// clear of the top UI, and the monstera is scaled down to a
// moderate potted plant (the v1 leaves dominated the corner).
// The "Coffee bar" banner floating across the wall in the
// screenshot is the drinkPrompt (a player-following prompt, not
// the nameplate on the bar front) — VillageScene clamps it east
// of the wall face now. Rendering only: no zone, solid, quest
// spot, spawn, boundary or coordinate moves anywhere.
export const AGORA_PERSPECTIVE_34_V11_MARKER = 'sq-agora-perspective-34-v1.1';
// Agora 3/4 Perspective v2 (`sq-agora-perspective-34-v2`):
// fresh rewrite — the v1.1 skew was invisible (10px over 260px)
// and its diagonal ended at y=200, above the door (top y=150),
// so the door/window sat on the straight wall facing east and
// live still showed them facing the wrong way. v2's diagonal
// runs to y=360 (the door's bottom edge) and the skews are 34px
// (door) / 26px (window), so the parallelograms are obvious.
// Also: v1.1 clamped only the drink prompt, but the banner in
// the screenshot was the LIGHTS prompt — v2 clamps every
// player-following prompt (see VillageScene).
export const AGORA_PERSPECTIVE_34_V2_MARKER = 'sq-agora-perspective-34-v2';
// Agora 3/4 Perspective v2.1 (`sq-agora-perspective-34-v2.1`):
// v2's door still READ as upright live (screenshot
// `image-099ab043.png`) even though its code leaned 7.5 degrees
// — the pixels prove it leaned, but 7.5 degrees is half the wall
// diagonal's 15 degrees and a different lean from the window's
// 9.2 degrees, so door, window and wall did not match. v2.1
// gives both ONE shared lean — the wall's own diagonal, about
// 15 degrees (door skew 69px, window skew 43px) — and computes
// the window's sill, plant and clouds from the constants
// instead of hard-coding them. The west door is also a REAL exit
// to the patio now (walk-through `door` zone, toFloor 2 — see
// layouts/agora.js).
export const AGORA_PERSPECTIVE_34_V21_MARKER = 'sq-agora-perspective-34-v2.1';
// Agora West Wall image panel v1 (`sq-agora-west-wall-image-v1`):
// the drawn door/window are GONE. Four code-drawn versions
// (v1, v1.1, v1.2, v2, v2.1) all failed to match the reference
// illustration — the last one still read as an upright slab
// live (screenshot `image-099ab043.png`). The root cause,
// measured from the illustration itself: the reference door is
// nearly front-on (its inner edge ~3-4 degrees from vertical)
// and 177px wide x 335px tall (a 0.53 ratio), while the code
// kept drawing a tall thin 60x260 slab on a 96px (15-degree)
// diagonal. This kit uses the reference image itself as a
// panel on the wall face (crop x 0-300, y 0-385 of the
// 1280x854 illustration, uniformly scaled, trapezoid-masked
// to the face), and gentles the diagonal to 24px (~4 degrees)
// to match the reference's own inner edge. The painted door
// is still the real exit to the patio (walk-through `door`
// zone, toFloor 2 — see layouts/agora.js).
export const AGORA_WEST_WALL_IMAGE_MARKER = 'sq-agora-west-wall-image-v1';
// Wall-face shading for the 3/4 view: a lighter yellow where the
// light falls at the top of the wall, a deeper yellow low on the
// north wall above the wainscot. Both from the reference image's
// warm yellow family (#fcc960 is the wall base).
export const AGORA_WALL_LIGHT = 0xfcd379;
export const AGORA_WALL_DARK = 0xf0b13e;
// Couch fronts in the dollhouse view: a darker shade of each
// couch colour, so the front face reads as a face, not as more
// seat. Teal #457e86 -> #35636b, mustard #f6b649 -> #d99a2e.
export const AGORA_COUCH_TEAL_DARK = 0x35636b;
export const AGORA_COUCH_MUSTARD_DARK = 0xd99a2e;

function isAgoraLayout(layout = {}) {
  const id = String(layout?.id || '').toLowerCase();
  const name = String(layout?.name || '').toLowerCase();
  return id.includes('agora') || name.includes('agora');
}

// Agora Practice Room v1 (`sq-practice-room-v1`): true only for
// the practice room (layout id 'agora-practice'). NOTE: it also
// matches isAgoraLayout above (its id contains 'agora'), so
// every Agora gate in this file must check practice FIRST —
// the practice room gets the full reference image, not the
// live Agora's comic floor / wall panels / zone art.
function isPracticeRoomLayout(layout = {}) {
  const id = String(layout?.id || '').toLowerCase();
  return id === 'agora-practice';
}

function isParkLayout(layout = {}) {
  const id = String(layout.id || '').toLowerCase();
  const name = String(layout.name || '').toLowerCase();
  const carpet = Number(layout?.floors?.[0]?.carpet ?? layout?.carpet ?? 0);
  const isParkPalette = [PARK_INTERIOR_GRASS, 0x8bd77a, 0x9ed9a4, 0xa9d98b].includes(carpet);
  const parkKeywords = ['park', 'garden', 'forest', 'nature', 'green', 'meadow', 'lawn', 'grove', 'trail', 'reserve', 'arboretum', 'promenade', 'playground'];

  return id.includes('auto-park')
    || id.includes('park')
    || name.includes('park')
    || parkKeywords.some((keyword) => name.includes(keyword) || id.includes(keyword))
    || isParkPalette;
}

function getInteriorWash(layout = {}) {
  if (isParkLayout(layout)) {
    return { fill: PARK_INTERIOR_GRASS, alpha: PARK_INTERIOR_GRASS_ALPHA };
  }
  return { fill: ROOM_INTERIOR_BUTTER, alpha: ROOM_INTERIOR_BUTTER_ALPHA };
}

function isMcDonaldsLayout(layout = {}) {
  const id = String(layout.id || '').toLowerCase();
  const name = String(layout.name || '').toLowerCase();
  return id.includes('mcdonald') || name.includes('mcdonald');
}

function isFinitePoint(point) {
  return Number.isFinite(Number(point?.x)) && Number.isFinite(Number(point?.y));
}

function getParkBoundaryTone(layout = {}) {
  if (!isParkLayout(layout)) return null;
  return {
    outsideAlpha: 0.55,
    trimLine: 5,
    trimAlpha: 0.85,
    coreLine: 2,
    coreAlpha: 0.95,
    polygonShadowLine: 24,
    polygonShadowAlpha: 0.06,
    polygonTrimLine: 14,
    polygonTrimAlpha: 0.18,
    polygonInnerLine: 9,
    polygonInnerAlpha: 0.08,
    polygonCoreLine: 3,
    polygonCoreAlpha: 0.98,
  };
}

function getBoundaryVisualTuning(scene) {
  const parkTone = getParkBoundaryTone(scene?.layout);
  return parkTone || {
    outsideAlpha: OUTSIDE_ROOM_ALPHA,
    trimLine: 5,
    trimAlpha: 0.78,
    coreLine: 2,
    coreAlpha: 0.9,
    polygonShadowLine: 24,
    polygonShadowAlpha: 0.08,
    polygonTrimLine: 14,
    polygonTrimAlpha: 0.14,
    polygonInnerLine: 9,
    polygonInnerAlpha: 0.06,
    polygonCoreLine: 3,
    polygonCoreAlpha: 0.92,
  };
}

const SOLID_ZONE_TYPES = new Set([
  'shelf',
  'wall_shelf',
  'counter',
  'magazine_rack',
  'book_table',
  'cafe_counter',
  // sq-table-blocking-v1.1: cafe tables are WALK-THROUGH. v1 shrank their
  // solid box 60x60 -> 24x24 and the user still snagged on them, so no
  // box at all now — a box is still a box. The drawn table is unchanged
  // and the tables stay in interactZones (still clickable); only the
  // solidity is gone.
  'toy_display',
  'cd_rack',
  'bathroom',
  'pond',
  'jukebox',
]);

// sq-prop-table-blocking-v1: a custom zone is a placed brown table when its
// type is the catalog table ('prop_table_round') or the legacy 'table' type,
// and it renders as a Prop sprite (no renderAsZone). Match on TYPE, not
// frameKey: frameKey 'prop_table_round' is shared by service_counter_h and
// coffee_bar_h (furnitureCatalog.js), which render as zones (renderAsZone
// 'counter' / 'cafe_counter') and must stay solid — matching on frameKey
// would wrongly make placed counters walk-through.
function isPropTableZone(z) {
  if (!z) return false;
  const type = String(z.type || '').toLowerCase();
  if (type !== 'prop_table_round' && type !== 'table') return false;
  if (z.renderAsZone) return false;
  return true;
}

export class RoomLayout {
  constructor(scene, layout) {
    this.scene = scene;
    this.layout = layout;
    this.currentFloor = 0;
    this.gfx = scene.add.graphics().setDepth(DEPTH.GROUND + 1);
    this.labels = [];
    this.escalatorZones = []; // { x, y, w, h, toFloor, type }
    this.interactZones  = []; // { x, y, w, h, label, type }
    this.currentZones   = []; // All zones drawn on current floor (for editor)
    this.roomBoundary = { type: 'rect', x: 0, y: 0, w: 1600, h: 900 };
    this._boundaryCentroid = { x: 800, y: 450 };
    this.staticSolidZones = []; // fixed furniture/fixtures from floor layout
    this.dynamicSolidZones = []; // player-placed props
    this.showCollisionDebug = false;
    this.showFootprintDebug = false;
    this.debugGfx = scene.add.graphics().setDepth(DEPTH.UI - 2).setVisible(false);
    this.debugLabels = [];
    this.destroyed = false;
    this._westWallImage = null; // Agora image panel (sq-agora-west-wall-image-v1): an Image, not graphics — drawFloor destroys it on redraw
    this._northWallImage = null; // Agora north wall image panel (sq-agora-walls-image-v2): same pattern, placed in _drawAgoraWallItems
    this._practiceImage = null; // Agora Practice Room v1 (`sq-practice-room-v1`): the whole reference illustration as the ground-floor background — same pattern, destroyed on redraw
    this._practiceFurnitureGfx = null; // Practice Furniture Human Scale v1 (`sq-practice-furniture-human-scale-v1`): the code-drawn bigger couches over the picture — a separate graphics object at GROUND + 2 (above the image, below the actors), destroyed on redraw like _practiceImage
    this._agoraCouchIndex = 0; // Agora reskin: alternates couch colours
  }

  _canDraw() {
    // During scene boot, sys.isActive() may still be false while create() runs.
    // Requiring isActive here can skip the initial floor draw and leave a blank canvas.
    return !this.destroyed && Boolean(this.scene?.add && this.scene?.sys);
  }

  drawFloor(floorIndex) {
    if (!this._canDraw()) {
      if (typeof window !== 'undefined') {
        window.__sqRoomLayoutProbe = {
          stage: 'blocked-can-draw',
          at: Date.now(),
          floorIndex,
          hasScene: Boolean(this.scene),
          hasAdd: Boolean(this.scene?.add),
          hasSys: Boolean(this.scene?.sys),
        };
      }
      return;
    }
    this.currentFloor = floorIndex;
    const floor = this.layout.floors[floorIndex];
    if (!floor) return;

    this.gfx.clear();
    this.labels.forEach(l => l.destroy());
    this.labels = [];
    this._westWallImage?.destroy?.();
    this._westWallImage = null;
    this._northWallImage?.destroy?.();
    this._northWallImage = null;
    this._practiceImage?.destroy?.();
    this._practiceImage = null;
    this._practiceFurnitureGfx?.destroy?.();
    this._practiceFurnitureGfx = null;
    this.escalatorZones = [];
    this.interactZones  = [];
    this.currentZones   = [];
    this.staticSolidZones = [];
    this.dynamicSolidZones = [];

    this._computeBoundary(floor);

    const wall = floor.zones.find(z => z.type === 'wall');
    const boundaryBounds = this.roomBoundary.type === 'polygon' ? this.getBoundaryBounds() : null;
    // Always render against the full layout/world dimensions when available.
    // Using polygon bounds here clips the draw area into a visible rectangle.
    const W = this.layout?.width
      || wall?.w
      || (boundaryBounds ? Math.ceil(boundaryBounds.x + boundaryBounds.w) : 1600);
    const H = this.layout?.height
      || wall?.h
      || (boundaryBounds ? Math.ceil(boundaryBounds.y + boundaryBounds.h) : 900);

    // Single source of truth for the floor color: keep the room carpet consistent and do not repaint it again.
    const carpetColor = Number.isFinite(floor.carpet) ? floor.carpet : getInteriorWash(this.layout).fill;
    if (typeof window !== 'undefined') {
      window.__sqRoomLayoutProbe = {
        stage: 'drawing',
        at: Date.now(),
        floorIndex,
        layoutId: this.layout?.id || null,
        carpetColor,
        roomBoundaryType: this.roomBoundary?.type || null,
      };
    }
    // Agora Shrink + Walls v1 (`sq-agora-shrink-walls-v1`): the
    // ground floor is 1200x700, smaller than the camera minimum
    // (1600x900) — fill the surrounding void with a dark warm
    // "table" color first, so the dollhouse sits on something
    // instead of the bare canvas background. For full-size floors
    // this rect is exactly the carpet rect and is immediately
    // overpainted by the carpet fill, so nothing changes for them.
    if (W < 1600 || H < 900) {
      this.gfx.fillStyle(ROOM_VOID_COLOR, 1);
      this.gfx.fillRect(0, 0, Math.max(W, 1600), Math.max(H, 900));
    }
    this.gfx.fillStyle(carpetColor, 1);
    this.gfx.fillRect(0, 0, W, H);
    if (isMcDonaldsLayout(this.layout)) {
      this._drawMcDonaldsAmbient(W, H);
    }
    this._drawOutsideRoomMask(W, H, carpetColor);
    // Agora reskin (`sq-agora-reskin-v1` + `sq-agora-graphic-novel-v1`):
    // comic wood floor, plank seams, halftone dots and an ink frame —
    // Agora only, drawn once with the room (no per-frame cost). The
    // outdoor Agora floor (the patio) keeps its grass: the wood floor
    // is for the indoor cafe floors only. Other rooms skip this.
    // Practice Room v1 (`sq-practice-room-v1`): NOT the live Agora —
    // the practice room's floor is the reference image itself (see
    // below), so the comic floor never draws there.
    if (this._isComicAgora() && !this._isPracticeRoom()) {
      this._agoraCouchIndex = 0;
      if (!floor.outdoor) this._drawAgoraFloor();
    }
    // Agora Real Walls v1 (`sq-agora-real-walls-v1`): north and west
    // walls, ground floor only — the dollhouse view. South and east
    // stay open. The patio (outdoor) and the upstairs never get
    // walls; other rooms never reach this gate at all.
    // Practice Room v1: the walls are in the reference image, not
    // drawn — skip this too.
    if (this._isComicAgora() && this.currentFloor === 0 && !floor.outdoor && !this._isPracticeRoom()) {
      this._drawAgoraWalls();
    }

    // Agora Practice Room v1.1 (`sq-practice-room-v1.1`): the ground
    // floor IS the reference illustration — the whole 1280x854
    // picture, scaled DOWN by PRACTICE_ROOM_SCALE (0.55) to
    // 704x470, so the furniture matches the normal player size
    // (v1 drew it 1:1 and the player came out tiny). Placed here,
    // on top of the carpet fill (same depth as the wall panels,
    // DEPTH.GROUND + 1, added after the gfx object so it renders
    // above it) and tracked in _practiceImage so drawFloor
    // destroys it on redraw. The patio (floor 1) is the live
    // Agora's patio and renders normally — no image there.
    // Guarded like the wall panels: missing texture, the carpet
    // fill shows instead — no crash, no blank room.
    // Milo Sit v1.5 (`sq-milo-sit-v1.5`): NO table foreground
    // overlays any more — v1.3/v1.4's rectangles cut a seated
    // Milo's legs mid-shin (screenshot `image-2e9baae9.png`).
    // The seats moved to real painted chairs instead (seats.js),
    // so no occlusion is needed: her feet are on open floor.
    if (this._isPracticeRoom() && this.currentFloor === 0
      && this.scene?.textures?.exists?.(PRACTICE_ROOM_IMAGE_KEY)
      && typeof this.scene?.add?.image === 'function') {
      this._practiceImage?.destroy?.();
      this._practiceImage = this.scene.add.image(
        PRACTICE_ROOM_W / 2, PRACTICE_ROOM_H / 2, PRACTICE_ROOM_IMAGE_KEY,
      ).setOrigin(0.5, 0.5)
        .setDisplaySize(PRACTICE_ROOM_W, PRACTICE_ROOM_H)
        .setDepth(DEPTH.GROUND + 1);
      // The west door's label, under the painted door on the
      // wall — the generic 'door' floor drawing is skipped for
      // the exit zone (a lit rectangle on the floor would be a
      // second, fake door), same as the live Agora's west door.
      this._lbl(PRACTICE_WEST_DOOR_EXIT_LABEL.x, PRACTICE_WEST_DOOR_EXIT_LABEL.y, '🌿 Outside', { ...SIGN_STYLE, backgroundColor: undefined, color: '#2b2b33' }, 0.5, 0);
      // Practice Furniture Human Scale v1
      // (`sq-practice-furniture-human-scale-v1`): the bigger
      // code-drawn couches, over the picture — same depth as
      // the image (GROUND + 1) would put them UNDER it (the
      // image is added after gfx), so they get their own
      // graphics object at GROUND + 2: above the picture,
      // below the actors (ACTOR_MIN 0), so a seated Milo
      // draws over the couches, like the live Agora. The
      // painted Milo, bar, tables, tree and plants are
      // untouched — only the two couches are replaced, and
      // the art steps around the monstera pot and the cactus
      // (see _drawPracticeFurniture), so both plants survive
      // as painted pixels.
      this._practiceFurnitureGfx?.destroy?.();
      this._practiceFurnitureGfx = typeof this.scene?.add?.graphics === 'function'
        ? this.scene.add.graphics().setDepth(DEPTH.GROUND + 2)
        : null;
      if (this._practiceFurnitureGfx) this._drawPracticeFurniture(this._practiceFurnitureGfx);
    }

    // Draw all zones
    // Notice Board everywhere v1 (`sq-notice-board-everywhere-v1`):
    // every room gets a board. Layouts with a hand-placed
    // `notice_board` zone keep it; every other ground floor gets a
    // synthetic one near the entrance (or the spawn), so
    // user-created rooms and approved layouts get a board
    // automatically. The synthetic zone is drawn and opened like any
    // other, but it is NOT written back into floor.zones — the file
    // layout stays exactly as the author left it. Upper floors get
    // no board (one board per room, by the entrance).
    const zonesToDraw = [...(floor.zones || [])];
    // Practice Room v1 (`sq-practice-room-v1`): no synthetic
    // notice board — the board would be code art floating on the
    // reference picture, and the practice room is look-only.
    if (this.currentFloor === 0 && !this._isPracticeRoom()
      && !zonesToDraw.some((z) => z.type === 'notice_board')) {
      const fb = this.getNoticeBoardFallback();
      if (fb) {
        zonesToDraw.push({
          type: 'notice_board', ...fb,
          label: 'Notice Board', interact: true, solid: false, synthetic: true,
        });
      }
    }
    zonesToDraw.forEach(z => {
      this._draw(z);
      this.currentZones.push(z);
      if (this._isZoneSolid(z)) this._registerStaticSolid(z);
    });

    if (isMcDonaldsLayout(this.layout)) {
      this._drawMcDonaldsBranding(W, H);
    }

    // Draw custom zones from editor (if any)
    const customZones = this.scene.roomEditor?.customZones || [];
    this.setDynamicSolids(customZones);
    customZones.forEach(z => {
      this._drawCustomZone(z);
      this.currentZones.push(z);
      if (z.interact) this.interactZones.push(z);
    });

    // Floor indicator badge
    if (this.layout.floors.length > 1) {
      const badge = this.scene.add.text(16, 16,
        `Floor ${floorIndex + 1} of ${this.layout.floors.length}`,
        { ...SIGN_STYLE, fontSize: '10px' }
      ).setDepth(DEPTH.UI).setScrollFactor(0);
      this.labels.push(badge);
    }

    this._redrawDebugOverlay();
  }

  // Agora reskin (`sq-agora-reskin-v1`): true only for the Agora
  // (shipped layout id 'agora-houston', or the scene's roomId as a
  // fallback for server-approved layouts that rename the layout).
  _isAgora() {
    return isAgoraLayout(this.layout)
      || String(this.scene?.roomId || '').toLowerCase() === 'agora-houston';
  }

  // Agora Practice Room v1 (`sq-practice-room-v1`): true only
  // for the practice room — layout id 'agora-practice', or the
  // scene's roomId. Checked BEFORE the Agora gates: the
  // practice room is not the live Agora, even though its id
  // contains 'agora'.
  _isPracticeRoom() {
    return isPracticeRoomLayout(this.layout)
      || String(this.scene?.roomId || '').toLowerCase() === 'agora-practice';
  }

  // Practice Furniture Human Scale v1
  // (`sq-practice-furniture-human-scale-v1`): the bigger
  // code-drawn couches over the reference picture — teal with
  // the star pillow + plaid blanket, mustard chair. Same
  // comic language as the live Agora's code couches (flat
  // fills in the reference palette, 3px ink outlines, darker
  // front faces, cushion divisions), drawn into the practice
  // furniture graphics object (GROUND + 2: above the picture,
  // below the actors).
  //
  // WHY CODE ART, NOT A MASK: the code couches are bigger
  // than the painted ones in EVERY direction (teal 212x162
  // vs painted 176x107, mustard 212x176 vs 187x116), so the
  // painted couches are hidden behind them completely — a
  // mask underneath would be invisible, so there is none.
  // The art STEPS around the two painted plants instead of
  // covering them: the teal back ends at x149 and the east
  // arm starts lower (y240), so the painted monstera pot
  // (x 149..182, y 209..237) stays visible above the arm;
  // the mustard east top stops at the cactus top (y352), so
  // the painted cactus (x 165..215, y 352..440) stays
  // visible in front of the chair. The mustard is drawn
  // AFTER the teal (it is south of it, in front — the same
  // overlap the painting already has).
  //
  // HONEST TRADE-OFF (stated, not hidden): code art over a
  // detailed illustration reads FLATTER than the painted
  // furniture — flat fills, no halftone, no wood-grain
  // shading. The colours are the reference palette itself
  // (sampled from the image), the shapes follow the painted
  // couches (star pillow, plaid blanket, cushion divisions),
  // and a translucent seat shadow keeps the seat from
  // reading as a flat slab — but it is still visibly
  // code-drawn next to the illustration, like the live
  // Agora's code couches next to its image wall panels.
  // The painted Milo, bar, tables, tree and plants are
  // untouched: only the two couches are replaced.
  _drawPracticeFurniture(g) {
    const teal = PRACTICE_COUCH_TEAL;
    const mustard = PRACTICE_COUCH_MUSTARD;
    const ink = AGORA_INK;
    const pillowOrange = 0xe07840; // the reference's orange (counter)
    const pillowCream = 0xfbe3ae; // warm cream (plaid lines)
    const starYellow = 0xf6c945; // the star on the pillow
    const frontH = 22; // front-face band height, like the live 3/4 couch

    // ---- Teal couch: back (8,198,141,162) + east arm (149,240,71,120).
    g.fillStyle(AGORA_COUCH_TEAL, 1);
    g.fillRect(teal.x, teal.y, 141, teal.h);
    g.fillRect(149, 240, 71, 120);
    // Front faces: darker teal along the bottom of both parts.
    g.fillStyle(AGORA_COUCH_TEAL_DARK, 1);
    g.fillRect(teal.x, teal.y + teal.h - frontH, 141, frontH);
    g.fillRect(149, teal.y + teal.h - frontH, 71, frontH);
    // Seat shadow: the seat band reads as a surface, not a slab.
    g.fillStyle(0x000000, 0.1);
    g.fillRect(teal.x, 270, 141, 68);
    // Cushion division (back + seat only) and the seat line.
    g.lineStyle(1.5, ink, 0.7);
    g.lineBetween(78, teal.y, 78, teal.y + teal.h - frontH);
    g.lineBetween(teal.x, 270, 149, 270);
    // Front seam + baseboard line, across both parts.
    g.lineBetween(teal.x, teal.y + teal.h - frontH, teal.x + teal.w, teal.y + teal.h - frontH);
    g.lineStyle(1.5, ink, 0.5);
    g.lineBetween(teal.x, teal.y + teal.h - 5, teal.x + teal.w, teal.y + teal.h - 5);
    // The footprint outline, as one L-shaped path (the back
    // steps down to the east arm at x149, y240 — the step is
    // where the painted monstera pot shows through).
    g.lineStyle(3, ink, 1);
    g.beginPath();
    g.moveTo(teal.x, teal.y);
    g.lineTo(149, teal.y);
    g.lineTo(149, 240);
    g.lineTo(teal.x + teal.w, 240);
    g.lineTo(teal.x + teal.w, teal.y + teal.h);
    g.lineTo(teal.x, teal.y + teal.h);
    g.closePath();
    g.strokePath();
    // Plaid blanket, draped over the back's west top.
    g.fillStyle(pillowOrange, 1);
    g.fillRect(30, teal.y, 72, 60);
    g.lineStyle(1.5, pillowCream, 0.9);
    for (const px of [42, 54, 66, 78, 90]) g.lineBetween(px, teal.y, px, teal.y + 60);
    for (const py of [210, 222, 234, 246]) g.lineBetween(30, py, 102, py);
    for (const fx of [34, 42, 50, 58, 66, 74, 82, 90, 98]) g.lineBetween(fx, teal.y + 60, fx, teal.y + 66);
    g.lineStyle(2, ink, 1);
    g.strokeRect(30, teal.y, 72, 60);
    // Star pillow, on the west seat.
    g.fillStyle(pillowOrange, 1);
    g.fillRect(28, 288, 46, 36);
    g.lineStyle(2, ink, 1);
    g.strokeRect(28, 288, 46, 36);
    const star = [];
    for (let i = 0; i < 10; i += 1) {
      const a = (-Math.PI / 2) + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 13 : 5.5;
      star.push({ x: 51 + r * Math.cos(a), y: 306 + r * Math.sin(a) });
    }
    g.fillStyle(starYellow, 1);
    g.fillPoints(star, true);

    // ---- Mustard chair: main (8,281,157,176) + east top (165,281,55,71).
    g.fillStyle(AGORA_COUCH_MUSTARD, 1);
    g.fillRect(mustard.x, mustard.y, 157, mustard.h);
    g.fillRect(165, mustard.y, 55, 71);
    // Front face: darker mustard along the main block's bottom.
    g.fillStyle(AGORA_COUCH_MUSTARD_DARK, 1);
    g.fillRect(mustard.x, mustard.y + mustard.h - frontH, 157, frontH);
    // Seat shadow.
    g.fillStyle(0x000000, 0.1);
    g.fillRect(mustard.x, 360, 157, 75);
    // Cushion division (back + seat only) and the seat line.
    g.lineStyle(1.5, ink, 0.7);
    g.lineBetween(86, mustard.y, 86, mustard.y + mustard.h - frontH);
    g.lineBetween(mustard.x, 360, 165, 360);
    // Front seam + baseboard line, across the main block.
    g.lineBetween(mustard.x, mustard.y + mustard.h - frontH, 165, mustard.y + mustard.h - frontH);
    g.lineStyle(1.5, ink, 0.5);
    g.lineBetween(mustard.x, mustard.y + mustard.h - 5, 165, mustard.y + mustard.h - 5);
    // The footprint outline, as one L-shaped path (the east
    // top stops at y352 — the edge above the painted cactus).
    g.lineStyle(3, ink, 1);
    g.beginPath();
    g.moveTo(mustard.x, mustard.y);
    g.lineTo(mustard.x + mustard.w, mustard.y);
    g.lineTo(mustard.x + mustard.w, 352);
    g.lineTo(165, 352);
    g.lineTo(165, mustard.y + mustard.h);
    g.lineTo(mustard.x, mustard.y + mustard.h);
    g.closePath();
    g.strokePath();
    // Plaid pillow, on the seat.
    g.fillStyle(pillowOrange, 1);
    g.fillRect(52, 372, 44, 30);
    g.lineStyle(1.5, pillowCream, 0.9);
    for (const px of [63, 74, 85]) g.lineBetween(px, 372, px, 402);
    for (const py of [382, 392]) g.lineBetween(52, py, 96, py);
    g.lineStyle(2, ink, 1);
    g.strokeRect(52, 372, 44, 30);
  }

  // Comic gate (`sq-agora-graphic-novel-v1`): the reskin draws for
  // the Agora, period. The localStorage test flag no longer gates
  // it — the graphic-novel look graduated from a toggleable test to
  // the Agora's permanent look, so the new look shows even with the
  // menu toggle off. The toggle itself is intact (comicStyle.js /
  // VillageCanvas.jsx); it just no longer changes the Agora's
  // appearance.
  _isComicAgora() {
    return this._isAgora();
  }

  // Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`): the
  // dollhouse view is for the Agora GROUND FLOOR ONLY. The patio
  // (floor 2, outdoor) and the upstairs (floor 1) keep their
  // current top-down look, and every other room never reaches this
  // gate at all — the comic gate is Agora-only and the ground
  // floor is floor 0.
  _isAgora34() {
    return this._isComicAgora() && this.currentFloor === 0;
  }

  // Agora reskin: warm wood-plank floor with halftone dots and a thick
  // ink frame, painted inside the room polygon. Drawn once per floor
  // draw into the room graphics object (gfx.clear() removes it on the
  // next redraw, so there is no extra object to track or destroy).
  // Visual only — no zone, collision or geometry changes.
  _drawAgoraFloor() {
    const g = this.gfx;
    const boundary = this.roomBoundary;
    const points = boundary?.type === 'polygon' && Array.isArray(boundary.points) && boundary.points.length >= 3
      ? boundary.points
      : [
        { x: boundary.x, y: boundary.y },
        { x: boundary.x + boundary.w, y: boundary.y },
        { x: boundary.x + boundary.w, y: boundary.y + boundary.h },
        { x: boundary.x, y: boundary.y + boundary.h },
      ];
    const minX = Math.min(...points.map((p) => p.x));
    const maxX = Math.max(...points.map((p) => p.x));
    const minY = Math.min(...points.map((p) => p.y));
    const maxY = Math.max(...points.map((p) => p.y));

    // Warm wood floor.
    g.fillStyle(AGORA_FLOOR_WOOD, 1);
    g.beginPath();
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
    g.closePath();
    g.fillPath();

    // Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`): on
    // the ground floor the planks run DIAGONALLY, like the
    // reference image — the boards travel from the north-west
    // toward the south-east, which is what makes the floor read
    // as a dollhouse floor instead of a flat top-down plan. The
    // upstairs keeps the old horizontal planks (it is not in 3/4).
    // Diagonal seams: lines x - y = d, stepped so the
    // perpendicular spacing stays ~44px (44 * sqrt(2) ≈ 62).
    // Staggered joints run perpendicular to the planks (slope -1),
    // one short seam per plank row, both endpoints checked inside
    // the room so no joint ever crosses the boundary.
    if (this._isAgora34()) {
      g.lineStyle(2, AGORA_PLANK_SEAM, 0.55);
      const dMin = minX - maxY;
      const dMax = maxX - minY;
      let lineIndex = 0;
      for (let d = dMin; d <= dMax; d += 62, lineIndex++) {
        const segs = this._diagonalSegments(d, points);
        for (const [p, q] of segs) g.lineBetween(p.x, p.y, q.x, q.y);
        const offset = lineIndex % 2 === 0 ? 90 : 0;
        for (const [p, q] of segs) {
          for (let jx = p.x + offset; jx < q.x - 20; jx += 180) {
            const jy = jx - d;
            const ex = jx + 28;
            const ey = jy - 28;
            if (this._pointInPolygon(jx, jy, points) && this._pointInPolygon(ex, ey, points)) {
              g.lineBetween(jx, jy, ex, ey);
            }
          }
        }
      }
    } else {
      // Plank seams: horizontal scanline segments clipped to the polygon.
      g.lineStyle(2, AGORA_PLANK_SEAM, 0.55);
      let row = 0;
      for (let y = minY + 44; y < maxY; y += 44, row++) {
        for (const [x1, x2] of this._scanlineSegments(y, points)) {
          g.lineBetween(x1, y, x2, y);
        }
        // Staggered vertical joints, one short seam per plank row.
        const offset = row % 2 === 0 ? 90 : 0;
        for (let x = minX + offset; x < maxX; x += 180) {
          if (this._pointInPolygon(x, y + 2, points) && this._pointInPolygon(x, y + 42, points)) {
            g.lineBetween(x, y + 2, x, y + 42);
          }
        }
      }
    }

    // Halftone dots: sparse and faint so the floor stays readable —
    // players, litter and puzzle spots must stay clearly visible.
    g.fillStyle(AGORA_INK, 0.07);
    for (let y = minY + 18; y < maxY; y += 36) {
      for (let x = minX + 18; x < maxX; x += 36) {
        if (this._pointInPolygon(x, y, points)) g.fillCircle(x, y, 2);
      }
    }

    // Comic frame: thick ink boundary (the mask's green trim + cream
    // core strokes sit underneath and are covered by it).
    g.lineStyle(5, AGORA_INK, 1);
    g.beginPath();
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
    g.closePath();
    g.strokePath();
  }

  // Agora Real Walls v1 (`sq-agora-real-walls-v1`): the wall color
  // for this floor, read from the layout data — `floor.wallColor`
  // first, then the `wall` zone's color. Returns null when neither
  // is a finite color, in which case no wall fill is drawn.
  _getWallFillColor(floor) {
    if (Number.isFinite(floor?.wallColor)) return floor.wallColor;
    const wall = floor?.zones?.find((z) => z.type === 'wall');
    if (Number.isFinite(wall?.color)) return wall.color;
    return null;
  }

  // Agora Real Walls v1 (`sq-agora-real-walls-v1`): paint the north
  // and west walls for real. Geometry comes from the room
  // boundary's bounding box: the north wall is the strip above the
  // room's top edge (x minX..maxX, y 0..minY) and the west wall is
  // the strip left of the room's left edge (x 0..minX, y 0..maxY —
  // full height, so it covers the north-west corner and the two
  // walls meet cleanly). The south and east sides are never painted:
  // they stay dimmed by the outside mask, open, so you look into
  // the room. Each wall is the layout's wall color with a wood
  // wainscot along its base edge (where the wall meets the floor),
  // a dark rail above the wainscot, faint halftone dots on the
  // yellow, panel seams on the wainscot, and an ink outline where
  // the wall meets the floor plus a thin ink frame on the outer
  // edge. Drawn into the same ground graphics object as the floor
  // (DEPTH.GROUND + 1), after the outside mask, so the walls paint
  // over the dimmed outside region and sit below every player,
  // pet, furniture piece and zone — they can never cover or block
  // anything. Visual only: no zone, no solid, no interact.
  _drawAgoraWalls() {
    const g = this.gfx;
    const floor = this.layout?.floors?.[this.currentFloor];
    if (!floor || floor.outdoor) return;
    const wallColor = this._getWallFillColor(floor);
    if (wallColor === null) return;
    const boundary = this.roomBoundary;
    let minX;
    let maxX;
    let minY;
    let maxY;
    if (boundary?.type === 'polygon' && Array.isArray(boundary.points) && boundary.points.length >= 3) {
      const xs = boundary.points.map((p) => p.x);
      const ys = boundary.points.map((p) => p.y);
      minX = Math.min(...xs);
      maxX = Math.max(...xs);
      minY = Math.min(...ys);
      maxY = Math.max(...ys);
    } else if (boundary?.type === 'rect') {
      minX = boundary.x;
      maxX = boundary.x + boundary.w;
      minY = boundary.y;
      maxY = boundary.y + boundary.h;
    } else {
      return;
    }
    const band = AGORA_WALL_BAND;
    // Agora 3/4 Perspective v1.1 (`sq-agora-perspective-34-v1.1`):
    // the west wall is ANGLED — its top inner corner sits
    // AGORA_WEST_WALL_ANGLE px west of the room's west edge, so
    // the north wall extends west to that corner (westTopX) and
    // the two walls meet cleanly with no dimmed notch. When the
    // angle does not apply the walls fall back to the straight v1
    // strips (westTopX = minX).
    const westTopX = this._isAgora34() ? minX - AGORA_WEST_WALL_ANGLE : minX;

    // North wall: the strip above the room's top edge, extended
    // west to the angled west wall's top corner.
    if (minY > 0 && maxX > westTopX) {
      g.fillStyle(wallColor, 1);
      g.fillRect(westTopX, 0, maxX - westTopX, minY);
      // Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`):
      // the wall is a VERTICAL face now, not a flat strip — light
      // falls at the top (a lighter band, y 0..64) and the face
      // deepens low down, above the wainscot (a deeper band,
      // y 140..178). The posters and the portrait hang over these
      // bands (zones draw after the walls), and the halftone dots
      // below texture them. The light band runs west to the
      // angled corner so it stays continuous across it; the dark
      // band stays east of the room's west edge, so it never
      // paints a stray stripe across the west wall face.
      g.fillStyle(AGORA_WALL_LIGHT, 1);
      g.fillRect(westTopX, 0, maxX - westTopX, 64);
      g.fillStyle(AGORA_WALL_DARK, 1);
      g.fillRect(minX, minY - band - 38, maxX - minX, 38);
      // Faint halftone dots on the yellow, above the wainscot —
      // clipped to stay east of the angled west wall's diagonal,
      // so none land on the west wall face.
      g.fillStyle(AGORA_INK, 0.06);
      for (let y = 18; y < minY - band - 3; y += 36) {
        for (let x = westTopX + 18; x < maxX; x += 36) {
          if (y < minY && x < westWallInnerEdgeX(y, minX, AGORA_WEST_WALL_DIAG_END_Y) + 4) continue;
          g.fillCircle(x, y, 2);
        }
      }
      // Wood wainscot along the base edge, dark rail above it —
      // running west around the corner to the angled wall.
      g.fillStyle(AGORA_WALL_WAINSCOT, 1);
      g.fillRect(westTopX, minY - band, maxX - westTopX, band);
      g.fillStyle(AGORA_WALL_WAINSCOT_RAIL, 1);
      g.fillRect(westTopX, minY - band - 3, maxX - westTopX, 3);
      // Vertical panel seams on the wainscot.
      g.lineStyle(1.5, AGORA_INK, 0.25);
      for (let x = westTopX + 44; x < maxX; x += 44) {
        g.lineBetween(x, minY - band, x, minY);
      }
      // Ink outline where the wall meets the floor, ink frame on
      // the outer (top) edge.
      g.lineStyle(3, AGORA_INK, 1);
      g.lineBetween(westTopX, minY, maxX, minY);
      g.lineStyle(2, AGORA_INK, 1);
      g.lineBetween(westTopX, 0, maxX, 0);
    }

    // West wall: the strip left of the room's left edge, full
    // height (covers the north-west corner).
    if (minX > 0 && maxY > 0) {
      if (this._isAgora34()) {
        // Agora West Wall image panel v1 (`sq-agora-west-wall-image-v1`):
        // the wall is ANGLED, not a straight strip — its top
        // inner corner sits westTopX (minX - 24) and its inner
        // edge runs diagonally down to (minX, 360), then straight
        // south along minX. The face points southeast, toward the
        // viewer, like the reference image's west wall — but only
        // gently: the reference's own inner edge is ~4 degrees
        // from vertical, not the 15 degrees v2/v2.1 drew, which
        // forced the steep lean that made every drawn door read
        // wrong. The wainscot follows the diagonal (a parallelogram band
        // 22px wide, measured perpendicular to it) and then the
        // straight strip below y=360; the rail and the panel seams
        // follow it the same way. The door, window and monstera
        // below are painted over it by _drawAgoraWallItems.
        g.fillStyle(wallColor, 1);
        g.fillPoints(westWallFacePoints(minX, AGORA_WEST_WALL_DIAG_END_Y, maxY), true);
        // Light from above: a band across the top of the face,
        // its east end following the diagonal.
        g.fillStyle(AGORA_WALL_LIGHT, 1);
        g.fillPoints([
          { x: 0, y: 0 },
          { x: westTopX, y: 0 },
          { x: westWallInnerEdgeX(64, minX, AGORA_WEST_WALL_DIAG_END_Y), y: 64 },
          { x: 0, y: 64 },
        ], true);
        // Faint halftone dots on the yellow, clipped to stay west
        // of the diagonal (and of the straight wainscot below
        // y=360) so none land on the wainscot or the floor.
        g.fillStyle(AGORA_INK, 0.06);
        for (let y = 18; y < maxY; y += 36) {
          const limit = y < AGORA_WEST_WALL_DIAG_END_Y
            ? westWallInnerEdgeX(y, minX, AGORA_WEST_WALL_DIAG_END_Y) - 25
            : minX - band - 3;
          for (let x = 18; x < limit; x += 36) g.fillCircle(x, y, 2);
        }
        // Wainscot along the diagonal inner edge, then the
        // straight strip below y=360. The diagonal band is a
        // parallelogram: the diagonal offset west by the band
        // width, measured perpendicular to it.
        const diagDx = minX - westTopX;
        const diagDy = AGORA_WEST_WALL_DIAG_END_Y;
        const diagLen = Math.hypot(diagDx, diagDy);
        const perpX = (-diagDy / diagLen) * band;
        const perpY = (diagDx / diagLen) * band;
        g.fillStyle(AGORA_WALL_WAINSCOT, 1);
        g.fillPoints([
          { x: westTopX, y: 0 },
          { x: minX, y: AGORA_WEST_WALL_DIAG_END_Y },
          { x: minX + perpX, y: AGORA_WEST_WALL_DIAG_END_Y + perpY },
          { x: westTopX + perpX, y: perpY },
        ], true);
        g.fillRect(minX - band, AGORA_WEST_WALL_DIAG_END_Y, band, maxY - AGORA_WEST_WALL_DIAG_END_Y);
        // Dark rail just west of the wainscot: a line parallel to
        // the diagonal, then the straight strip below y=360.
        const railOff = band + 1.5;
        const railX = (-diagDy / diagLen) * railOff;
        const railY = (diagDx / diagLen) * railOff;
        g.lineStyle(3, AGORA_WALL_WAINSCOT_RAIL, 1);
        g.lineBetween(westTopX + railX, railY, minX + railX, AGORA_WEST_WALL_DIAG_END_Y + railY);
        g.fillStyle(AGORA_WALL_WAINSCOT_RAIL, 1);
        g.fillRect(minX - band - 3, AGORA_WEST_WALL_DIAG_END_Y, 3, maxY - AGORA_WEST_WALL_DIAG_END_Y);
        // Panel seams across the wainscot: short lines across
        // the diagonal band every ~44px along it, then horizontal
        // lines across the straight strip.
        g.lineStyle(1.5, AGORA_INK, 0.25);
        for (let d = 44; d < diagLen; d += 44) {
          const t = d / diagLen;
          const sx = westTopX + diagDx * t;
          const sy = diagDy * t;
          g.lineBetween(sx, sy, sx + perpX, sy + perpY);
        }
        for (let y = AGORA_WEST_WALL_DIAG_END_Y + 20; y < maxY; y += 44) {
          g.lineBetween(minX - band, y, minX, y);
        }
        // Ink outline: the diagonal inner edge, the straight
        // inner edge below it, the outer (left) edge and the top
        // edge — the wall meets the floor along the diagonal.
        g.lineStyle(3, AGORA_INK, 1);
        g.lineBetween(westTopX, 0, minX, AGORA_WEST_WALL_DIAG_END_Y);
        g.lineBetween(minX, AGORA_WEST_WALL_DIAG_END_Y, minX, maxY);
        g.lineStyle(2, AGORA_INK, 1);
        g.lineBetween(0, 0, 0, maxY);
        g.lineBetween(0, 0, westTopX, 0);
      } else {
        g.fillStyle(wallColor, 1);
        g.fillRect(0, 0, minX, maxY);
        // Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`):
        // the same light from above on the west face — a lighter
        // band across the top (y 0..64). The door, window and
        // monstera below are painted over it by _drawAgoraWallItems.
        g.fillStyle(AGORA_WALL_LIGHT, 1);
        g.fillRect(0, 0, minX, 64);
        // Faint halftone dots on the yellow, left of the wainscot.
        g.fillStyle(AGORA_INK, 0.06);
        for (let y = 18; y < maxY; y += 36) {
          for (let x = 18; x < minX - band - 3; x += 36) g.fillCircle(x, y, 2);
        }
        // Wood wainscot along the base edge, dark rail left of it.
        g.fillStyle(AGORA_WALL_WAINSCOT, 1);
        g.fillRect(minX - band, 0, band, maxY);
        g.fillStyle(AGORA_WALL_WAINSCOT_RAIL, 1);
        g.fillRect(minX - band - 3, 0, 3, maxY);
        // Horizontal panel seams on the wainscot.
        g.lineStyle(1.5, AGORA_INK, 0.25);
        for (let y = 44; y < maxY; y += 44) {
          g.lineBetween(minX - band, y, minX, y);
        }
        // Ink outline where the wall meets the floor, ink frame on
        // the outer (left) edge.
        g.lineStyle(3, AGORA_INK, 1);
        g.lineBetween(minX, 0, minX, maxY);
        g.lineStyle(2, AGORA_INK, 1);
        g.lineBetween(0, 0, 0, maxY);
      }
    }

    // Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`): the
    // walls cast a soft shadow onto the floor where they meet it —
    // a dark translucent strip just inside the north and west
    // edges of the room. That shadow is what sells the walls as
    // vertical faces standing on the floor, instead of flat strips
    // in the same plane as the boards. The strips sit under the
    // furniture (zones draw after the walls), so the bar paints
    // over the north strip's bottom few px and nothing else
    // touches either strip — the trash can starts at y 222, the
    // north-east plant at y 215, the stairs at x 215.
    g.fillStyle(AGORA_INK, 0.10);
    g.fillRect(minX, minY, maxX - minX, 14);
    g.fillRect(minX, minY, 14, maxY - minY);

    // Agora Shrink + Walls v1 (`sq-agora-shrink-walls-v1`): the
    // picture's wall content, painted ON the walls — the door with
    // its Christmas wreath and the window with plants on the sill
    // on the west wall, the hanging plant on the north wall. Drawn
    // last so they sit on top of the wall fill, dots and wainscot.
    // v2.1 (`sq-agora-perspective-34-v2.1`): the west door is a
    // real exit to the patio now — the walk-through zone in front
    // of it (layouts/agora.js) switches floors; the painted door
    // itself is still visual only, no solid.
    this._drawAgoraWallItems(g);
  }

  // Agora West Wall image panel v1 (`sq-agora-west-wall-image-v1`)
  // + Walls image v2 (`sq-agora-walls-image-v2`):
  // the door and window are the REFERENCE IMAGE now, not code
  // shapes. Four drawn versions failed live — v2.1's door still
  // read as an upright slab (screenshot `image-099ab043.png`)
  // because the reference door is nearly front-on (its inner
  // edge ~4 degrees from vertical) and 177x335 on screen, while
  // the code kept drawing a tall thin 60x260 slab on a 96px
  // (15-degree) diagonal. The panel (AGORA_WEST_WALL_PANEL) is
  // a crop of the illustration itself, uniformly scaled so the
  // painted door keeps the reference's 0.53 ratio, with the
  // trapezoid mask baked into its alpha. The image is placed
  // here, on the wall face, at the same depth as the wall
  // graphics — and tracked in _westWallImage so drawFloor
  // destroys it on redraw (images are not part of gfx.clear()).
  // The painted door is still the real exit to the patio; its
  // label is painted under its foot, as before. The monstera
  // below is unchanged.
  // v2 adds the NORTH wall panel (AGORA_NORTH_WALL_PANEL, in
  // agoraNorthWall.js): the AGORA sign, posters, hanging plant
  // and portrait are the reference image too now — the code
  // hanging plant below is suppressed on the ground floor, and
  // the code 'poster'/'portrait' zones are suppressed in their
  // own cases, so nothing doubles. The bar counter, Milo, the
  // '☕ AGORA COFFEE BAR' sign and the tree stay code-drawn:
  // the panel masks out the machine, Milo's head, the jukebox
  // arch and the tree top exactly where those sit.
  _drawAgoraWallItems(g) {
    // The image panel: the reference illustration's west wall
    // (window + door), drawn flat at its panel rect, ground
    // floor only. Guarded like the pond art: if the texture is
    // missing (or the scene has no image loader, as in unit
    // tests), the yellow wall fill underneath simply shows —
    // no crash, no blank wall.
    if (this._isAgora34()
      && this.scene?.textures?.exists?.(AGORA_WEST_WALL_IMAGE_KEY)
      && typeof this.scene?.add?.image === 'function') {
      this._westWallImage?.destroy?.();
      const panel = AGORA_WEST_WALL_PANEL;
      this._westWallImage = this.scene.add.image(panel.x + panel.w / 2, panel.y + panel.h / 2, AGORA_WEST_WALL_IMAGE_KEY)
        .setOrigin(0.5, 0.5)
        .setDisplaySize(panel.w, panel.h)
        .setDepth(DEPTH.GROUND + 1);
    }

    // The north wall panel (`sq-agora-walls-image-v2`): the
    // reference illustration's north wall (AGORA sign, posters,
    // hanging plant, portrait, guitar), drawn flat at its panel
    // rect, ground floor only, same depth as the west panel.
    // Same guard: missing texture, yellow wall fill shows.
    if (this._isAgora34()
      && this.scene?.textures?.exists?.(AGORA_NORTH_WALL_IMAGE_KEY)
      && typeof this.scene?.add?.image === 'function') {
      this._northWallImage?.destroy?.();
      const panel = AGORA_NORTH_WALL_PANEL;
      this._northWallImage = this.scene.add.image(panel.x + panel.w / 2, panel.y + panel.h / 2, AGORA_NORTH_WALL_IMAGE_KEY)
        .setOrigin(0.5, 0.5)
        .setDisplaySize(panel.w, panel.h)
        .setDepth(DEPTH.GROUND + 1);
    }

    // Agora 3/4 Perspective v2.1 (`sq-agora-perspective-34-v2.1`):
    // the west door is a real exit to the patio — its label is
    // painted here, under the painted door's foot on the wall,
    // because the generic 'door' floor drawing is skipped for
    // the exit zone (a lit rectangle on the floor would be a
    // second, fake door). The label sits on the wall face below
    // the painted door, clear of the door itself and of the
    // monstera.
    this._lbl(AGORA_WEST_DOOR_EXIT_LABEL.x, AGORA_WEST_DOOR_EXIT_LABEL.y, '🌿 Outside', { ...SIGN_STYLE, backgroundColor: undefined, color: '#2b2b33' }, 0.5, 0);

    // Monstera, scaled down to a moderate potted plant on the
    // floor below the window (pot x 138..168, y 520..544; leaves
    // rising to y ~425, below the door's bottom edge and the
    // window sill). All x < 178, clear of the wainscot, the
    // stairs (x >= 215) and the floor interior (x >= 200).
    const monstera = AGORA_WEST_MONSTERA;
    const potCx = monstera.pot.x + monstera.pot.w / 2;
    g.lineStyle(2, 0x15803d, 1);
    for (const leaf of monstera.leaves) {
      g.lineBetween(potCx, monstera.pot.y, leaf.cx, leaf.cy);
    }
    g.fillStyle(0x15803d, 1);
    for (const leaf of monstera.leaves) {
      g.fillEllipse(leaf.cx, leaf.cy, leaf.w, leaf.h);
    }
    g.fillStyle(0xd96c3f, 1);
    g.fillRect(monstera.pot.x, monstera.pot.y, monstera.pot.w, monstera.pot.h);
    g.lineStyle(2, AGORA_INK, 1);
    g.strokeRect(monstera.pot.x, monstera.pot.y, monstera.pot.w, monstera.pot.h);

    // Hanging plant, north wall (pot x 905..955, y 12..34, vines to y 80).
    // Walls image v2 (`sq-agora-walls-image-v2`): suppressed on the
    // ground floor — the plant is painted in the north panel now
    // (AGORA_NORTH_WALL_PAINTED.hangingPlant, game x 743..836,
    // y 0..142), and a code pot would double it. The layout zone
    // list is untouched; only this drawing is skipped.
    if (!this._isAgora34()) {
      g.fillStyle(0xd96c3f, 1);
      g.fillRect(905, 12, 50, 22);
      g.lineStyle(2, AGORA_INK, 1);
      g.strokeRect(905, 12, 50, 22);
      g.fillStyle(0x15803d, 1);
      g.fillCircle(915, 40, 7);
      g.fillCircle(930, 52, 8);
      g.fillCircle(945, 44, 7);
      g.fillCircle(922, 64, 7);
      g.fillCircle(940, 70, 8);
      g.fillCircle(952, 58, 6);
      g.lineStyle(1.5, 0x15803d, 1);
      g.lineBetween(915, 34, 915, 40);
      g.lineBetween(930, 34, 930, 52);
      g.lineBetween(945, 34, 945, 44);
    }
  }

  // Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`): the
  // floor planks run DIAGONALLY in the dollhouse view, like the
  // reference image — the boards travel from the north-west toward
  // the south-east, not in horizontal scanlines. A diagonal line
  // is x - y = d (slope +1 in screen space, down-right). This is
  // the same edge-crossing algorithm as _scanlineSegments, but
  // against the diagonal line instead of a horizontal one: for
  // each polygon edge whose endpoints sit on opposite sides of
  // the line, the crossing point is recorded; sorted by x and
  // paired, they are the segments of the line inside the room.
  // Pure geometry — no Phaser, no scene — so the tests drive it
  // through the recorded floor draw.
  _diagonalSegments(d, points) {
    const pts = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const fa = a.x - a.y - d;
      const fb = b.x - b.y - d;
      if ((fa <= 0 && fb > 0) || (fb <= 0 && fa > 0)) {
        const t = fa / (fa - fb);
        pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    pts.sort((p, q) => p.x - q.x);
    // A line through a polygon corner touches two edges at the
    // same point, so the corner is recorded twice — dedupe it, or
    // the pair becomes a zero-length segment (a point, painted as
    // a horizontal lineBetween of length 0).
    const deduped = [];
    for (const p of pts) {
      const prev = deduped[deduped.length - 1];
      if (!prev || Math.abs(prev.x - p.x) > 1e-6 || Math.abs(prev.y - p.y) > 1e-6) deduped.push(p);
    }
    const segs = [];
    for (let i = 0; i + 1 < deduped.length; i += 2) segs.push([deduped[i], deduped[i + 1]]);
    return segs;
  }

  // Horizontal scanline of y across a polygon → [[x1, x2], ...] segments.
  _scanlineSegments(y, points) {
    const xs = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
        xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
      }
    }
    xs.sort((p, q) => p - q);
    const segs = [];
    for (let i = 0; i + 1 < xs.length; i += 2) segs.push([xs[i], xs[i + 1]]);
    return segs;
  }

  // Ray-cast point-in-polygon test.
  _pointInPolygon(x, y, points) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const xi = points[i].x, yi = points[i].y;
      const xj = points[j].x, yj = points[j].y;
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  _drawOutsideRoomMask(worldW, worldH, carpetColor) {
    const g = this.gfx;
    const boundary = this.roomBoundary;
    const tuning = getBoundaryVisualTuning(this.scene);

    if (boundary.type === 'rect') {
      const x = boundary.x;
      const y = boundary.y;
      const w = boundary.w;
      const h = boundary.h;

      g.fillStyle(OUTSIDE_ROOM_COLOR, tuning.outsideAlpha);
      if (y > 0) g.fillRect(0, 0, worldW, y);
      if (x > 0) g.fillRect(0, y, x, h);
      if (x + w < worldW) g.fillRect(x + w, y, worldW - (x + w), h);
      if (y + h < worldH) g.fillRect(0, y + h, worldW, worldH - (y + h));

      this._drawRectBoundaryDressings(x, y, w, h, carpetColor);

      g.lineStyle(tuning.trimLine, ROOM_EDGE_TRIM, tuning.trimAlpha);
      g.strokeRect(x + 2, y + 2, w - 4, h - 4);
      g.lineStyle(tuning.coreLine, ROOM_EDGE_CORE, tuning.coreAlpha);
      g.strokeRect(x + 5, y + 5, w - 10, h - 10);
      return;
    }

    const points = boundary.points || [];
    if (points.length < 3) return;

    // Dim whole canvas first, then repaint room interior polygon with the carpet color.
    g.fillStyle(OUTSIDE_ROOM_COLOR, tuning.outsideAlpha);
    g.fillRect(0, 0, worldW, worldH);
    g.fillStyle(carpetColor, 1);
    g.beginPath();
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
    g.closePath();
    g.fillPath();

    this._drawPolygonBoundaryDressings(points);

    g.lineStyle(tuning.trimLine, ROOM_EDGE_TRIM, tuning.trimAlpha);
    g.beginPath();
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
    g.closePath();
    g.strokePath();

    g.lineStyle(tuning.coreLine, ROOM_EDGE_CORE, tuning.coreAlpha);
    g.beginPath();
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
    g.closePath();
    g.strokePath();
  }

  _applyInteriorWarmth() {
    const g = this.gfx;
    const boundary = this.roomBoundary;
    const floor = this.layout?.floors?.[this.currentFloor] || this.layout;
    const baseColor = Number.isFinite(floor?.carpet) ? floor.carpet : getInteriorWash(this.layout).fill;

    // Keep the room color consistent from a single source of truth:
    // the floor carpet color already sets the base room tone.
    g.fillStyle(baseColor, 1);
    if (boundary.type === 'rect') {
      g.fillRect(boundary.x, boundary.y, boundary.w, boundary.h);
      return;
    }

    const points = boundary.points || [];
    if (points.length < 3) return;

    g.beginPath();
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
    g.closePath();
    g.fillPath();
  }

  _drawRectBoundaryDressings(x, y, w, h, carpetColor) {
    const g = this.gfx;
    const shadowDepth = 34;
    const trimDepth = 18;

    g.fillStyle(ROOM_EDGE_SHADOW, 0.08);
    g.fillRect(x, y, w, shadowDepth);
    g.fillRect(x, y + h - shadowDepth, w, shadowDepth);
    g.fillRect(x, y, shadowDepth, h);
    g.fillRect(x + w - shadowDepth, y, shadowDepth, h);

    g.fillStyle(ROOM_EDGE_TRIM, 0.12);
    g.fillRect(x + 6, y + 6, w - 12, trimDepth);
    g.fillRect(x + 6, y + h - trimDepth - 6, w - 12, trimDepth);
    g.fillRect(x + 6, y + 6, trimDepth, h - 12);
    g.fillRect(x + w - trimDepth - 6, y + 6, trimDepth, h - 12);

    g.fillStyle(ROOM_INNER_SHADOW, 0.05);
    g.fillRect(x + trimDepth + 6, y + trimDepth + 6, Math.max(0, w - ((trimDepth + 6) * 2)), 18);
    g.fillRect(x + trimDepth + 6, y + h - trimDepth - 24, Math.max(0, w - ((trimDepth + 6) * 2)), 18);
    g.fillRect(x + trimDepth + 6, y + trimDepth + 6, 18, Math.max(0, h - ((trimDepth + 6) * 2)));
    g.fillRect(x + w - trimDepth - 24, y + trimDepth + 6, 18, Math.max(0, h - ((trimDepth + 6) * 2)));

    g.fillStyle(carpetColor, 0.12);
    g.fillRect(x + trimDepth + 12, y + trimDepth + 12, Math.max(0, w - ((trimDepth + 12) * 2)), Math.max(0, h - ((trimDepth + 12) * 2)));
  }

  _drawPolygonBoundaryDressings(points = []) {
    const g = this.gfx;
    if (points.length < 3) return;
    const tuning = getBoundaryVisualTuning(this.scene);
    g.lineStyle(tuning.polygonShadowLine, ROOM_EDGE_SHADOW, tuning.polygonShadowAlpha);
    g.beginPath();
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
    g.closePath();
    g.strokePath();

    g.lineStyle(tuning.polygonTrimLine, ROOM_EDGE_TRIM, tuning.polygonTrimAlpha);
    g.beginPath();
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
    g.closePath();
    g.strokePath();

    g.lineStyle(tuning.polygonInnerLine, ROOM_INNER_SHADOW, tuning.polygonInnerAlpha);
    g.beginPath();
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
    g.closePath();
    g.strokePath();

    g.lineStyle(tuning.polygonCoreLine, ROOM_EDGE_CORE, tuning.polygonCoreAlpha);
    g.beginPath();
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
    g.closePath();
    g.strokePath();
  }

  _drawMcDonaldsBranding(worldW, worldH) {
    const g = this.scene.add.graphics().setDepth(DEPTH.UI);
    const centerX = worldW - 180;
    const archBaseY = 120;
    const archRadius = 52;

    // Golden arches mark rendered as strokes so it reads as branding without heavy blocks.
    g.lineStyle(12, 0xffbc0d, 0.95);
    g.beginPath();
    g.arc(centerX - 34, archBaseY, archRadius, Math.PI, Math.PI * 2, false);
    g.strokePath();
    g.beginPath();
    g.arc(centerX + 34, archBaseY, archRadius, Math.PI, Math.PI * 2, false);
    g.strokePath();
    g.lineStyle(8, 0xd62828, 0.95);
    g.lineBetween(centerX - 78, archBaseY + 2, centerX + 78, archBaseY + 2);

    const titleY = Math.max(120, Math.min(worldH - 80, Math.round(worldH * 0.2) + 54));
    const banner = this.scene.add.text(centerX, titleY, "McDonald's", {
      fontSize: '16px',
      fontFamily: 'Courier New, monospace',
      fontStyle: 'bold',
      color: '#ffbc0d',
      stroke: '#7f1d1d',
      strokeThickness: 5,
      shadow: { offsetX: 1, offsetY: 1, color: '#3f0d0d', blur: 0, stroke: false, fill: true },
    }).setOrigin(0.5).setDepth(DEPTH.UI + 1);
    const subtitle = this.scene.add.text(centerX, titleY + 22, 'Golden Arches', {
      fontSize: '10px',
      fontFamily: 'Courier New, monospace',
      color: '#7f1d1d',
      stroke: '#ffefbf',
      strokeThickness: 2,
    }).setOrigin(0.5).setDepth(DEPTH.UI + 1);

    this.labels.push(g, banner, subtitle);
  }

  _drawMcDonaldsAmbient(worldW, worldH) {
    const g = this.gfx;

    // Front wall band and lower trim in brand red.
    g.fillStyle(0xd62828, 0.95);
    g.fillRect(0, 0, worldW, 116);
    g.fillStyle(0x7f1d1d, 0.8);
    g.fillRect(0, 112, worldW, 8);

    // Subtle aisle strip to separate booth banks.
    g.fillStyle(0xf6e7ba, 0.95);
    g.fillRect(Math.round(worldW * 0.5) - 36, 170, 72, worldH - 230);

    // Light checker texture so the floor does not feel flat.
    for (let y = 140; y < worldH; y += 48) {
      for (let x = 0; x < worldW; x += 48) {
        if (((x / 48) + (y / 48)) % 2 === 0) {
          g.fillStyle(0xfff4d6, 0.16);
          g.fillRect(x, y, 48, 48);
        }
      }
    }
  }


  _isZoneSolid(z) {
    if (!z || z.type === 'wall' || z.type === 'wall_polygon') return false;
    if (z.solid === false) return false;
    return Boolean(z.solid) || SOLID_ZONE_TYPES.has(z.type);
  }

  _computeBoundary(floor) {
    // Barnes & Noble Barrier Extension v1 (`sq-barnes-noble-barrier-v1`):
    // Barnes & Noble ONLY gets the extended boundary polygon — the
    // real footprint bulged southwest to include the Children's
    // shelves and the Check Out counter column (see bnBarrier.js).
    // Checked FIRST, before the wall_polygon / projected-footprint
    // / fallback paths, so it wins whatever footprint the room
    // would otherwise get (real OSM footprint or the radius
    // fallback ellipse). Every other room — including other
    // bookshops sharing the bookstore layout — gets null here and
    // keeps its standard boundary. The floor art follows the
    // boundary automatically: _drawOutsideRoomMask repaints the
    // roomBoundary interior with carpet, so the new area is on
    // carpet, not on void.
    const bnBoundary = getBnExtendedBoundary(this.scene?.roomId, this.scene?.roomName);
    if (Array.isArray(bnBoundary) && bnBoundary.length >= 3) {
      this.roomBoundary = { type: 'polygon', points: bnBoundary };
      const centroid = bnBoundary.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
      this._boundaryCentroid = { x: centroid.x / bnBoundary.length, y: centroid.y / bnBoundary.length };
      return;
    }

    const polygonWall = floor?.zones?.find((z) => z.type === 'wall_polygon' && Array.isArray(z.points) && z.points.length >= 3);
    if (polygonWall) {
      const points = polygonWall.points.map((p) => ({ x: Number(p.x), y: Number(p.y) }))
        .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
      if (points.length >= 3) {
        this.roomBoundary = { type: 'polygon', points };
        const centroid = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
        this._boundaryCentroid = { x: centroid.x / points.length, y: centroid.y / points.length };
        return;
      }
    }

    const wall = floor?.zones?.find((z) => z.type === 'wall');
    const w = wall?.w || this.layout?.width || 1600;
    const h = wall?.h || this.layout?.height || 900;

    const projectedShape = this._projectSceneRoomShape(this.scene?.roomShape, w, h);
    if (Array.isArray(projectedShape) && projectedShape.length >= 3 && projectedShape.every(isFinitePoint)) {
      this.roomBoundary = { type: 'polygon', points: projectedShape };
      const centroid = projectedShape.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
      this._boundaryCentroid = {
        x: centroid.x / projectedShape.length,
        y: centroid.y / projectedShape.length,
      };
      return;
    }

    // If the room has no explicit footprint/polygon, create a practical inset
    // beveled polygon so users still get a visible, intentional realm edge.
    const insetX = Math.max(72, Math.min(130, Math.floor(w * 0.24)));
    const insetY = Math.max(54, Math.min(100, Math.floor(h * 0.24)));
    const innerW = Math.max(320, w - insetX * 2);
    const innerH = Math.max(220, h - insetY * 2);
    const chamfer = Math.max(52, Math.min(108, Math.floor(Math.min(innerW, innerH) * 0.22)));
    const shoulder = Math.max(32, Math.min(72, Math.floor(Math.min(innerW, innerH) * 0.12)));
    const x = insetX;
    const y = insetY;
    const right = insetX + innerW;
    const bottom = insetY + innerH;
    const points = [
      { x: x + chamfer, y },
      { x: x + chamfer + shoulder, y: y + Math.floor(shoulder * 0.18) },
      { x: right - chamfer - shoulder, y: y + Math.floor(shoulder * 0.18) },
      { x: right - chamfer, y },
      { x: right - Math.floor(shoulder * 0.18), y: y + chamfer + shoulder },
      { x: right - Math.floor(shoulder * 0.18), y: bottom - chamfer - shoulder },
      { x: right - chamfer, y: bottom },
      { x: right - chamfer - shoulder, y: bottom - Math.floor(shoulder * 0.18) },
      { x: x + chamfer + shoulder, y: bottom - Math.floor(shoulder * 0.18) },
      { x: x + chamfer, y: bottom },
      { x: x + Math.floor(shoulder * 0.18), y: bottom - chamfer - shoulder },
      { x: x + Math.floor(shoulder * 0.18), y: y + chamfer + shoulder },
    ];
    this.roomBoundary = { type: 'polygon', points };
    this._boundaryCentroid = { x: x + innerW / 2, y: y + innerH / 2 };
  }

  _projectSceneRoomShape(roomShape, targetW, targetH) {
    if (!Array.isArray(roomShape) || roomShape.length < 3) return null;

    const pts = roomShape
      .map((p) => ({
        lat: Number(p?.lat ?? p?.y),
        lon: Number(p?.lon ?? p?.lng ?? p?.x),
      }))
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
    if (pts.length < 3) return null;

    const deduped = [];
    const epsilon = 1e-9;
    pts.forEach((point) => {
      const prev = deduped[deduped.length - 1];
      if (!prev || Math.abs(prev.lat - point.lat) > epsilon || Math.abs(prev.lon - point.lon) > epsilon) {
        deduped.push(point);
      }
    });
    if (deduped.length < 3) return null;

    const first = deduped[0];
    const last = deduped[deduped.length - 1];
    if (Math.abs(first.lat - last.lat) <= epsilon && Math.abs(first.lon - last.lon) <= epsilon) {
      deduped.pop();
    }
    if (deduped.length < 3) return null;

    const meanLat = deduped.reduce((sum, p) => sum + p.lat, 0) / deduped.length;
    const lonScale = Math.max(0.000001, Math.cos((meanLat * Math.PI) / 180));

    const minLon = Math.min(...deduped.map((p) => p.lon));
    const maxLon = Math.max(...deduped.map((p) => p.lon));
    const minLat = Math.min(...deduped.map((p) => p.lat));
    const maxLat = Math.max(...deduped.map((p) => p.lat));

    const spanLon = (maxLon - minLon) * lonScale;
    const spanLat = maxLat - minLat;
    if (spanLon <= 0 || spanLat <= 0) return null;

    const minSide = Math.max(320, Math.min(targetW, targetH));
    const pad = Math.max(40, Math.min(180, Math.round(minSide * 0.08)));
    const drawW = Math.max(120, targetW - pad * 2);
    const drawH = Math.max(120, targetH - pad * 2);
    const scale = Math.min(drawW / spanLon, drawH / spanLat);
    const ox = (targetW - spanLon * scale) / 2;
    const oy = (targetH - spanLat * scale) / 2;

    return deduped.map((p) => ({
      x: ox + ((p.lon - minLon) * lonScale) * scale,
      y: oy + (maxLat - p.lat) * scale,
    }));
  }

  _distancePointToSegment(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const apx = px - ax;
    const apy = py - ay;
    const abLenSq = abx * abx + aby * aby;
    if (abLenSq === 0) return Math.hypot(px - ax, py - ay);
    const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / abLenSq));
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    return Math.hypot(px - cx, py - cy);
  }

  _isPointInPolygon(x, y, points) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const xi = points[i].x;
      const yi = points[i].y;
      const xj = points[j].x;
      const yj = points[j].y;

      const intersects = ((yi > y) !== (yj > y)) &&
        (x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-9) + xi);
      if (intersects) inside = !inside;
    }
    return inside;
  }

  isPointInsideRoom(x, y, margin = 0) {
    const boundary = this.roomBoundary;
    if (boundary.type === 'rect') {
      return x >= boundary.x + margin &&
        x <= boundary.x + boundary.w - margin &&
        y >= boundary.y + margin &&
        y <= boundary.y + boundary.h - margin;
    }

    const points = boundary.points;
    if (!this._isPointInPolygon(x, y, points)) return false;
    if (margin <= 0) return true;

    let minDist = Infinity;
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      minDist = Math.min(minDist, this._distancePointToSegment(x, y, a.x, a.y, b.x, b.y));
    }
    return minDist >= margin;
  }

  clampPointToRoom(x, y, margin = 0) {
    if (this.isPointInsideRoom(x, y, margin)) return { x, y };

    const boundary = this.roomBoundary;
    if (boundary.type === 'rect') {
      return {
        x: Math.max(boundary.x + margin, Math.min(boundary.x + boundary.w - margin, x)),
        y: Math.max(boundary.y + margin, Math.min(boundary.y + boundary.h - margin, y)),
      };
    }

    const points = boundary.points;
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abLenSq = abx * abx + aby * aby;
      if (abLenSq === 0) continue;
      const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (y - a.y) * aby) / abLenSq));
      const px = a.x + abx * t;
      const py = a.y + aby * t;
      const d = Math.hypot(x - px, y - py);
      if (d < bestDist) {
        bestDist = d;
        best = { x: px, y: py };
      }
    }

    if (!best) return { ...this._boundaryCentroid };

    const tryNudgedCandidate = (dx, dy) => {
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) return null;
      const nx = dx / len;
      const ny = dy / len;
      const start = Math.max(2, margin + 2);
      for (let step = start; step >= 1; step -= 1) {
        const candidate = {
          x: best.x + nx * step,
          y: best.y + ny * step,
        };
        if (this.isPointInsideRoom(candidate.x, candidate.y, margin)) return candidate;
      }
      return null;
    };

    // If source point is outside, pushing beyond the nearest edge toward the
    // source->edge direction usually lands inside concave polygons reliably.
    const fromSource = tryNudgedCandidate(best.x - x, best.y - y);
    if (fromSource) return fromSource;

    const cx = this._boundaryCentroid.x - best.x;
    const cy = this._boundaryCentroid.y - best.y;
    const fromCentroid = tryNudgedCandidate(cx, cy);
    if (fromCentroid) return fromCentroid;

    if (this.isPointInsideRoom(best.x, best.y, 0)) return best;
    return { ...this._boundaryCentroid };
  }

  resolveSafeSpawnPoint(candidates = [], radius = 20) {
    const list = Array.isArray(candidates) ? candidates : [];
    const margins = [Math.max(10, radius + 4), Math.max(6, Math.floor(radius * 0.75)), 4, 0];

    for (const base of list) {
      if (!base || !Number.isFinite(base.x) || !Number.isFinite(base.y)) continue;
      for (const margin of margins) {
        const candidate = this.clampPointToRoom(base.x, base.y, margin);
        if (!candidate) continue;
        if (!this.isPointInsideRoom(candidate.x, candidate.y, 0)) continue;
        if (this.collidesWithSolid(candidate.x, candidate.y, radius)) continue;
        return candidate;
      }
    }

    const fallback = this.clampPointToRoom(this._boundaryCentroid.x, this._boundaryCentroid.y, 0);
    if (fallback && this.isPointInsideRoom(fallback.x, fallback.y, 0)) return fallback;
    return { ...this._boundaryCentroid };
  }

  /** Where this floor's notice board goes when the layout has no
   * `notice_board` zone (Notice Board everywhere v1,
   * `sq-notice-board-everywhere-v1`): near the entrance, else near
   * the spawn. Ground floor only — one board per room, by the
   * entrance. Returns { x, y, w, h, variant } or null when this
   * floor gets no board. */
  getNoticeBoardFallback() {
    if (this.currentFloor !== 0) return null;
    const floor = this.layout?.floors?.[this.currentFloor];
    if (!floor) return null;
    const entry = (floor.zones || []).find((z) => z.type === 'entry') || null;
    const spawn = this.layout?.spawnF1 || null;
    return resolveNoticeBoardSpot({
      entry,
      spawn,
      bounds: this.getBoundaryBounds(),
      isPark: isParkLayout(this.layout),
      isInside: (x, y) => this.isPointInsideRoom(x, y, 0),
    });
  }

  getBoundaryBounds() {
    const boundary = this.roomBoundary;
    if (boundary.type === 'rect') {
      return { x: boundary.x, y: boundary.y, w: boundary.w, h: boundary.h };
    }
    const xs = boundary.points.map((p) => p.x);
    const ys = boundary.points.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  isRectFullyInsideRoom(cx, cy, w, h, margin = 0) {
    const hw = (w || 0) / 2;
    const hh = (h || 0) / 2;
    return this.isPointInsideRoom(cx - hw, cy - hh, margin) &&
      this.isPointInsideRoom(cx + hw, cy - hh, margin) &&
      this.isPointInsideRoom(cx - hw, cy + hh, margin) &&
      this.isPointInsideRoom(cx + hw, cy + hh, margin);
  }

  _registerStaticSolid(z) {
    // Room boundary walls are enforced by boundary geometry checks, not obstacle collisions.
    if (z?.type === 'wall' || z?.type === 'wall_polygon') return;
    const w = Number(z?.w);
    const h = Number(z?.h);
    const x = Number(z?.x);
    const y = Number(z?.y);
    // sq-table-blocking-v1.1: cafe tables are WALK-THROUGH — they register
    // no solid box at all. 'cafe_table' is out of SOLID_ZONE_TYPES above,
    // so _isZoneSolid is false for them and this function is never even
    // called; and even a stray `solid: true` flag could not register a
    // box here, because the generic path below needs w/h and cafe tables
    // carry none (their size is the fixed drawn circle). The old v1
    // 24x24 pedestal branch is deleted, not left behind. The tables are
    // still drawn and still join interactZones (still clickable) — only
    // the solidity is gone.
    if (!Number.isFinite(w) || !Number.isFinite(h) || !Number.isFinite(x) || !Number.isFinite(y)) return;
    if (w <= 0 || h <= 0) return;
    // Trees are rendered bottom-anchored: the sprite's base (trunk foot) sits at
    // (x, y) and the canopy extends UP from there (origin 0.5, 1). A full
    // x,y,w,h box would block empty air below-right of the visible tree while
    // letting players walk through the canopy. Collide only with the trunk.
    const type = String(z?.type || '').toLowerCase();
    if (type === 'tree' || type === 'oak_tree') {
      const trunkW = Math.min(22, w);
      const trunkH = Math.min(30, h);
      this.staticSolidZones.push({
        left: x - trunkW / 2,
        top: y - trunkH,
        right: x + trunkW / 2,
        bottom: y,
      });
      return;
    }
    // Benches and lampposts are also bottom-anchored sprites (origin 0.5, 1),
    // so their solid box is centred on (x, y) and rises from the base.
    if (type === 'bench') {
      this.staticSolidZones.push({
        left: x - w / 2,
        top: y - h,
        right: x + w / 2,
        bottom: y,
      });
      return;
    }
    if (type === 'lamppost') {
      // Only the post itself blocks — a thin box at the base, not the whole
      // 108px-tall zone (the lamp head is above everyone's head).
      this.staticSolidZones.push({
        left: x - 15,
        top: y - 24,
        right: x + 15,
        bottom: y,
      });
      return;
    }
    this.staticSolidZones.push({
      left: x,
      top: y,
      right: x + w,
      bottom: y + h,
    });
  }

  setDynamicSolids(customZones = []) {
    this.dynamicSolidZones = (customZones || [])
      .map((z) => {
        // sq-prop-table-blocking-v1: placed brown tables are WALK-THROUGH.
        // A prop_table_round zone (catalog w:72, h:72) got a 72x72 box
        // centred on (x, y) — with the radius-16 player that's a 104x104
        // no-go zone, bigger than the 72x56 sprite itself (bottom-anchored,
        // so the box sticks out 36px below the sprite's base: invisible
        // wall the player bumps into — furnitureCatalog.js warns about
        // exactly this). The tables stay drawn (Prop sprites via
        // _renderSavedProps) and stay clickable (interactZones are set in
        // the draw loop below, separate from this path); only the solidity
        // is gone.
        if (isPropTableZone(z)) return null;
        const w = Number(z?.w || 0);
        const h = Number(z?.h || 0);
        const x = Number(z?.x);
        const y = Number(z?.y);
        if (!Number.isFinite(w) || !Number.isFinite(h) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
        if (w <= 0 || h <= 0) return null;
        return {
          left: x - w / 2,
          top: y - h / 2,
          right: x + w / 2,
          bottom: y + h / 2,
        };
      })
      .filter(Boolean);
    this._redrawDebugOverlay();
  }

  _allSolidZones() {
    return [...this.staticSolidZones, ...this.dynamicSolidZones];
  }

  _circleIntersectsRect(cx, cy, radius, rect) {
    const nearestX = Math.max(rect.left, Math.min(cx, rect.right));
    const nearestY = Math.max(rect.top, Math.min(cy, rect.bottom));
    const dx = cx - nearestX;
    const dy = cy - nearestY;
    return (dx * dx + dy * dy) < radius * radius;
  }

  collidesWithSolid(x, y, radius = 16) {
    return this._allSolidZones().some((rect) => this._circleIntersectsRect(x, y, radius, rect));
  }

  canPlaceRect(cx, cy, w, h, padding = 4) {
    const left = cx - w / 2 - padding;
    const right = cx + w / 2 + padding;
    const top = cy - h / 2 - padding;
    const bottom = cy + h / 2 + padding;
    return !this._allSolidZones().some((rect) =>
      left < rect.right && right > rect.left && top < rect.bottom && bottom > rect.top
    );
  }

  resolveAgainstSolids(prevX, prevY, nextX, nextY, radius = 16) {
    let x = nextX;
    let y = nextY;

    // If the player is already embedded in a solid (stale position, or the
    // layout changed under them), spiral out to the nearest free spot instead
    // of freezing them in place forever.
    if (this.collidesWithSolid(prevX, prevY, radius)) {
      const freed = this._nearestFreeSpot(prevX, prevY, radius);
      if (freed) return freed;
      return { x: prevX, y: prevY };
    }

    if (this.collidesWithSolid(x, y, radius)) {
      const dx = nextX - prevX;
      const dy = nextY - prevY;
      const steps = 5;
      let best = { x: prevX, y: prevY };
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const tx = prevX + dx * t;
        const ty = prevY + dy * t;
        if (!this.collidesWithSolid(tx, ty, radius)) {
          best = { x: tx, y: ty };
        } else {
          break;
        }
      }

      if (!this.collidesWithSolid(x, prevY, radius)) {
        y = prevY;
      } else if (!this.collidesWithSolid(prevX, y, radius)) {
        x = prevX;
      } else {
        x = best.x;
        y = best.y;
      }
    }

    return { x, y };
  }

  _nearestFreeSpot(x, y, radius = 16, maxR = 400, step = 12) {
    for (let r = step; r <= maxR; r += step) {
      const n = Math.max(8, Math.floor((2 * Math.PI * r) / step));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const tx = x + Math.cos(a) * r;
        const ty = y + Math.sin(a) * r;
        if (!this.collidesWithSolid(tx, ty, radius)) return { x: tx, y: ty };
      }
    }
    return null;
  }

  setCollisionDebug(enabled) {
    this.showCollisionDebug = Boolean(enabled);
    this.debugGfx.setVisible(this.showCollisionDebug || this.showFootprintDebug);
    this._redrawDebugOverlay();
  }

  setFootprintDebug(enabled) {
    this.showFootprintDebug = Boolean(enabled);
    this.debugGfx.setVisible(this.showCollisionDebug || this.showFootprintDebug);
    this._redrawDebugOverlay();
  }

  _redrawDebugOverlay() {
    if (!this.debugGfx) return;
    this.debugGfx.clear();
    this.debugLabels.forEach((label) => label?.destroy?.());
    this.debugLabels = [];

    if (!this.showCollisionDebug && !this.showFootprintDebug) return;

    const g = this.debugGfx;
    const b = this.roomBoundary;
    g.lineStyle(2, 0x22d3ee, 0.95);
    if (b.type === 'rect') {
      g.strokeRect(b.x, b.y, b.w, b.h);
    } else if (Array.isArray(b.points) && b.points.length >= 3) {
      g.beginPath();
      g.moveTo(b.points[0].x, b.points[0].y);
      for (let i = 1; i < b.points.length; i++) g.lineTo(b.points[i].x, b.points[i].y);
      g.closePath();
      g.strokePath();

      if (this.showFootprintDebug) {
        b.points.forEach((point, index) => {
          g.fillStyle(0xf59e0b, 0.95);
          g.fillCircle(point.x, point.y, 5);
          g.lineStyle(1, 0x111827, 0.9);
          g.strokeCircle(point.x, point.y, 5);
          const tag = this.scene.add.text(point.x + 8, point.y - 8, String(index + 1), {
            fontSize: '11px',
            fontFamily: 'Courier New, monospace',
            color: '#fbbf24',
            backgroundColor: '#0f172a',
            padding: { x: 2, y: 1 },
          }).setDepth(DEPTH.UI - 1);
          this.debugLabels.push(tag);
        });
      }
    }

    const drawRects = (rects, fill, stroke) => {
      rects.forEach((r) => {
        g.fillStyle(fill, 0.22);
        g.fillRect(r.left, r.top, r.right - r.left, r.bottom - r.top);
        g.lineStyle(1, stroke, 0.95);
        g.strokeRect(r.left, r.top, r.right - r.left, r.bottom - r.top);
      });
    };

    if (this.showCollisionDebug) {
      drawRects(this.staticSolidZones, 0xef4444, 0xfca5a5);
      drawRects(this.dynamicSolidZones, 0xf59e0b, 0xfde68a);
    }
  }

  // ── Per-zone renderer ──────────────────────────────────────────────────────────

  _draw(z) {
    const g = this.gfx;
    const s = this.scene;
    const { x, y, w = 0, h = 0 } = z;

    // Agora Practice Room v1 (`sq-practice-room-v1`): the room
    // IS the reference picture (placed in drawFloor) — NO zone
    // art is drawn here at all, or it would double the painted
    // bar, couches, tables, tree and signs. Zones exist only as
    // invisible registrations: the counter registers as an
    // interact zone (so E still buys coffee), doors with a
    // toFloor register as escalator zones (so the west door still
    // exits to the patio). Solids are registered by drawFloor's
    // loop, not here. Everything else (wall, boundary, entry,
    // furniture) is the picture — draw nothing, register nothing.
    if (this._isPracticeRoom() && this.currentFloor === 0) {
      if (z.type === 'counter' && z.interact) this.interactZones.push(z);
      if (z.toFloor !== undefined) this.escalatorZones.push({ x, y, w, h, toFloor: z.toFloor, type: z.type });
      return;
    }

    switch (z.type) {

      case 'wall':
        // When a polygon boundary is active, the boundary mask already draws
        // the correct perimeter. Skip the default rectangular wall stroke to
        // avoid making irregular outdoor rooms appear rectangular.
        if (this.roomBoundary?.type === 'polygon') break;
        g.lineStyle(5, C.WALL, 1);
        g.strokeRect(0, 0, w, h);
        break;

      case 'wall_polygon': {
        const points = Array.isArray(z.points) ? z.points : [];
        if (points.length < 3) break;
        g.lineStyle(5, this._isComicAgora() ? AGORA_INK : C.WALL, 1);
        g.beginPath();
        g.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
        g.closePath();
        g.strokePath();
        // Corner markers make irregular footprints easier to read in-game.
        g.fillStyle(C.WALL, 1);
        points.forEach((p) => g.fillCircle(p.x, p.y, 3));
        break;
      }

      case 'entry':
        // In polygon outdoor rooms, avoid rectangular entry mats that read as
        // box overlays against irregular footprint borders.
        if (!(this.roomBoundary?.type === 'polygon' && isParkLayout(this.layout))) {
          // Agora reskin (`sq-agora-reskin-v1`): warm cream mat, ink outline.
          const agora = this._isComicAgora();
          g.fillStyle(agora ? 0xfdf3d8 : C.ENTRY_MAT, 1);
          g.fillRect(x, y, w, h);
          g.lineStyle(agora ? 3 : 2, agora ? AGORA_INK : C.WALL, 1);
          g.strokeRect(x, y, w, h);
        }
        this._lbl(x + w / 2, y + h / 2, z.label, LABEL_STYLE, 0.5, 0.5);
        break;

      case 'shelf':
      case 'wall_shelf':
      case 'book_shelf':
        this._drawShelf(x, y, w, h, z.label);
        if (z.interact) this.interactZones.push(z);
        break;

      case 'jukebox':
        this._drawJukebox(x, y, w, h, z.label);
        if (z.interact) this.interactZones.push(z);
        break;

      case 'counter':
        if (this._isComicAgora()) {
          // Agora Bar Redesign v1 (`sq-agora-bar-redesign-v1`): the
          // bar from the user's close-up — white tile countertop,
          // orange base with a yellow front panel, and the counter
          // items in the picture's left-to-right order (espresso
          // machine at the west end). The zone itself is untouched
          // (same rect, label, solid, interact), so the drink
          // purchase, the 110px buy range and the bartender quest
          // all keep working; this is a look change only.
          // Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`):
          // the countertop band deepened from 22px to 30px so the
          // white tile surface reads as a surface in the dollhouse
          // view, and the items sit on it visibly from the front
          // (their base is BAR_ITEM_BASE_DY = 34 now). The front
          // panel moved down with it (y + 40) and the nameplate to
          // y + 51, so the panel stays centred on the orange base
          // below the deeper tile band.
          g.fillStyle(BAR_BASE, 1);
          g.fillRect(x, y, w, h);
          // White tile countertop band across the top, with a
          // grout grid (verticals + one horizontal).
          g.fillStyle(BAR_TILE, 1);
          g.fillRect(x + 4, y + 4, w - 8, 30);
          g.lineStyle(1, BAR_TILE_GROUT, 0.9);
          for (let tx = x + 34; tx < x + w - 8; tx += 30) g.lineBetween(tx, y + 4, tx, y + 34);
          g.lineBetween(x + 4, y + 19, x + w - 4, y + 19);
          // Yellow front panel, inset on the orange base, with a
          // darker orange trim along the bottom edge.
          g.fillStyle(BAR_PANEL, 1);
          g.fillRect(x + 70, y + 40, w - 140, 22);
          g.lineStyle(2, AGORA_INK, 1);
          g.strokeRect(x + 70, y + 40, w - 140, 22);
          g.fillStyle(BAR_TRIM, 1);
          g.fillRect(x, y + h - 6, w, 6);
          // The counter items, west to east, sitting on the tile
          // top (base on the countertop surface line, y + 34).
          for (const item of BAR_ITEMS) this._drawBarCounterItem(g, item, y + BAR_ITEM_BASE_DY);
          g.lineStyle(3, AGORA_INK, 1);
          g.strokeRect(x, y, w, h);
          // Nameplate on the yellow panel.
          this._lbl(x + w / 2, y + 51, z.label, LABEL_STYLE, 0.5, 0.5);
          if (z.interact) this.interactZones.push(z);
          break;
        }
        if (isMcDonaldsLayout(this.layout)) {
          g.fillStyle(0xd62828, 1);
          g.fillRect(x, y, w, h);
          g.fillStyle(0xffbc0d, 0.96);
          g.fillRect(x + 8, y + 8, Math.max(0, w - 16), Math.max(0, h - 16));
          g.lineStyle(2, 0x7f1d1d, 1);
          g.strokeRect(x, y, w, h);
          this._lbl(x + w / 2, y + h / 2, z.label, { ...LABEL_STYLE, color: '#7f1d1d', backgroundColor: undefined }, 0.5, 0.5);
          if (z.interact) this.interactZones.push(z);
          break;
        }
        g.fillStyle(C.COUNTER, 1);
        g.fillRect(x, y, w, h);
        g.lineStyle(2, C.WALL, 1);
        g.strokeRect(x, y, w, h);
        this._lbl(x + w / 2, y + h / 2, z.label, LABEL_STYLE, 0.5, 0.5);
        if (z.interact) this.interactZones.push(z);
        break;

      case 'bar_table':
      case 'book_table':
        if (isMcDonaldsLayout(this.layout)) {
          g.fillStyle(0xd62828, 1);
          g.fillRect(x, y, w, h);
          g.fillStyle(0xffbc0d, 0.95);
          g.fillRect(x + 7, y + 7, Math.max(0, w - 14), Math.max(0, h - 14));
          g.lineStyle(2, 0x7f1d1d, 1);
          g.strokeRect(x, y, w, h);
          for (let stripe = x + 12; stripe < x + w - 8; stripe += 18) {
            g.fillStyle(0xd62828, 0.45);
            g.fillRect(stripe, y + 10, 8, Math.max(0, h - 20));
          }
          if (z.interact) this.interactZones.push(z);
          break;
        }
        g.fillStyle(C.TABLE_WOOD, 1);
        g.fillRect(x, y, w, h);
        g.lineStyle(2, C.WALL, 1);
        g.strokeRect(x, y, w, h);
        // Show coloured book rects on table surface
        SPINES.slice(0, Math.min(5, Math.floor(w / 36))).forEach((col, i) => {
          g.fillStyle(col, 0.85);
          g.fillRect(x + 8 + i * Math.floor((w - 16) / 5), y + 8, Math.floor((w - 16) / 5) - 4, h - 16);
        });
        this._lbl(x + w / 2, y - 12, z.label, LABEL_STYLE, 0.5, 1);
        if (z.interact) this.interactZones.push(z);
        break;

      case 'magazine_rack':
        g.fillStyle(C.MAGAZINE, 1);
        g.fillRect(x, y, w, h);
        g.lineStyle(2, C.WALL, 1);
        g.strokeRect(x, y, w, h);
        // Horizontal magazine rows
        for (let my = y + 10; my < y + h - 20; my += 22) {
          g.fillStyle(SPINES[(Math.floor((my - y) / 22)) % SPINES.length], 0.8);
          g.fillRect(x + 4, my, w - 8, 16);
        }
        this._lbl(x + w / 2, y - 12, z.label, LABEL_STYLE, 0.5, 1);
        if (z.interact) this.interactZones.push(z);
        break;

      case 'cafe_zone':
        g.fillStyle(C.STARBUCKS, 0.12);
        g.fillRect(x, y, w, h);
        g.lineStyle(2, C.STARBUCKS, 0.9);
        g.strokeRect(x, y, w, h);
        this._lbl(x + w / 2, y + 8, '☕ ' + z.label, { ...SIGN_STYLE, backgroundColor: undefined, color: C.STARBUCKS.toString() }, 0.5, 0);
        break;

      case 'cafe_counter':
        g.fillStyle(C.STARBUCKS, 1);
        g.fillRect(x, y, w, h);
        g.lineStyle(2, C.WALL, 1);
        g.strokeRect(x, y, w, h);
        this._lbl(x + w / 2, y + h / 2, z.label, { ...LABEL_STYLE, color: '#faf0d7', backgroundColor: undefined }, 0.5, 0.5);
        if (z.interact) this.interactZones.push(z);
        break;

      case 'cafe_table': {
        // 60px across — a cafe table for 2-4, about twice an avatar's width.
        // Was r=22 (44px): smaller than a person is wide.
        const r = 30;
        // Agora reskin (`sq-agora-reskin-v1`): warm wood top, ink ring.
        const agora = this._isComicAgora();
        // Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`):
        // on the ground floor the table is a pedestal table in
        // the dollhouse view, not a flat circle seen from above:
        // an elliptical top (seen at an angle), a stem and a round
        // base below it, all inside the old r=30 footprint so the
        // zone point, the interact area and the under-table puzzle
        // spots do not move. The upstairs and patio tables keep
        // the flat circle.
        // Furniture Human Scale v1
        // (`sq-furniture-human-scale-v1`): the top grows from
        // 60x38 to 84x46 and the stem/base grow with it, so the
        // table reads as a table for a human sitting at it (the
        // chair-sit figure is 50px wide; the old 60px top was
        // barely wider than she is). The zone point does not
        // move — only the painted size does — so the interact
        // area and the under-table puzzle spots stay put. The
        // layout moved Table 1 east and Table 3 north so the
        // bigger tops clear the bigger couches and the patio
        // door; see layouts/agora.js.
        if (agora && this._isAgora34()) {
          g.fillStyle(0x6b4423, 1);
          g.fillRect(x - 3, y + 10, 6, 18);
          g.lineStyle(1, AGORA_INK, 1);
          g.strokeRect(x - 3, y + 10, 6, 18);
          g.fillStyle(0x6b4423, 1);
          g.fillEllipse(x, y + 30, 36, 12);
          g.lineStyle(1.5, AGORA_INK, 1);
          g.strokeEllipse(x, y + 30, 36, 12);
          g.fillStyle(0xd9a05b, 1);
          g.fillEllipse(x, y - 8, 84, 46);
          g.lineStyle(3, AGORA_INK, 1);
          g.strokeEllipse(x, y - 8, 84, 46);
          g.lineStyle(1.5, AGORA_INK, 0.5);
          g.strokeEllipse(x, y - 8, 56, 30);
          if (z.interact) this.interactZones.push(z);
          break;
        }
        g.fillStyle(agora ? 0xd9a05b : 0x4a3728, 1);
        g.fillCircle(x, y, r);
        g.lineStyle(agora ? 3 : 1.5, agora ? AGORA_INK : C.WALL, 1);
        g.strokeCircle(x, y, r);
        if (agora) {
          g.lineStyle(1.5, AGORA_INK, 0.5);
          g.strokeCircle(x, y, r - 9);
        }
        // Tables with interact:true join interactZones so the group
        // puzzle can resolve its under-table pieces to real tables.
        if (z.interact) this.interactZones.push(z);
        break;
      }

      case 'plant': {
        // Potted plant: terracotta pot + green foliage. Small solid
        // footprint — z.x/z.y are the top-left corner.
        // Agora reskin (`sq-agora-reskin-v1`): warmer pot, brighter
        // foliage, ink outlines.
        const agora = this._isComicAgora();
        g.fillStyle(agora ? 0xc65d3a : 0xb45309, 1);
        g.fillRect(x + 6, y + h - 16, w - 12, 14);
        g.fillStyle(agora ? 0x3fae5a : 0x228b22, 1);
        g.fillCircle(x + w / 2, y + h * 0.32, Math.min(w, h) * 0.32);
        g.fillStyle(agora ? 0x2f9e4f : 0x2e9e4f, 1);
        g.fillCircle(x + w * 0.3, y + h * 0.45, Math.min(w, h) * 0.24);
        g.fillCircle(x + w * 0.7, y + h * 0.45, Math.min(w, h) * 0.24);
        if (agora) {
          g.lineStyle(2, AGORA_INK, 0.9);
          g.strokeCircle(x + w / 2, y + h * 0.32, Math.min(w, h) * 0.32);
          g.strokeCircle(x + w * 0.3, y + h * 0.45, Math.min(w, h) * 0.24);
          g.strokeCircle(x + w * 0.7, y + h * 0.45, Math.min(w, h) * 0.24);
        }
        g.lineStyle(agora ? 3 : 1.5, agora ? AGORA_INK : C.WALL, 1);
        g.strokeRect(x + 6, y + h - 16, w - 12, 14);
        if (z.interact) this.interactZones.push(z);
        break;
      }

      case 'rug': {
        // Flat rug — walkable, never solid (solid:false on the zone).
        // Agora reskin (`sq-agora-reskin-v1`): terracotta rug, cream
        // inner border, ink outline.
        const agora = this._isComicAgora();
        g.fillStyle(agora ? 0xd96c3f : 0x9b2c2c, 1);
        g.fillRoundedRect(x, y, w, h, 10);
        g.lineStyle(agora ? 3 : 2, agora ? AGORA_INK : 0xd9a441, 1);
        g.strokeRoundedRect(x, y, w, h, 10);
        g.lineStyle(agora ? 1.5 : 1, agora ? 0xfdf3d8 : 0xd9a441, agora ? 0.9 : 0.7);
        g.strokeRoundedRect(x + 10, y + 10, w - 20, h - 20, 6);
        // Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`):
        // on the ground floor the rug carries the reference
        // image's patterned centre — a cream diamond medallion
        // with a filled diamond at its heart and small diamonds
        // at the four corners. A rug is flat on the floor in any
        // view, so this is a pattern change only, inside the rug
        // rect; the upstairs rug keeps the plain border.
        if (agora && this._isAgora34()) {
          const cx = x + w / 2;
          const cy = y + h / 2;
          const diamond = (dx, dy, s) => {
            g.lineStyle(1.5, 0xfdf3d8, 0.9);
            g.beginPath();
            g.moveTo(dx, dy - s);
            g.lineTo(dx + s, dy);
            g.lineTo(dx, dy + s);
            g.lineTo(dx - s, dy);
            g.closePath();
            g.strokePath();
          };
          diamond(cx, cy, 40);
          g.fillStyle(0xfdf3d8, 0.9);
          g.beginPath();
          g.moveTo(cx, cy - 8);
          g.lineTo(cx + 8, cy);
          g.lineTo(cx, cy + 8);
          g.lineTo(cx - 8, cy);
          g.closePath();
          g.fillPath();
          diamond(x + 30, y + 30, 10);
          diamond(x + w - 30, y + 30, 10);
          diamond(x + 30, y + h - 30, 10);
          diamond(x + w - 30, y + h - 30, 10);
        }
        if (z.interact) this.interactZones.push(z);
        break;
      }

      case 'portrait': {
        // Walls image v2 (`sq-agora-walls-image-v2`): on the Agora
        // ground floor the portrait is painted in the north panel
        // (AGORA_NORTH_WALL_PAINTED.portrait) — a code frame would
        // double it. The layout zone stays (tests assert the zone
        // list); only this drawing is skipped. Upstairs keeps it.
        if (this._isAgora34()) break;
        // Framed portrait hanging on a wall: dark frame, warm canvas,
        // a sun and a simple hill. Not solid — it hangs above the floor.
        // Agora reskin (`sq-agora-reskin-v1`): darker frame, warmer
        // canvas, ink outline.
        const agora = this._isComicAgora();
        g.fillStyle(agora ? 0x4a2f1d : 0x3b2f1d, 1);
        g.fillRect(x, y, w, h);
        g.fillStyle(agora ? 0xfbe3ae : 0xf6d8a0, 1);
        g.fillRect(x + 6, y + 6, w - 12, h - 12);
        g.fillStyle(0xfbbf24, 1);
        g.fillCircle(x + w * 0.72, y + h * 0.3, Math.min(w, h) * 0.12);
        g.fillStyle(0x5b8c5a, 1);
        g.beginPath();
        g.moveTo(x + 6, y + h - 6);
        g.lineTo(x + w * 0.45, y + h * 0.45);
        g.lineTo(x + w - 6, y + h - 6);
        g.closePath();
        g.fillPath();
        g.lineStyle(agora ? 3 : 2, agora ? AGORA_INK : C.WALL, 1);
        g.strokeRect(x, y, w, h);
        if (z.label) this._lbl(x + w / 2, y + h + 4, z.label, LABEL_STYLE, 0.5, 0);
        if (z.interact) this.interactZones.push(z);
        break;
      }

      case 'notice_board': {
        // Cork notice board (Notice Board v1): dark wood frame, tan
        // cork, a few mini flyers pinned on with coloured pins. Not
        // solid — it hangs above the floor. `variant: 'post'` (parks)
        // is the same board on two wooden posts by the entrance
        // instead of a wall board.
        // Agora reskin (`sq-agora-reskin-v1`): warmer frame + cork,
        // ink outline. Post boards (parks) keep the original posts.
        const agora = this._isComicAgora();
        if (z.variant === 'post') {
          g.fillStyle(0x5b3a1e, 1);
          g.fillRect(x + 14, y + h, 10, 46);
          g.fillRect(x + w - 24, y + h, 10, 46);
        }
        g.fillStyle(agora ? 0x7a4a28 : 0x5b3a1e, 1);
        g.fillRect(x - 4, y - 4, w + 8, h + 8);
        g.fillStyle(agora ? 0xfbe3ae : 0xd9a441, 1);
        g.fillRect(x, y, w, h);
        // Mini pinned flyers (decoration only — the real list lives
        // in the DOM panel; the count here never pretends to match).
        const mini = [
          { mx: x + 14, my: y + 10, mw: 34, mh: 22, pin: 0xef4444 },
          { mx: x + w / 2 - 14, my: y + 8, mw: 28, mh: 26, pin: 0x3b82f6 },
          { mx: x + w - 52, my: y + 12, mw: 36, mh: 20, pin: 0x22c55e },
        ];
        for (const m of mini) {
          g.fillStyle(0xfffdf5, 1);
          g.fillRect(m.mx, m.my, m.mw, m.mh);
          g.lineStyle(1, 0x94a3b8, 0.7);
          g.lineBetween(m.mx + 4, m.my + 7, m.mx + m.mw - 4, m.my + 7);
          g.lineBetween(m.mx + 4, m.my + 13, m.mx + m.mw - 4, m.my + 13);
          g.fillStyle(m.pin, 1);
          g.fillCircle(m.mx + m.mw / 2, m.my, 3);
        }
        g.lineStyle(agora ? 3 : 2, agora ? AGORA_INK : C.WALL, 1);
        g.strokeRect(x - 4, y - 4, w + 8, h + 8);
        // The label sits below the posts on a post board, below the
        // frame on a wall board.
        if (z.label) this._lbl(x + w / 2, y + h + (z.variant === 'post' ? 52 : 14), z.label, LABEL_STYLE, 0.5, 0);
        if (z.interact) this.interactZones.push(z);
        break;
      }

      case 'trash_can': {
        // Small trash can: grey cylinder with a darker lid. The group
        // puzzle's piece 5 hides here (PuzzleQuest.js resolves it from
        // this zone by type / label).
        // Agora reskin (`sq-agora-reskin-v1`): warm grey, ink outline.
        const agora = this._isComicAgora();
        g.fillStyle(agora ? 0x8a7f72 : 0x6b7280, 1);
        g.fillRoundedRect(x, y + 6, w, h - 6, 4);
        g.fillStyle(agora ? 0x5d5347 : 0x4b5563, 1);
        g.fillRoundedRect(x - 2, y, w + 4, 10, 4);
        g.lineStyle(agora ? 3 : 1.5, agora ? AGORA_INK : C.WALL, 1);
        g.strokeRoundedRect(x, y + 6, w, h - 6, 4);
        if (z.label) this._lbl(x + w / 2, y - 8, z.label, LABEL_STYLE, 0.5, 1);
        if (z.interact) this.interactZones.push(z);
        break;
      }

      case 'storage_chest': {
        // Storage chest (Your Place v1, `sq-your-place-v1`): a wooden
        // chest with a curved lid, iron bands, and a gold latch. The
        // HomeStorageSystem resolves it from this zone by type /
        // label — walk up and press E, or click it, to open storage.
        g.fillStyle(0x8b5a2b, 1);
        g.fillRoundedRect(x, y + h * 0.35, w, h * 0.65, 4);
        g.fillStyle(0x6b4423, 1);
        g.fillRoundedRect(x, y + h * 0.1, w, h * 0.35, { tl: 10, tr: 10, bl: 0, br: 0 });
        g.fillStyle(0x4b5563, 1);
        g.fillRect(x + 8, y + h * 0.1, 6, h - h * 0.1 - 4);
        g.fillRect(x + w - 14, y + h * 0.1, 6, h - h * 0.1 - 4);
        g.fillStyle(0xf59e0b, 1);
        g.fillRect(x + w / 2 - 7, y + h * 0.32, 14, 12);
        g.lineStyle(1.5, C.WALL, 1);
        g.strokeRoundedRect(x, y + h * 0.35, w, h * 0.65, 4);
        if (z.label) this._lbl(x + w / 2, y - 8, z.label, LABEL_STYLE, 0.5, 1);
        if (z.interact) this.interactZones.push(z);
        break;
      }

      case 'toy_display':
        g.fillStyle(C.TOY_DISPLAY, 1);
        g.fillRect(x, y, w, h);
        g.lineStyle(2, C.WALL, 1);
        g.strokeRect(x, y, w, h);
        // Bright star deco
        g.fillStyle(0xffffff, 0.5);
        g.fillCircle(x + w / 2, y + h / 2, Math.min(w, h) * 0.2);
        this._lbl(x + w / 2, y - 12, z.label, LABEL_STYLE, 0.5, 1);
        if (z.interact) this.interactZones.push(z);
        break;

      case 'cd_rack':
        g.fillStyle(C.CD_RACK, 1);
        g.fillRect(x, y, w, h);
        g.lineStyle(2, C.WALL, 1);
        g.strokeRect(x, y, w, h);
        // CD slot lines
        for (let cy = y + 14; cy < y + h - 14; cy += 18) {
          g.lineStyle(1, 0xffffff, 0.4);
          g.lineBetween(x + 4, cy, x + w - 4, cy);
        }
        this._lbl(x + w / 2, y - 12, z.label, LABEL_STYLE, 0.5, 1);
        if (z.interact) this.interactZones.push(z);
        break;

      case 'bathroom':
        g.fillStyle(C.BATHROOM, 1);
        g.fillRect(x, y, w, h);
        g.lineStyle(2, C.WALL, 1);
        g.strokeRect(x, y, w, h);
        // Stall dividers
        g.lineStyle(1.5, 0xb0c4ce, 0.8);
        g.lineBetween(x + w / 2, y, x + w / 2, y + h);
        this._lbl(x + w / 2, y + h / 2, z.label, LABEL_STYLE, 0.5, 0.5);
        if (z.interact) this.interactZones.push(z);
        break;

      case 'planter_border':
        g.fillStyle(0x14532d, 1);
        g.fillRoundedRect(x, y, w, h, Math.min(14, Math.floor(Math.min(w, h) / 2)));
        g.lineStyle(2, 0x052e16, 1);
        g.strokeRoundedRect(x, y, w, h, Math.min(14, Math.floor(Math.min(w, h) / 2)));
        for (let px = x + 18; px < x + w - 8; px += 28) {
          g.fillStyle(0x22c55e, 0.95);
          g.fillCircle(px, y + h / 2, Math.max(7, Math.min(15, h * 0.28)));
        }
        if (z.label) this._lbl(x + w / 2, y - 10, z.label, LABEL_STYLE, 0.5, 1);
        break;

      case 'seating':
        g.fillStyle(C.SEATING, 0.35);
        g.fillRect(x, y, w, h);
        g.lineStyle(1, C.WALL, 0.4);
        g.strokeRect(x, y, w, h);
        this._lbl(x + w / 2, y + 8, z.label, LABEL_STYLE, 0.5, 0);
        break;

      case 'table':
        g.fillStyle(C.TABLE_WOOD, 1);
        g.fillRect(x, y, w, h);
        g.lineStyle(1.5, C.WALL, 1);
        g.strokeRect(x, y, w, h);
        this._lbl(x + w / 2, y - 10, z.label || 'Table', LABEL_STYLE, 0.5, 1);
        if (z.interact) this.interactZones.push(z);
        break;

      case 'chair':
        g.fillStyle(C.SEATING, 1);
        g.fillRect(x, y, w, h);
        g.lineStyle(1, C.WALL, 1);
        g.strokeRect(x, y, w, h);
        g.fillStyle(C.WALL, 0.45);
        g.fillRect(x + Math.floor(w * 0.2), y + Math.floor(h * 0.15), Math.floor(w * 0.6), Math.floor(h * 0.22));
        break;

      case 'stairwell':
      case 'stairs':
        g.fillStyle(C.ESCALATOR, 1);
        g.fillRect(x, y, w, h);
        g.lineStyle(1.5, C.ESCALATOR_STRIPE, 1);
        for (let step = 0; step <= 7; step++) {
          const sy = y + (h / 7) * step;
          g.lineBetween(x, sy, x + w, sy);
        }
        g.lineStyle(2, C.WALL, 1);
        g.strokeRect(x, y, w, h);
        this._lbl(x + w / 2, y + h / 2, z.label || 'Stairs', { ...SIGN_STYLE, backgroundColor: undefined, color: '#2b2b33' }, 0.5, 0.5);
        if (z.toFloor !== undefined) this.escalatorZones.push({ x, y, w, h, toFloor: z.toFloor, type: z.type });
        break;

      case 'door': {
        // Agora & Lola's new areas v1 (`sq-agora-lola-areas-v1`): a
        // doorway between areas of the same room (Agora patio,
        // Lola's beer garden). Walk-through, like stairs: when it
        // carries a toFloor, stepping on it switches floors (the
        // scene's escalator check + _switchFloor). Drawn as a warm
        // lit opening with a frame and a label.
        // Agora 3/4 Perspective v2.1 (`sq-agora-perspective-34-v2.1`):
        // the WEST door exit (`westDoorExit`) is the exception: its
        // painted door already stands on the west wall — drawing
        // the lit gold rectangle + label here would put a SECOND,
        // fake door on the floor in front of it. So for that zone
        // only the escalator registration happens (the switch to
        // the patio still works exactly like the south door's);
        // its '🌿 Outside' label is painted under the door on the
        // wall instead, in _drawAgoraWallItems.
        if (!z.westDoorExit) {
          g.fillStyle(0x3f2d1e, 1);
          g.fillRect(x, y, w, h);
          g.fillStyle(0xfbbf24, 0.9);
          g.fillRect(x + 6, y + 6, w - 12, h - 12);
          g.lineStyle(2, C.WALL, 1);
          g.strokeRect(x, y, w, h);
          this._lbl(x + w / 2, y + h / 2, z.label || 'Door', { ...SIGN_STYLE, backgroundColor: undefined, color: '#2b2b33' }, 0.5, 0.5);
        }
        if (z.toFloor !== undefined) this.escalatorZones.push({ x, y, w, h, toFloor: z.toFloor, type: z.type });
        break;
      }

      case 'atrium':
      case 'void':
        g.fillStyle(OUTSIDE_ROOM_COLOR, 0.12);
        g.fillRect(x, y, w, h);
        g.lineStyle(1, ROOM_EDGE_TRIM, 0.35);
        g.strokeRect(x, y, w, h);
        if (z.label) this._lbl(x + w / 2, y + h / 2, z.label, LABEL_STYLE, 0.5, 0.5);
        break;

      case 'couch': {
        if (isMcDonaldsLayout(this.layout)) {
          const cw = 140, ch = 50;
          g.fillStyle(0xd62828, 1);
          g.fillRect(x, y, cw, ch);
          g.fillStyle(0xffbc0d, 0.2);
          g.fillRect(x + 8, y + 8, cw - 16, ch - 16);
          g.lineStyle(1.5, 0x7f1d1d, 1);
          g.strokeRect(x, y, cw, ch);
          g.lineStyle(1, 0x7f1d1d, 0.6);
          g.lineBetween(x + cw / 2, y, x + cw / 2, y + ch);
          break;
        }
        // Couches honour the zone's own size; zones without one (the old
        // hand-written layouts) keep the classic 140x50 two-seater. Was a
        // hardcoded 140x50 for every couch — which made the cafe "chairs"
        // (couch zones placed around tables) render as 140px sofa slabs.
        const cw = z.w || 140, ch = z.h || 50;
        // Agora reskin (`sq-agora-reskin-v1` + `sq-agora-graphic-novel-v1`):
        // warm comic couches, alternating teal / mustard so the two
        // sofas read as a pair (sampled from the reference image).
        // `_agoraCouchIndex` is reset each comic floor draw.
        const agora = this._isComicAgora();
        const couchIndex = this._agoraCouchIndex % 2;
        const couchFill = agora
          ? [AGORA_COUCH_TEAL, AGORA_COUCH_MUSTARD][couchIndex]
          : C.COUCH;
        if (agora) this._agoraCouchIndex += 1;
        // Agora 3/4 Perspective v1 (`sq-agora-perspective-34-v1`):
        // on the ground floor the couch is a dollhouse couch, not
        // a flat slab: the seat top (the upper 40px) and a front
        // face below it (the lower 20px, a darker shade of the
        // couch colour, with a baseboard line), all inside the
        // zone rect so the solid footprint and the walkways do not
        // move. The cushion division runs down the seat only. The
        // upstairs couches keep the flat slab.
        if (agora && this._isAgora34()) {
          const couchFront = [AGORA_COUCH_TEAL_DARK, AGORA_COUCH_MUSTARD_DARK][couchIndex];
          const frontH = 20;
          g.fillStyle(couchFill, 1);
          g.fillRect(x, y, cw, ch - frontH);
          g.fillStyle(couchFront, 1);
          g.fillRect(x, y + ch - frontH, cw, frontH);
          g.lineStyle(3, AGORA_INK, 1);
          g.strokeRect(x, y, cw, ch);
          // Seam between seat and front, cushion division on the
          // seat only, baseboard near the bottom edge.
          g.lineStyle(1.5, AGORA_INK, 0.7);
          g.lineBetween(x, y + ch - frontH, x + cw, y + ch - frontH);
          g.lineBetween(x + cw / 2, y, x + cw / 2, y + ch - frontH);
          g.lineStyle(1.5, AGORA_INK, 0.5);
          g.lineBetween(x, y + ch - 5, x + cw, y + ch - 5);
          break;
        }
        g.fillStyle(couchFill, 1);
        g.fillRect(x, y, cw, ch);
        g.lineStyle(agora ? 3 : 1.5, agora ? AGORA_INK : C.WALL, 1);
        g.strokeRect(x, y, cw, ch);
        // Cushion division
        g.lineStyle(agora ? 1.5 : 1, agora ? AGORA_INK : C.WALL, agora ? 0.7 : 0.5);
        g.lineBetween(x + cw / 2, y, x + cw / 2, y + ch);
        break;
      }

      case 'window': {
        // Agora reskin (`sq-agora-reskin-v1`): ink frame, warm sky.
        const agora = this._isComicAgora();
        g.fillStyle(agora ? 0xfbe3ae : C.WINDOW, agora ? 0.85 : 0.6);
        g.fillRect(x, y, w, h);
        g.lineStyle(agora ? 3 : 2, agora ? AGORA_INK : 0x5ba4cf, 1);
        g.strokeRect(x, y, w, h);
        // Window pane lines
        g.lineStyle(1, agora ? AGORA_INK : 0x5ba4cf, 0.5);
        for (let wx = x + 80; wx < x + w - 40; wx += 80) {
          g.lineBetween(wx, y, wx, y + h);
        }
        this._lbl(x + w / 2, y + h / 2, z.label, LABEL_STYLE, 0.5, 0.5);
        break;
      }

      case 'screen':
        // Theater projection screen with subtle bezel and glow.
        g.fillStyle(0x05070d, 1);
        g.fillRect(x, y, w, h);
        g.lineStyle(3, 0xcbd5e1, 0.95);
        g.strokeRect(x, y, w, h);
        g.fillStyle(0x93c5fd, 0.14);
        g.fillRect(x + 8, y + 8, Math.max(0, w - 16), Math.max(0, h - 16));
        if (z.label) this._lbl(x + w / 2, y + h / 2, z.label, { ...SIGN_STYLE, backgroundColor: undefined, color: '#e2e8f0' }, 0.5, 0.5);
        break;

      case 'railing':
        g.fillStyle(C.RAILING, 1);
        g.fillRect(x, y, w, h);
        // Baluster marks
        g.lineStyle(1, C.WALL, 0.4);
        if (w > h) {
          for (let rx = x; rx < x + w; rx += 24) g.lineBetween(rx, y, rx, y + h);
        } else {
          for (let ry = y; ry < y + h; ry += 24) g.lineBetween(x, ry, x + w, ry);
        }
        break;

      case 'sign':
        if (this._isComicAgora()) {
          // Agora reskin (`sq-agora-reskin-v1`): wooden-sign label.
          this._lbl(x + (w || 0) / 2, y + (h || 0) / 2, z.label, {
            ...SIGN_STYLE, color: '#ffe9b0', backgroundColor: '#7a4a28',
          }, 0.5, 0.5);
          break;
        }
        if (isMcDonaldsLayout(this.layout)) {
          this._lbl(x + (w || 0) / 2, y + (h || 0) / 2, z.label, {
            ...SIGN_STYLE,
            color: '#ffbc0d',
            backgroundColor: '#d62828',
          }, 0.5, 0.5);
          break;
        }
        this._lbl(x + (w || 0) / 2, y + (h || 0) / 2, z.label, SIGN_STYLE, 0.5, 0.5);
        break;

      case 'poster': {
        // Walls image v2 (`sq-agora-walls-image-v2`): on the Agora
        // ground floor the four posters are painted in the north
        // panel (AGORA_NORTH_WALL_PAINTED) — a code board would
        // double each one. The layout zones stay (tests assert
        // the zone list); only this drawing is skipped. The
        // '☕ AGORA COFFEE BAR' sign is a 'sign' zone, not a
        // poster, so it still draws.
        if (this._isAgora34()) break;
        // Agora Graphic-Novel v1 (`sq-agora-graphic-novel-v1`): a
        // wooden wall poster / sign board from the reference image
        // (the AGORA sign, the live-music poster, the open sign, the
        // gingerbread-latte special). A wooden board with a cream
        // inner panel and big bold ink text, wrapped to the panel.
        // Decor only: never solid, never an interact zone unless the
        // layout explicitly asks for one.
        const large = String(z.size || '') === 'large';
        const fontSize = large ? '18px' : '13px';
        g.fillStyle(0x7a4a28, 1);
        g.fillRect(x, y, w, h);
        g.lineStyle(3, AGORA_INK, 1);
        g.strokeRect(x, y, w, h);
        g.fillStyle(0xfdf3d8, 1);
        g.fillRect(x + 5, y + 5, w - 10, h - 10);
        g.lineStyle(1, AGORA_INK, 0.6);
        g.strokeRect(x + 5, y + 5, w - 10, h - 10);
        if (z.label) this._lbl(x + w / 2, y + h / 2, z.label, {
          fontSize, fontFamily: 'Courier New, monospace', fontStyle: 'bold',
          color: '#2b2118', backgroundColor: undefined,
          wordWrap: { width: Math.max(40, w - 20), useAdvancedWrap: true },
          align: 'center', padding: { x: 2, y: 1 },
        }, 0.5, 0.5);
        if (z.interact) this.interactZones.push(z);
        break;
      }

      case 'tree':
      case 'shrub':
      case 'bench':
      case 'lamppost':
      case 'flowerbed':
        this._drawCustomZone(z);
        break;

      case 'pond': {
        const cx = x + w / 2;
        const cy = y + h / 2;
        // Custom pond art (user-designed); falls back to ellipses if missing.
        if (this.scene?.textures?.exists('pond-art')) {
          const img = this.scene.add.image(cx, cy, 'pond-art');
          img.setDisplaySize(w * 0.8, h * 0.8);
          img.setDepth(DEPTH.GROUND + 1);
        } else {
          g.fillStyle(0x1a4971, 0.35);
          g.fillEllipse(cx, cy + 6, w * 1.02, h * 1.05);
          g.fillStyle(0x2b6cb0, 1);
          g.fillEllipse(cx, cy, w, h);
          g.fillStyle(0x63b3ed, 0.55);
          g.fillEllipse(cx, cy, w * 0.8, h * 0.72);
          g.lineStyle(3, 0x1a4971, 0.9);
          g.strokeEllipse(cx, cy, w, h);
          g.lineStyle(1.5, 0xbee3f8, 0.55);
          g.strokeEllipse(cx, cy - h * 0.1, w * 0.5, h * 0.32);
          g.strokeEllipse(cx + w * 0.12, cy + h * 0.14, w * 0.3, h * 0.18);
        }
        if (z.label) this._lbl(cx, y - 10, z.label, LABEL_STYLE, 0.5, 1);
        break;
      }

      case 'escalator_up':
      case 'escalator_down': {
        const isUp = z.type === 'escalator_up';
        g.fillStyle(C.ESCALATOR, 1);
        g.fillRect(x, y, w, h);
        // Diagonal stripe steps
        g.lineStyle(1.5, C.ESCALATOR_STRIPE, 1);
        const stepCount = 8;
        for (let i = 0; i <= stepCount; i++) {
          const ty = y + (h / stepCount) * i;
          g.lineBetween(x, ty, x + w, ty);
        }
        g.lineStyle(2, C.WALL, 1);
        g.strokeRect(x, y, w, h);
        // Arrow
        this._lbl(x + w / 2, y + h / 2, z.label, { ...SIGN_STYLE, backgroundColor: undefined, color: '#2b2b33' }, 0.5, 0.5);
        if (z.toFloor !== undefined) {
          this.escalatorZones.push({ x, y, w, h, toFloor: z.toFloor, type: z.type });
        }
        break;
      }

      case 'employee':
        // Rendered by VillageScene as an NPC sprite placeholder
        break;

      case 'user_furniture': {
        // User-designed furniture without a native zone type: colored block + label.
        const css = z.css || '#9aa3b2';
        const m = String(css).trim().match(/^#([0-9a-fA-F]{6})$/);
        const fill = m ? parseInt(m[1], 16) : 0x9aa3b2;
        g.fillStyle(fill, 0.92);
        g.fillRect(x, y, w, h);
        g.lineStyle(2, 0x2b2b33, 0.85);
        g.strokeRect(x, y, w, h);
        if (z.label) this._lbl(x + w / 2, y + h / 2, z.label, { ...SIGN_STYLE, backgroundColor: undefined, color: '#2b2b33' }, 0.5, 0.5);
        break;
      }
    }
  }

  // Agora Bar Redesign v1 (`sq-agora-bar-redesign-v1`): one counter
  // item from the user's close-up, drawn comic-style (flat colours
  // + ink outlines) sitting on the tile countertop. `baseY` is the
  // countertop surface line (the bottom of the tile band); the item
  // rises above it, at most 32px, so no item crosses the wall/floor
  // ink line at y 200. `g` is the room graphics object.
  _drawBarCounterItem(g, item, baseY) {
    if (!g || !this._canDraw()) return;
    const cx = item.cx;
    const ink = AGORA_INK;
    const outline = (width) => g.lineStyle(width, ink, 1);
    switch (item.id) {
      case 'espresso-machine': {
        // Dark machine at the west end: bean hopper on top, silver
        // strip, dark body, white cup under the spout.
        g.fillStyle(0x6b4423, 1);
        g.fillRect(cx - 10, baseY - 32, 20, 6);
        outline(1.5); g.strokeRect(cx - 10, baseY - 32, 20, 6);
        g.fillStyle(0x9aa0a6, 1);
        g.fillRect(cx - 16, baseY - 26, 32, 4);
        g.fillStyle(0x2b2b33, 1);
        g.fillRect(cx - 23, baseY - 22, 46, 22);
        outline(1.5); g.strokeRect(cx - 23, baseY - 22, 46, 22);
        g.fillStyle(0xfdfdf6, 1);
        g.fillRect(cx - 6, baseY - 10, 12, 10);
        outline(1); g.strokeRect(cx - 6, baseY - 10, 12, 10);
        break;
      }
      case 'jars': {
        // Two glass jars of cookies/biscuits, dark lids, tan
        // cookie dots showing through the glass.
        for (const jx of [cx - 12, cx + 12]) {
          g.fillStyle(0xe8e0c8, 1);
          g.fillRoundedRect(jx - 10, baseY - 20, 20, 20, 4);
          g.fillStyle(0xb98a4a, 1);
          g.fillCircle(jx - 4, baseY - 12, 3);
          g.fillCircle(jx + 4, baseY - 8, 3);
          g.fillCircle(jx, baseY - 5, 2.5);
          g.fillStyle(0x6b4423, 1);
          g.fillRect(jx - 10, baseY - 24, 20, 5);
          outline(1.5); g.strokeRoundedRect(jx - 10, baseY - 20, 20, 20, 4);
          outline(1); g.strokeRect(jx - 10, baseY - 24, 20, 5);
        }
        break;
      }
      case 'cake-stand': {
        // Stem + wide plate, pastries under a glass cloche.
        g.fillStyle(0x9aa0a6, 1);
        g.fillRect(cx - 2, baseY - 8, 4, 8);
        g.fillStyle(0xfdfdf6, 1);
        g.fillEllipse(cx, baseY - 8, 48, 8);
        outline(1.5); g.strokeEllipse(cx, baseY - 8, 48, 8);
        g.fillStyle(0xd9a05b, 1);
        g.fillCircle(cx - 10, baseY - 13, 5);
        g.fillCircle(cx + 2, baseY - 14, 5);
        g.fillCircle(cx + 12, baseY - 12, 4);
        g.fillStyle(0xb98a4a, 1);
        g.fillCircle(cx - 4, baseY - 12, 4);
        outline(1); g.strokeEllipse(cx, baseY - 16, 44, 18);
        break;
      }
      case 'croissant-plate': {
        // White plate with golden croissant crescents.
        g.fillStyle(0xfdfdf6, 1);
        g.fillEllipse(cx, baseY - 4, 44, 8);
        outline(1.5); g.strokeEllipse(cx, baseY - 4, 44, 8);
        g.fillStyle(0xe0a83c, 1);
        g.fillEllipse(cx - 9, baseY - 9, 16, 7);
        g.fillEllipse(cx + 8, baseY - 10, 16, 7);
        outline(1); g.strokeEllipse(cx - 9, baseY - 9, 16, 7);
        g.strokeEllipse(cx + 8, baseY - 10, 16, 7);
        break;
      }
      case 'coffee-cup': {
        // White cup of coffee on a saucer — the cup in front of
        // Milo, like the picture (her sprite is drawn over it,
        // hands around it).
        g.fillStyle(0xfdfdf6, 1);
        g.fillEllipse(cx, baseY - 3, 30, 6);
        outline(1.5); g.strokeEllipse(cx, baseY - 3, 30, 6);
        g.fillRect(cx - 8, baseY - 17, 16, 14);
        outline(1.5); g.strokeRect(cx - 8, baseY - 17, 16, 14);
        g.fillStyle(0x6b4423, 1);
        g.fillRect(cx - 6, baseY - 17, 12, 3);
        outline(1); g.strokeCircle(cx + 10, baseY - 10, 4);
        break;
      }
      case 'lemon-bowl': {
        // Teal bowl with three yellow lemons.
        g.fillStyle(0xf2c94c, 1);
        g.fillCircle(cx - 9, baseY - 12, 6);
        g.fillCircle(cx + 1, baseY - 14, 6);
        g.fillCircle(cx + 10, baseY - 11, 5);
        outline(1); g.strokeCircle(cx - 9, baseY - 12, 6);
        g.strokeCircle(cx + 1, baseY - 14, 6);
        g.strokeCircle(cx + 10, baseY - 11, 5);
        g.fillStyle(0x2f7f7a, 1);
        g.fillRoundedRect(cx - 20, baseY - 12, 40, 12, 5);
        outline(1.5); g.strokeRoundedRect(cx - 20, baseY - 12, 40, 12, 5);
        break;
      }
      case 'potted-plant': {
        // Terracotta pot with spiky green leaves.
        g.fillStyle(0x3fae5a, 1);
        g.fillTriangle(cx, baseY - 26, cx - 9, baseY - 10, cx - 2, baseY - 10);
        g.fillTriangle(cx, baseY - 24, cx - 1, baseY - 10, cx + 9, baseY - 10);
        g.fillStyle(0x2f9e4f, 1);
        g.fillTriangle(cx - 3, baseY - 22, cx - 11, baseY - 10, cx - 4, baseY - 10);
        // Ink the leaf edges with a path (not strokeTriangle —
        // the older recording stubs do not define it).
        outline(1);
        g.beginPath();
        g.moveTo(cx, baseY - 26); g.lineTo(cx - 9, baseY - 10); g.lineTo(cx - 2, baseY - 10); g.closePath();
        g.moveTo(cx, baseY - 24); g.lineTo(cx - 1, baseY - 10); g.lineTo(cx + 9, baseY - 10); g.closePath();
        g.strokePath();
        g.fillStyle(0xc65d3a, 1);
        g.fillRect(cx - 12, baseY - 12, 24, 12);
        outline(1.5); g.strokeRect(cx - 12, baseY - 12, 24, 12);
        break;
      }
      case 'grinder': {
        // Dark grinder at the east end: clear hopper with beans
        // on top, dark body, red base accent.
        g.fillStyle(0xd8d2c4, 1);
        g.fillRect(cx - 9, baseY - 28, 18, 8);
        g.fillStyle(0x6b4423, 1);
        g.fillRect(cx - 7, baseY - 28, 14, 5);
        outline(1.5); g.strokeRect(cx - 9, baseY - 28, 18, 8);
        g.fillStyle(0x2b2b33, 1);
        g.fillRect(cx - 15, baseY - 20, 30, 20);
        outline(1.5); g.strokeRect(cx - 15, baseY - 20, 30, 20);
        g.fillStyle(0xdb5533, 1);
        g.fillRect(cx - 15, baseY - 5, 30, 5);
        break;
      }
      default:
        break;
    }
  }

  _drawJukebox(x, y, w, h, label) {
    const g = this.gfx;
    if (!g || !this._canDraw()) return;
    // Agora reskin (`sq-agora-reskin-v1` + `sq-agora-graphic-novel-v1`):
    // red/cream comic cabinet with an ink outline; every other room
    // keeps the dark cabinet. The neon arch, strips and title window
    // are unchanged. The red is sampled from the reference image.
    const agora = this._isComicAgora();
    // Cabinet body — dark with chrome trim
    g.fillStyle(agora ? AGORA_JUKEBOX_RED : 0x1a1a24, 1);
    g.fillRect(x, y, w, h);
    g.lineStyle(agora ? 4 : 3, agora ? AGORA_INK : 0xc0c8d0, 1);
    g.strokeRect(x, y, w, h);
    // Arched top in neon amber
    g.fillStyle(0xffb02e, 1);
    g.fillRect(x + 6, y + 6, w - 12, 18);
    g.fillStyle(0xff3da6, 1);
    g.fillRect(x + 6, y + 24, w - 12, 10);
    // Neon color strips down the sides
    g.fillStyle(0x35e0ff, 1);
    g.fillRect(x + 4, y + 40, 8, h - 52);
    g.fillRect(x + w - 12, y + 40, 8, h - 52);
    // Song title window
    const winW = w - 28;
    const winH = Math.max(18, h * 0.22);
    g.fillStyle(0xf4f1e6, 0.98);
    g.fillRect(x + 14, y + 40, winW, winH);
    g.lineStyle(2, 0x444a55, 1);
    g.strokeRect(x + 14, y + 40, winW, winH);
    this._lbl(x + w / 2, y + 40 + winH / 2, 'NOW\nPLAYING', {
      fontSize: '10px',
      fontFamily: 'Courier New, monospace',
      color: '#444a55',
      backgroundColor: undefined,
      padding: { x: 1, y: 1 },
    }, 0.5, 0.5);
    // Coin slot + speaker grille
    g.fillStyle(0xc0c8d0, 1);
    g.fillRect(x + w / 2 - 6, y + 40 + winH + 8, 12, 6);
    g.fillStyle(0x2c313a, 1);
    const grilleY = y + 40 + winH + 22;
    const grilleH = Math.max(10, y + h - 10 - grilleY);
    g.fillRect(x + 12, grilleY, w - 24, grilleH);
    g.fillStyle(0x35e0ff, 0.5);
    for (let gy = grilleY + 3; gy < grilleY + grilleH - 2; gy += 6) {
      g.fillRect(x + 16, gy, w - 32, 2);
    }
    this._lbl(x + w / 2, y - 12, '🎵 JUKEBOX', {
      fontSize: '11px',
      fontFamily: 'Courier New, monospace',
      color: '#ffb02e',
      backgroundColor: 'rgba(20,14,10,0.85)',
      padding: { x: 6, y: 2 },
    }, 0.5, 1);
  }

  _drawShelf(x, y, w, h, label) {
    // Custom shelf art (user-designed): mix front-view and 3/4 per shelf,
    // picked deterministically from position so redraws are stable.
    const tex = this.scene?.textures;
    const frontOk = tex?.exists('shelf-front');
    const q34Ok = tex?.exists('shelf-34');
    if (frontOk || q34Ok) {
      const key = (frontOk && q34Ok)
        ? ((((Math.round(x) * 7 + Math.round(y) * 13) % 2) + 2) % 2 === 0 ? 'shelf-34' : 'shelf-front')
        : (frontOk ? 'shelf-front' : 'shelf-34');
      const srcImg = tex.get(key).getSourceImage();
      const img = this.scene.add.image(x + w / 2, y + h / 2, key);
      img.setScale(Math.min(w / srcImg.width, h / srcImg.height));
      img.setDepth(DEPTH.GROUND + 1);
      if (label) this._lbl(x + w / 2, y - 14, `BOOKS - ${label}`, { ...SIGN_STYLE, fontSize: '9px' }, 0.5, 1);
      return;
    }
    const g = this.gfx;
    const horizontal = w >= h;
    const frame = Math.max(7, Math.min(12, Math.round(Math.min(w, h) * 0.22)));
    const innerX = x + frame;
    const innerY = y + frame;
    const innerW = Math.max(1, w - frame * 2);
    const innerH = Math.max(1, h - frame * 2);

    g.fillStyle(0x140d09, 0.36);
    g.fillRect(x + 6, y + 7, w, h);
    g.fillStyle(0x4b2f1f, 1);
    g.fillRoundedRect(x, y, w, h, 4);
    g.fillStyle(0x27180f, 1);
    g.fillRoundedRect(innerX, innerY, innerW, innerH, 2);
    g.lineStyle(3, 0x140d09, 1);
    g.strokeRect(x, y, w, h);

    g.fillStyle(0x7a4a28, 1);
    if (horizontal) {
      g.fillRect(x, y, frame, h);
      g.fillRect(x + w - frame, y, frame, h);
    } else {
      g.fillRect(x, y, w, frame);
      g.fillRect(x, y + h - frame, w, frame);
    }

    const shelfLines = horizontal
      ? Math.max(2, Math.floor(innerH / 22))
      : Math.max(3, Math.floor(innerH / 38));
    const rowH = innerH / shelfLines;
    let spineIndex = 0;

    for (let row = 0; row < shelfLines; row += 1) {
      const rowY = innerY + row * rowH;
      g.fillStyle(0x8b5a2b, 1);
      g.fillRect(innerX, rowY + rowH - 5, innerW, 5);

      let bx = innerX + 5;
      while (bx < innerX + innerW - 7) {
        const bookW = 7 + ((spineIndex + row) % 4) * 3;
        const bookH = Math.max(13, rowH - 9 - ((spineIndex + row) % 3) * 4);
        const by = rowY + rowH - 4 - bookH;
        g.fillStyle(SPINES[spineIndex % SPINES.length], 0.96);
        g.fillRect(bx, by, Math.min(bookW, innerX + innerW - bx - 2), bookH);
        g.fillStyle(0xffffff, 0.22);
        g.fillRect(bx + 1, by + 2, 1, Math.max(2, bookH - 4));
        bx += bookW + 4;
        spineIndex += 1;
      }
    }

    const plaqueW = horizontal ? Math.min(w - 14, 78) : Math.min(w - 10, 58);
    const plaqueH = horizontal ? 20 : Math.min(h - 18, 78);
    const plaqueX = x + w / 2 - plaqueW / 2;
    const plaqueY = y + h / 2 - plaqueH / 2;
    g.fillStyle(0xf8e7b8, 0.98);
    g.fillRoundedRect(plaqueX, plaqueY, plaqueW, plaqueH, 3);
    g.lineStyle(2, 0x7c4a1d, 1);
    g.strokeRect(plaqueX, plaqueY, plaqueW, plaqueH);

    const shelfMark = horizontal ? 'BOOKS' : 'BOOK\nSHELF';
    this._lbl(x + w / 2, y + h / 2, shelfMark, {
      fontSize: horizontal ? '12px' : '10px',
      fontFamily: 'Courier New, monospace',
      color: '#3f2a20',
      backgroundColor: undefined,
      padding: { x: 2, y: 1 },
    }, 0.5, 0.5);
    if (label) this._lbl(x + w / 2, y - 14, `BOOKS - ${label}`, { ...SIGN_STYLE, fontSize: '9px' }, 0.5, 1);
  }

  _lbl(x, y, text, style, ox = 0.5, oy = 0) {
    if (!text || !this._canDraw()) return;
    const t = this.scene.add.text(x, y, text, style)
      .setOrigin(ox, oy)
      .setDepth(DEPTH.OVERHEAD);
    this.labels.push(t);
  }

  // Returns the escalator zone the player is standing on, or null
  checkEscalator(px, py) {
    return this.escalatorZones.find(z =>
      px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h
    ) || null;
  }

  /**
   * Draw custom zone from RoomEditor
   * Supports: table, plant, chair, couch, plant_large, decoration
   */
  _drawCustomZone(z) {
    const g = this.gfx;
    const { type, x, y, w = 60, h = 40 } = z;

    const renderType = z.renderAsZone || null;
    if (renderType) {
      const zone = {
        ...z,
        type: renderType,
        x: x - w / 2,
        y: y - h / 2,
        label: z.label || '',
      };
      this._draw(zone);
      return;
    }

    // Color map for custom zone types
    const colorMap = {
      table: { fill: 0x8b4513, stroke: 0x654321 },
      chair: { fill: 0xa0522d, stroke: 0x654321 },
      plant: { fill: 0x228b22, stroke: 0x006400 },
      plant_large: { fill: 0x006400, stroke: 0x003300 },
      couch: { fill: 0x4169e1, stroke: 0x00008b },
      decoration: { fill: 0xffd700, stroke: 0xdaa520 },
    };

    const colors = colorMap[type] || { fill: 0x888888, stroke: 0x555555 };

    if (['tree', 'shrub', 'bench', 'lamppost', 'flowerbed'].includes(type)) return;

    // Ignore the generic rectangle fallback for custom props so outdoor editor items don't render as placeholder boxes.
    return;

    // Icon/label for the zone type
    const labels = {
      table: '🪑',
      chair: '🪑',
      plant: '🌿',
      plant_large: '🌳',
      couch: '🛋️',
      decoration: '✨',
    };
    this._lbl(x, y, labels[type] || type[0].toUpperCase(), { fontSize: '14px' }, 0.5, 0.5);
  }

  destroy() {
    this.destroyed = true;
    this.debugLabels.forEach((label) => label?.destroy?.());
    this.debugLabels = [];
    this.debugGfx?.destroy();
    this.gfx?.destroy();
    this._westWallImage?.destroy?.();
    this._westWallImage = null;
    this._northWallImage?.destroy?.();
    this._northWallImage = null;
    this._practiceImage?.destroy?.();
    this._practiceImage = null;
    this._practiceFurnitureGfx?.destroy?.();
    this._practiceFurnitureGfx = null;
    this.labels.forEach(l => l.destroy());
    this.labels = [];
  }
}
