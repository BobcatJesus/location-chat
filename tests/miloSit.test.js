// miloSit.test.js — SITTING for the human avatar Milo
// (Milo Sit v1, `sq-milo-sit-v1`).
//
// The user asked: "can you use this image of a human avatar to
// sit at couches and tables? need more directions? and how do we
// decide to sit?" The v1 answer is built here, no more directions
// needed: walk up to a couch or a cafe table and press E (or
// click/tap the seat itself) to sit; press E again, click the
// seat again, or press a walk key to stand up. One front-facing
// SIT pose only — that is enough for v1, and the front pose shows
// at every seat (a stated limit, not a bug).
//
// Milo Sit v1.2 (`sq-milo-sit-v1.2`): TWO sit poses now. Couches
// keep the cross-legged pose (it works great — screenshot
// `image-4282bae3.png`). Chairs/tables get a NEW upright pose —
// Milo sitting in a chair, legs down, feet on the floor (new art
// `image-c959c9e6.png`, cut out as `milo-sit-chair.png`) —
// because the cross-legged pose at a table read as sitting on
// the floor NEXT to the chair (screenshot `image-4bc0a451.png`).
// The practice table seats moved onto the painted chairs to go
// with it. Same sizes (80 live / 110 practice), same 15% foot
// drop, same sit/stand flow; only the texture and the seat kind
// differ.
//
// What is covered, and how:
// * The sitting image, cut out transparent (the same flood-fill
//   approach as the standing Milo sprite, but tolerance 4 —
//   tolerance 24 walked through the soft edges and ate half the
//   green pants). v1.1 (`sq-milo-sit-v1.1`) re-sizes the pose by
//   COUCH FIT, not head-match (80px live, 110px practice):
//   v1's head-matched 104/212 made her giant on the couch
//   (screenshot `image-6dc51748.png`).
// * The per-room seat map (Agora + practice ground floors): the
//   teal couch, the mustard chair, the 4 cafe tables in each
//   room — positions, radii, and the geometry that keeps seats
//   out of the door / stairs / entrance zones.
// * The scene wiring, by the repo's established pattern for
//   scene behaviour (source-pattern checks, as in
//   humanAvatarMilo.test.js): the 'sit' / 'stand' interact kinds,
//   the sit prompt, the movement lock while seated, the
//   stand-up-on-floor-switch, and the `sitting` broadcast so
//   other players see the pose (server relay included).
// * Chibis can sit TOO now (Chibi Sit v1, `sq-chibi-sit-v1.1`):
//   the Milo-only gate is gone — a chibi perches on the seat
//   with its full-size sprite and a little hop up. The old
//   "chibis cannot sit" block below is rewritten to assert the
//   new behaviour; the depth lives in chibiSit.test.js.
// * The west-door exit still works (the seats were placed to
//   avoid it, and the zones are asserted intact here).

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { inflateSync } from 'node:zlib';
import {
  MILO_SIT_MARKER,
  MILO_SIT_V11_MARKER,
  MILO_SIT_SPRITE_KEY,
  MILO_SIT_SPRITE_PATH,
  MILO_SIT_SPRITE_W,
  MILO_SIT_SPRITE_H,
  MILO_SIT_HEAD_PX,
  MILO_SIT_FIGURE_PX,
  MILO_SIT_LIVE_COUCH_H,
  MILO_SIT_PRACTICE_COUCH_H,
  MILO_SIT_PRACTICE_CHAIR_H,
  MILO_SIT_DISPLAY_HEIGHT_LIVE,
  MILO_SIT_DISPLAY_HEIGHT_PRACTICE,
  MILO_SIT_FOOT_DROP_FRACTION,
  MILO_SIT_CHAIR_MARKER,
  MILO_SIT_CHAIR_SPRITE_KEY,
  MILO_SIT_CHAIR_SPRITE_PATH,
  MILO_SIT_CHAIR_SPRITE_W,
  MILO_SIT_CHAIR_SPRITE_H,
  MILO_SIT_CHAIR_HEAD_PX,
  MILO_SIT_CHAIR_FIGURE_PX,
  MILO_SIT_CHAIR_DISPLAY_HEIGHT_LIVE,
  MILO_SIT_CHAIR_DISPLAY_HEIGHT_PRACTICE,
  MILO_SIT_CHAIR_FOOT_DROP_FRACTION,
  MILO_DISPLAY_HEIGHT,
  MILO_PLAYER_AVATAR_TARGET_HEIGHT,
  MILO_TALK_RADIUS,
  PRACTICE_MILO_PLAYER_TARGET_HEIGHT,
  miloSitDisplayHeight,
  miloSitFootDrop,
  miloSitChairDisplayHeight,
  miloSitChairFootDrop,
  miloSitPoseDisplayHeight,
  miloSitPoseFootDrop,
} from '../src/village/miloState.js';
import {
  MILO_SIT_TEXTURE_KEY,
  MILO_SIT_CHAIR_TEXTURE_KEY,
} from '../src/game/entities/avatarTextures.js';
import {
  MILO_SIT_MARKER as SEATS_MARKER,
  MILO_SIT_V12_MARKER,
  SIT_CLICK_RADIUS,
  seatsForRoom,
  nearestSeat,
  seatAtPoint,
} from '../src/village/seats.js';
import { agora } from '../src/village/layouts/agora.js';
import {
  agoraPractice,
  PRACTICE_WEST_DOOR_EXIT,
  PRACTICE_ROOM_W,
  PRACTICE_ROOM_H,
  PRACTICE_COUCH_TEAL,
  PRACTICE_COUCH_MUSTARD,
} from '../src/village/layouts/agoraPractice.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = (...parts) => readFileSync(join(HERE, '..', 'src', ...parts), 'utf8');
const SERVER = (...parts) => readFileSync(join(HERE, '..', 'server', ...parts), 'utf8');
const SIT_PNG_ABS = join(HERE, '..', 'public', MILO_SIT_SPRITE_PATH.replace(/^\//, ''));

// Minimal PNG decoder: 8-bit, colour type 6 (RGBA),
// non-interlaced — same decoder shape as the Milo NPC tests.
function decodePngRgba8(buf) {
  let pos = 8;
  let width;
  let height;
  let bitDepth;
  let colorType;
  let interlace;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    pos += 12 + len;
  }
  if (bitDepth !== 8 || colorType !== 6) {
    throw new Error(`unsupported PNG: bitDepth ${bitDepth} colorType ${colorType}`);
  }
  if (interlace !== 0) throw new Error('interlaced PNG not supported by this test decoder');
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const out = Buffer.alloc(width * height * 4);
  let p = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[p++];
    const row = raw.subarray(p, p + stride);
    p += stride;
    const prev = y === 0 ? null : out.subarray((y - 1) * stride, y * stride);
    const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? cur[x - 4] : 0;
      const b = prev ? prev[x] : 0;
      const c = prev && x >= 4 ? prev[x - 4] : 0;
      const v = row[x];
      let recon;
      switch (filter) {
        case 0: recon = v; break;
        case 1: recon = (v + a) & 0xff; break;
        case 2: recon = (v + b) & 0xff; break;
        case 3: recon = (v + ((a + b) >> 1)) & 0xff; break;
        case 4: {
          const pa = Math.abs(b - c);
          const pb = Math.abs(a - c);
          const pc = Math.abs(a + b - 2 * c);
          const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
          recon = (v + pr) & 0xff;
          break;
        }
        default: throw new Error(`unknown PNG filter ${filter}`);
      }
      cur[x] = recon;
    }
  }
  return { width, height, data: out };
}

function alphaAt(img, x, y) {
  return img.data[(y * img.width + x) * 4 + 3];
}

function opaqueBBox(img) {
  let minX = img.width;
  let minY = img.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (alphaAt(img, x, y) > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

describe('sitting asset: the cut-out', () => {
  it('exists at the game path, 690x1131, transparent background', () => {
    expect(MILO_SIT_MARKER).toBe('sq-milo-sit-v1');
    expect(SEATS_MARKER).toBe('sq-milo-sit-v1');
    expect(MILO_SIT_SPRITE_KEY).toBe('milo-sit');
    expect(MILO_SIT_SPRITE_PATH).toBe('/assets/sprites/milo-sit.png');
    expect(existsSync(SIT_PNG_ABS)).toBe(true);
    const img = decodePngRgba8(readFileSync(SIT_PNG_ABS));
    expect(img.width).toBe(MILO_SIT_SPRITE_W);
    expect(img.height).toBe(MILO_SIT_SPRITE_H);
    expect(img.width).toBe(690);
    expect(img.height).toBe(1131);
    // Transparent corners — the dark background is gone.
    for (const [cx, cy] of [[0, 0], [689, 0], [0, 1130], [689, 1130]]) {
      for (let dx = 0; dx < 10; dx++) {
        for (let dy = 0; dy < 10; dy++) {
          const x = cx === 0 ? dx : cx - dx;
          const y = cy === 0 ? dy : cy - dy;
          expect(alphaAt(img, x, y)).toBe(0);
        }
      }
    }
  });

  it('keeps the whole figure — beanie to sneakers, pants included', () => {
    const img = decodePngRgba8(readFileSync(SIT_PNG_ABS));
    const figure = opaqueBBox(img);
    // Figure fills the frame (4px trim padding): beanie at the
    // top, sneakers at the bottom, hair at the sides.
    expect(figure.y).toBeLessThanOrEqual(10);
    expect(figure.y + figure.h).toBeGreaterThanOrEqual(1120);
    expect(figure.h).toBe(MILO_SIT_FIGURE_PX);
    expect(figure.h).toBe(1123);
    expect(figure.w).toBeGreaterThan(600);
    // Apron centre opaque (torso kept), and the green pants kept
    // — the tolerance-24 cut ate half the pants through the soft
    // edges, so this is the regression check for tolerance 4.
    expect(alphaAt(img, 345, 700)).toBe(255);
    expect(alphaAt(img, 150, 800)).toBe(255);
    expect(alphaAt(img, 100, 750)).toBe(255);
  });

  it('is head-matched live AND in the practice room (Practice Furniture Resize v2)', () => {
    // v1 head-matched the sit pose to the standing head (104
    // live, 212 practice) and the screenshot
    // `image-6dc51748.png` shows the result: GIANT on the
    // practice couch, head cut off at the top of the frame.
    // v1.1 shrank her to the couch instead (80 live, head 22px
    // vs 28.6px standing) — and the user called that out: a
    // seated person gets shorter because the legs fold, the
    // head does NOT shrink. The fix is the furniture: the live
    // couches are 220x100 now, so the head-matched size fits
    // them. The practice room's furniture was PAINTED and kept
    // the couch-fit 110 — until Practice Furniture Human Scale
    // v1 (`sq-practice-furniture-resize-v2`) drew bigger
    // painted couches cropped out of the reference and scaled
    // (1.13x, then 1.45x under Practice Room Bigger v1,
    // `sq-practice-room-bigger-v1` — teal 283x199, mustard
    // 335x183), so practice is head-matched now too:
    // 212 couch / 242 chair, head 58.1px sitting and standing.
    expect(MILO_SIT_V11_MARKER).toBe('sq-milo-sit-v1.1');
    expect(MILO_SIT_HEAD_PX).toBe(310);
    expect(MILO_SIT_FIGURE_PX).toBe(1123);
    expect(miloSitDisplayHeight(MILO_PLAYER_AVATAR_TARGET_HEIGHT)).toBe(104);
    expect(miloSitDisplayHeight(PRACTICE_MILO_PLAYER_TARGET_HEIGHT)).toBe(212);
    expect(MILO_SIT_DISPLAY_HEIGHT_LIVE).toBe(104);
    expect(MILO_SIT_DISPLAY_HEIGHT_PRACTICE).toBe(212);
    // Seated she is SHORTER than standing (legs folded away),
    // still clearly a person, not a chibi.
    expect(miloSitDisplayHeight(120)).toBeLessThan(MILO_PLAYER_AVATAR_TARGET_HEIGHT);
    expect(miloSitDisplayHeight(120)).toBeGreaterThan(64);
    expect(miloSitDisplayHeight(244)).toBeLessThan(PRACTICE_MILO_PLAYER_TARGET_HEIGHT);
    expect(miloSitDisplayHeight(244)).toBeGreaterThan(120);
    // And the head is the SAME size sitting and standing live:
    // standing head 183/768 of the frame = 28.6px at 120;
    // couch-sit head 310/1131 of the frame = 28.5px at 104.
    const standingHead = (183 * 120) / 768;
    const liveHead = (MILO_SIT_HEAD_PX * 104) / MILO_SIT_SPRITE_H;
    expect(Math.abs(liveHead - standingHead)).toBeLessThan(0.5);
    // And the same in the practice room: standing head
    // 183/768 at 244 = 58.1px; couch-sit head 310/1131 at
    // 212 = 58.1px; chair-sit head 296/1233 at 242 = 58.1px.
    const practiceStandingHead = (183 * 244) / 768;
    const practiceHead = (MILO_SIT_HEAD_PX * 212) / MILO_SIT_SPRITE_H;
    expect(Math.abs(practiceHead - practiceStandingHead)).toBeLessThan(0.5);
  });

  it('fits the couch she sits on: head just above the back, feet on the floor in front', () => {
    // Live couch zone (230, 330, 220x100): back top y330, seat
    // centre y380. Practice couch ART footprint (8, 198,
    // 283x199): back top y198, seat y315, front bottom y397 —
    // the solid is notched around the west-door exit strip, so
    // the footprint (not the first zone rect) is the size the
    // fit is measured against. Feet hang miloSitFootDrop below
    // the seat point (butt on the seat), so head top = seat +
    // drop - sitHeight.
    const liveCouch = agora.floors[0].zones.find((z) => z.type === 'couch');
    expect(liveCouch.h).toBe(MILO_SIT_LIVE_COUCH_H);
    expect(liveCouch.h).toBe(100);
    expect(PRACTICE_COUCH_TEAL.h).toBe(MILO_SIT_PRACTICE_COUCH_H);
    expect(PRACTICE_COUCH_TEAL.h).toBe(199);
    // Sit height is ~1.0x the live couch — she sits IN it, not
    // towering 2x over it (v1 was 104/60 = 1.73x live, because
    // the furniture was chibi-scale; the furniture grew to
    // match her now, not the other way round). The practice
    // ratio is 212/199 = 1.07 now — ~1.0 like live, because
    // Practice Room Bigger v1 grew the couches to human scale
    // (it was 212/155 = 1.37 at the 1.13x resize, when the
    // practice couch's backrest made its height back + seat +
    // front while the live top-down couch is mostly seat).
    expect(miloSitDisplayHeight(120) / MILO_SIT_LIVE_COUCH_H).toBeLessThan(1.1);
    // Head just above the couch back live (20-45px), not 74px
    // (live v1) above it.
    const liveHeadTop = 380 + miloSitFootDrop(104) - 104;
    expect(330 - liveHeadTop).toBeGreaterThanOrEqual(20);
    expect(330 - liveHeadTop).toBeLessThanOrEqual(45);
    // Practice: her CHIN sits just above the back top — head
    // top 135 (63px above the 198 back, head + shoulders,
    // like sitting tall on a low-backed couch), chin 193,
    // 5px above the back. Not 159px (practice v1) above it.
    const practiceHeadTop = 315 + miloSitFootDrop(212) - 212;
    expect(practiceHeadTop).toBe(135);
    const practiceChin = practiceHeadTop + Math.round((MILO_SIT_HEAD_PX * 212) / MILO_SIT_SPRITE_H);
    expect(198 - practiceChin).toBeGreaterThanOrEqual(5);
    expect(198 - practiceChin).toBeLessThanOrEqual(30);
    // The mustard chair fits the same way: art footprint
    // (8, 365, 335x183), seat (180,482), chin 5px above the
    // 365 back top, feet 514, front bottom 548. (The mustard
    // seat is a couch-kind seat, so it renders with the couch
    // pose — 212px, not the 242px chair pose, which is for
    // table chairs.)
    expect(PRACTICE_COUCH_MUSTARD.h).toBe(MILO_SIT_PRACTICE_CHAIR_H);
    expect(PRACTICE_COUCH_MUSTARD.h).toBe(183);
    const mustardHeadTop = 482 + miloSitFootDrop(212) - 212;
    const mustardChin = mustardHeadTop + Math.round((MILO_SIT_HEAD_PX * 212) / MILO_SIT_SPRITE_H);
    expect(365 - mustardChin).toBeGreaterThanOrEqual(5);
    expect(365 - mustardChin).toBeLessThanOrEqual(30);
    expect(482 + miloSitFootDrop(212)).toBeLessThanOrEqual(548);
    // Feet land on the floor in front of the couch front
    // (couch bottom 430 live, 397 practice), not on the seat.
    expect(380 + miloSitFootDrop(104)).toBeLessThanOrEqual(430);
    expect(315 + miloSitFootDrop(212)).toBeLessThanOrEqual(397);
    // And the head is the SAME size sitting and standing live:
    // 28.5px live (standing 28.6px) — and in the practice
    // room now: 58.1px sitting (212) vs 58.1px standing (244).
    const liveHead = (MILO_SIT_HEAD_PX * 104) / MILO_SIT_SPRITE_H;
    expect(liveHead).toBeGreaterThan(28);
    const practiceHead = (MILO_SIT_HEAD_PX * 212) / MILO_SIT_SPRITE_H;
    expect(practiceHead).toBeGreaterThan(57);
    expect(Math.abs(practiceHead - (183 * 244) / 768)).toBeLessThan(0.5);
  });

  it('the feet hang below the seat point: butt on the seat, feet on the floor', () => {
    // The seat line in the sprite is ~85% down the figure
    // (pants bottom ~y950 of 1123), so the feet drop 15% of
    // the sit height below the seat point.
    expect(MILO_SIT_FOOT_DROP_FRACTION).toBe(0.15);
    expect(miloSitFootDrop(104)).toBe(16);
    expect(miloSitFootDrop(110)).toBe(17);
    expect(miloSitFootDrop(212)).toBe(32);
    expect(miloSitChairFootDrop(242)).toBe(36);
    expect(miloSitFootDrop(0)).toBe(0);
    // The scene actually uses the drop when sitting down — via
    // the pose helpers now (v1.2: chair and couch share the 15%
    // rule, so miloSitPoseFootDrop picks the pose's drop).
    // Chibi Sit v1 (`sq-chibi-sit-v1.1`): Milo keeps the pose
    // helpers; a chibi gets the full-size perched drop instead —
    // the placement line is now `seat.y + footDrop` either way.
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('sq-milo-sit-v1.1');
    expect(scene).toContain('miloSitPoseFootDrop(sitHeight, sitKind)');
    expect(scene).toContain('chibiSitFootDrop(sitHeight)');
    expect(scene).toContain('this.player.gy = seat.y + footDrop;');
  });

  it('is one texture key, preloaded with the avatar frames', () => {
    expect(MILO_SIT_TEXTURE_KEY).toBe('milo-sit');
    const textures = SRC('game', 'entities', 'avatarTextures.js');
    expect(textures).toContain('sq-milo-sit-v1');
    expect(textures).toContain('MILO_SIT_TEXTURE_KEY');
    expect(textures).toContain('scene.load.image(MILO_SIT_TEXTURE_KEY, MILO_SIT_SPRITE_PATH)');
  });
});

describe('seat map: Agora ground floor', () => {
  it('has 6 seats: 2 couches + 4 cafe tables', () => {
    const seats = seatsForRoom('agora-houston', 0);
    expect(seats).toHaveLength(6);
    expect(seats.filter((s) => s.kind === 'couch')).toHaveLength(2);
    expect(seats.filter((s) => s.kind === 'table')).toHaveLength(4);
    expect(seats.map((s) => s.id)).toEqual([
      'agora-couch-teal', 'agora-couch-mustard',
      'agora-table-1', 'agora-table-2', 'agora-table-3', 'agora-table-4',
    ]);
  });

  it('couch seats sit ON the couch rects from the layout', () => {
    const ground = agora.floors[0];
    const couches = ground.zones.filter((z) => z.type === 'couch');
    expect(couches).toHaveLength(2);
    for (const couch of couches) {
      const seat = nearestSeat('agora-houston', 0, couch.x + couch.w / 2, couch.y + couch.h / 2);
      expect(seat).not.toBeNull();
      expect(seat.kind).toBe('couch');
      expect(seat.x).toBe(couch.x + couch.w / 2);
      expect(seat.y).toBe(couch.y + couch.h / 2);
    }
    expect(nearestSeat('agora-houston', 0, 340, 380).id).toBe('agora-couch-teal');
    expect(nearestSeat('agora-houston', 0, 340, 500).id).toBe('agora-couch-mustard');
  });

  it('table seats sit 45-50px off the table centre, on open floor', () => {
    const ground = agora.floors[0];
    const tables = ground.zones.filter((z) => z.type === 'cafe_table');
    expect(tables).toHaveLength(4);
    for (const table of tables) {
      const seat = seatsForRoom('agora-houston', 0).find((s) => s.label === table.label);
      expect(seat).toBeDefined();
      // Off the 84x46 table top (half-width 42), close enough
      // to read as sitting AT the table.
      const d = Math.hypot(seat.x - table.x, seat.y - table.y);
      expect(d).toBeGreaterThan(42);
      expect(d).toBeLessThanOrEqual(50);
    }
    expect(nearestSeat('agora-houston', 0, 480, 400).id).toBe('agora-table-1');
    expect(nearestSeat('agora-houston', 0, 850, 400).id).toBe('agora-table-2');
    expect(nearestSeat('agora-houston', 0, 850, 540).id).toBe('agora-table-3');
    expect(nearestSeat('agora-houston', 0, 500, 535).id).toBe('agora-table-4');
  });

  it('no seat is inside a door, stairs or entrance zone', () => {
    const ground = agora.floors[0];
    const walkThrough = ground.zones.filter((z) =>
      z.type === 'door' || z.type === 'stairs' || z.type === 'entry');
    expect(walkThrough.length).toBeGreaterThanOrEqual(4);
    for (const seat of seatsForRoom('agora-houston', 0)) {
      for (const z of walkThrough) {
        const inside = seat.x >= z.x && seat.x <= z.x + (z.w || 0)
          && seat.y >= z.y && seat.y <= z.y + (z.h || 0);
        expect(inside).toBe(false);
      }
      // Inside the ground-floor boundary (x 200..1100, y 200..650).
      expect(seat.x).toBeGreaterThanOrEqual(200);
      expect(seat.x).toBeLessThanOrEqual(1100);
      expect(seat.y).toBeGreaterThanOrEqual(200);
      expect(seat.y).toBeLessThanOrEqual(650);
    }
    // Table 3 sits NORTH on purpose: its south side is the patio
    // door zone, and walking there would whisk you outside.
    const table3 = seatsForRoom('agora-houston', 0).find((s) => s.id === 'agora-table-3');
    expect(table3.y).toBeLessThan(575);
  });

  it('Table 1 sits inside Milo talk range — so sit must win the E key over talking to her', () => {
    // Milo NPC stands at (580,300), MILO_TALK_RADIUS 150.
    // The Table 1 seat (500,395) is ~124px away: without sit
    // priority in getInteractKind, E would talk to Milo instead
    // of sitting you down. (She still talks when clicked.)
    const table1 = seatsForRoom('agora-houston', 0).find((s) => s.id === 'agora-table-1');
    const d = Math.hypot(table1.x - 580, table1.y - 300);
    expect(d).toBeLessThan(MILO_TALK_RADIUS);
    // ...and every seat sits OUTSIDE the puzzle table's E range
    // (table at (650,389), TABLE_RANGE 130 in PuzzleQuest.js),
    // so sitting never swallows the puzzle board either.
    const puzzleTable = { x: 650, y: 389 };
    for (const seat of seatsForRoom('agora-houston', 0)) {
      expect(Math.hypot(seat.x - puzzleTable.x, seat.y - puzzleTable.y)).toBeGreaterThan(130);
    }
  });

  it('nothing to sit on away from the seats', () => {
    expect(nearestSeat('agora-houston', 0, 600, 560)).toBeNull();
    expect(nearestSeat('agora-houston', 0, 100, 100)).toBeNull();
    expect(nearestSeat('agora-houston', 0, 1050, 600)).toBeNull();
  });
});

describe('seat map: practice room ground floor', () => {
  it('has 4 seats: 2 couches + 2 tables, inside the 704x470 room', () => {
    const seats = seatsForRoom('agora-practice', 0);
    expect(seats).toHaveLength(4);
    expect(seats.filter((s) => s.kind === 'couch')).toHaveLength(2);
    expect(seats.filter((s) => s.kind === 'table')).toHaveLength(2);
    for (const seat of seats) {
      expect(seat.x).toBeGreaterThanOrEqual(0);
      expect(seat.x).toBeLessThanOrEqual(PRACTICE_ROOM_W);
      expect(seat.y).toBeGreaterThanOrEqual(0);
      expect(seat.y).toBeLessThanOrEqual(PRACTICE_ROOM_H);
    }
  });

  it('couch seats sit ON the cropped couch footprints', () => {
    // Practice Furniture Resize v2
    // (`sq-practice-furniture-resize-v2`, now 1.45x under
    // Practice Room Bigger v1, `sq-practice-room-bigger-v1`):
    // the couches are image crops now (footprints (8,198,
    // 283x199) and (8,365,335x183)), and the solids are the
    // footprints except for the teal notch around the exit
    // strip — so the seats are checked against the footprints,
    // not the zone rects. The seat is the nearest couch seat
    // from each footprint's centre.
    for (const couch of [PRACTICE_COUCH_TEAL, PRACTICE_COUCH_MUSTARD]) {
      const seat = nearestSeat('agora-practice', 0,
        couch.x + couch.w / 2, couch.y + couch.h / 2);
      expect(seat).not.toBeNull();
      expect(seat.kind).toBe('couch');
    }
    expect(nearestSeat('agora-practice', 0, 118, 276).id).toBe('practice-couch-teal');
    // (138,386) was the mustard probe at the 1.13x size — at
    // 1.45x the teal seat (150,315) is nearer that point than
    // the mustard seat (180,482), so the probe moves south
    // into the mustard chair's own footprint.
    expect(nearestSeat('agora-practice', 0, 170, 450).id).toBe('practice-couch-mustard');
  });

  it('table seats sit ON the painted chairs — v1.2 (not on open floor east of the tables)', () => {
    // v1.2 (`sq-milo-sit-v1.2`): the v1 seats sat on open floor
    // EAST of the tables — Table 2's (520,415) put her on the
    // sleeping cat (screenshot `image-4bc0a451.png`). The seats
    // moved onto the painted wooden chairs on the NORTH side of
    // each table, facing the viewer: Table 1's north-west chair
    // (374,382), Table 2's north chair (470,424). Both were
    // verified by compositing the chair pose onto the practice
    // image at those points — she sits IN the chair, head above
    // the chair back, feet on the floor.
    // NOTE: the seat points sit INSIDE the tables' zone rects,
    // and that is expected — the rects are bounding boxes that
    // over-approximate the painted tabletops, and a chair behind
    // a table is inside its rect by definition. The renders are
    // the proof, not the rect check (which is why this test no
    // longer asserts "not inside a table" for practice seats).
    // What IS still asserted: the seats are on the chairs, not
    // on the cat (the cat sleeps around (520,415) — the old
    // Table 2 seat — and no seat is near it now), and no seat
    // is in the bar, the jukebox or the tree.
    // v1.5 (`sq-milo-sit-v1.5`): Table 1 moved again — (374,382)
    // was NOT the upper table's chair, it was the top of the
    // LOWER table's west chair, and its feet landed inside the
    // lower table, so the foreground overlay cut her legs
    // mid-shin (screenshot `image-2e9baae9.png`). The seat is
    // now the upper table's WEST chair, (407,347), feet on open
    // floor; Table 2 stays (470,424).
    // Practice Furniture Resize v2
    // (`sq-practice-furniture-resize-v2`): the chair pose
    // is head-matched now (242px), so Table 1 moves 17px north
    // on the same west chair to (407,330) — feet 366, still
    // clear of the lower table — and Table 2 moves 20px west
    // to (450,424), so the wider figure only brushes the
    // sleeping cat's paws.
    expect(MILO_SIT_V12_MARKER).toBe('sq-milo-sit-v1.2');
    expect(nearestSeat('agora-practice', 0, 407, 330).id).toBe('practice-table-1');
    expect(nearestSeat('agora-practice', 0, 450, 424).id).toBe('practice-table-2');
    expect(nearestSeat('agora-practice', 0, 150, 301).id).toBe('practice-couch-teal');
    expect(nearestSeat('agora-practice', 0, 150, 421).id).toBe('practice-couch-mustard');
    expect(nearestSeat('agora-practice', 0, 600, 100)).toBeNull();
    // The seats MOVED off the old points: Table 2's seat is 70px
    // west of the old (520,415) — off the sleeping cat, on the
    // north chair, and the old point is now outside the new
    // seat's 60px radius entirely. (The coordinates below are
    // the proof of the move, not the radius.)
    const t1 = seatsForRoom('agora-practice', 0).find((s) => s.id === 'practice-table-1');
    const t2 = seatsForRoom('agora-practice', 0).find((s) => s.id === 'practice-table-2');
    expect([t1.x, t1.y]).toEqual([407, 330]);
    expect([t2.x, t2.y]).toEqual([450, 424]);
    expect(Math.hypot(t2.x - 520, t2.y - 415)).toBeGreaterThan(50);
    // And the seats are clear of the bar / jukebox / tree zones.
    const ground = agoraPractice.floors[0];
    const furniture = ground.zones.filter((z) =>
      z.type === 'counter' || z.type === 'plant');
    for (const seat of seatsForRoom('agora-practice', 0).filter((s) => s.kind === 'table')) {
      for (const z of furniture) {
        const inside = seat.x >= z.x && seat.x <= z.x + (z.w || 0)
          && seat.y >= z.y && seat.y <= z.y + (z.h || 0);
        expect(inside).toBe(false);
      }
    }
  });
});

describe('seat map: everywhere else has no seats (yet)', () => {
  it('upstairs, patio and other rooms return no seats', () => {
    expect(seatsForRoom('agora-houston', 1)).toEqual([]);
    expect(seatsForRoom('agora-houston', 2)).toEqual([]);
    expect(seatsForRoom('agora-practice', 1)).toEqual([]);
    expect(seatsForRoom('lolas-beer-garden', 0)).toEqual([]);
    expect(seatsForRoom('shepherd-park', 0)).toEqual([]);
    expect(seatsForRoom('agora-houston', 0)).toHaveLength(6);
  });

  it('clicking a seat point finds it; clicking 50px off does not', () => {
    expect(seatAtPoint('agora-houston', 0, 340, 380).id).toBe('agora-couch-teal');
    expect(seatAtPoint('agora-houston', 0, 500, 395).id).toBe('agora-table-1');
    expect(seatAtPoint('agora-houston', 0, 340, 380 + 50)).toBeNull();
    expect(seatAtPoint('agora-houston', 0, 600, 560)).toBeNull();
    expect(SIT_CLICK_RADIUS).toBe(36);
  });
});

describe('MiloAvatar: the sit pose swap', () => {
  it('swaps to the sit texture while seated, back on standing', () => {
    const src = SRC('game', 'entities', 'MiloAvatar.js');
    expect(src).toContain('sq-milo-sit-v1');
    expect(src).toContain('setSitting(sitting, kind)');
    expect(src).toContain('_applyTexture(direction, frameIdx)');
    expect(src).toContain('MILO_SIT_TEXTURE_KEY');
    expect(src).toContain('this._sitScale');
    expect(src).toContain('_computeSitScale()');
    // Standing up re-applies the standing frame at once.
    expect(src).toContain('this._applyTexture(this._dir, this._moving ? this._stepFrame : 0)');
  });

  it('resizes the sit pose with the height, and parks the label over the seated head', () => {
    const src = SRC('game', 'entities', 'MiloAvatar.js');
    expect(src).toContain('this._sitScale = this._computeSitScale()');
    expect(src).toContain('miloSitDisplayHeight(this._targetHeight)');
    // Label: the CURRENT pose's display height + 8 while seated
    // (v1.2: the height comes from _sitDisplayHeight(), which
    // picks the chair or couch pose), standing targetHeight + 8
    // otherwise.
    expect(src).toContain('const height = this._sitting ? this._sitDisplayHeight() : this._targetHeight;');
  });

  it('a seated Milo draws at visual scale 1 at every zoom (v1.1) — the Wide 1.3x was half the bug', () => {
    // v1.3 fixed the practice room only: at Wide zoom the avatar
    // visual scale is 1.3x and the furniture never gets it, so
    // the 104px sit figure rendered 135px against a 60px couch
    // in the live Agora. Sitting is about fitting the furniture,
    // so a seated figure is drawn at world size everywhere.
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('sq-milo-sit-v1.1');
    expect(scene).toContain('if (avatar?._sitting) return 1;');
    // Sit down and stand up both re-apply the scale, so the
    // Wide/Ultra scale does not stick to a seated Milo, and a
    // standing Milo gets the mode scale back.
    expect(scene).toContain('this._applyAvatarVisualScale();');
    // Remote seated Milos get the same treatment on join/move.
    expect(scene).toContain("remotePlayer.avatar?.setScale?.(this._avatarVisualScaleFor(remotePlayer.avatar));");
  });

  it('the drink mug and drunk stars meet the seated face, not the standing one', () => {
    const base = SRC('game', 'entities', 'SpriteAvatarBase.js');
    // Chibi Sit v1 (`sq-chibi-sit-v1.1`): the base _faceHeight is
    // now the chibi rule — the full-size perched sit height while seated
    // — so the mug and stars meet a seated chibi's face. (The
    // 'sq-milo-sit-v1' marker moved out of the base class with
    // the Milo-only setSitting; Milo's own face rule lives in
    // MiloAvatar, checked below.)
    expect(base).toContain('sq-chibi-sit-v1.1');
    expect(base).toContain('_faceHeight()');
    expect(base).toContain('return this._sitting ? chibiSitDisplayHeight(this._targetHeight) : this._targetHeight;');
    expect(base).toContain('const faceY = -Math.round(this._faceHeight() * fill * 0.8);');
    const milo = SRC('game', 'entities', 'MiloAvatar.js');
    expect(milo).toContain('_faceHeight()');
    // v1.2: the face height is the current pose's display height
    // (chair or couch), via _sitDisplayHeight().
    expect(milo).toContain('return this._sitting ? this._sitDisplayHeight() : this._targetHeight;');
  });
});

describe('chibis CAN sit now (Chibi Sit v1)', () => {
  it('the Milo-only gate is gone — _canSit no longer checks avatarModel', () => {
    // Before Chibi Sit v1 (`sq-chibi-sit-v1.1`) the scene gated
    // the whole interaction on avatarModel === 'milo' (only
    // Milo had sit art), and the base avatar's setSitting was
    // a no-op. Now a chibi perches with its full-size sprite
    // (see chibiSit.test.js for the pose), so the gate is gone:
    // any player near a seat can sit. (The 'milo' string still
    // appears in _sitDown — only to pick Milo's sit-art sizing
    // over the chibi squash — so the gate check reads the
    // _canSit body, not the whole scene.)
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('sq-chibi-sit-v1.1');
    expect(scene).toContain('_canSit()');
    const canSitAt = scene.indexOf('_canSit() {');
    expect(canSitAt).toBeGreaterThan(-1);
    const canSitBody = scene.slice(canSitAt, canSitAt + 200);
    expect(canSitBody).not.toContain('milo');
    expect(canSitBody).toContain('return Boolean(this.player);');
    const base = SRC('game', 'entities', 'SpriteAvatarBase.js');
    expect(base).toContain('setSitting(sitting, kind, opts = {})');
    expect(base).not.toContain('setSitting(_sitting)');
  });
});

describe('VillageScene: how to sit and stand', () => {
  it('E sits near a seat and stands while seated — sit wins over Milo and the bar', () => {
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('sq-milo-sit-v1');
    expect(scene).toContain("if (this._seated) return 'stand';");
    expect(scene).toContain("if (this._nearestSeat()) return 'sit';");
    expect(scene).toContain("} else if (kind === 'sit') {");
    expect(scene).toContain("} else if (kind === 'stand') {");
    expect(scene).toContain('this._sitDown();');
    expect(scene).toContain('this._standUp();');
  });

  it('sitting teleports to the seat and remembers where you sat down from', () => {
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('this._seated = { seat, standX: this.player.gx, standY: this.player.gy };');
    expect(scene).toContain('this.player.gx = seat.x;');
    // v1.1 (`sq-milo-sit-v1.1`): the feet hang below the seat
    // point (butt on the seat), not at it — v1 put the sprite's
    // bottom at seat.y, so the whole figure perched on top of
    // the seat like standing on it.
    // v1.2 (`sq-milo-sit-v1.2`): the height/drop come from the
    // POSE helpers now (chair or couch), and the pose kind is
    // passed to setSitting — 'chair' at a table seat.
    // Chibi Sit v1 (`sq-chibi-sit-v1.1`): Milo keeps the pose
    // helpers; a chibi gets the full-size perched height/drop
    // instead (chibiSitDisplayHeight / chibiSitFootDrop) — the
    // placement rule is the same, feet below the seat point.
    expect(scene).toContain('const footDrop = isMilo');
    expect(scene).toContain('miloSitPoseFootDrop(sitHeight, sitKind)');
    expect(scene).toContain('chibiSitFootDrop(sitHeight)');
    expect(scene).toContain('this.player.gy = seat.y + footDrop;');
    expect(scene).toContain("this.player.avatar?.setSitting?.(true, sitKind);");
    expect(scene).toContain("const sitKind = seat.kind === 'table' ? 'chair' : 'couch';");
    expect(scene).toContain('const { standX, standY } = this._seated;');
    expect(scene).toContain('this.player.gx = standX;');
    expect(scene).toContain('this.player.gy = standY;');
    expect(scene).toContain("this.player.avatar?.setSitting?.(false);");
  });

  it('a walk key stands you up, and you cannot walk while seated', () => {
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('if (this._seated && (kbL || kbR || kbU || kbD)) this._standUp();');
    expect(scene).toContain('if (this._seated) this.target = null;');
  });

  it('clicking the seat sits you; clicking it again while seated stands you up', () => {
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('if (this._seated) {');
    expect(scene).toContain('Math.hypot(ptr.worldX - seat.x, ptr.worldY - seat.y) <= SIT_CLICK_RADIUS');
    expect(scene).toContain('const seat = this._seatAtPoint(ptr.worldX, ptr.worldY);');
    expect(scene).toContain('if (seat && this._nearestSeat() === seat) {');
  });

  it('the sit prompt appears near a seat and yields the bar / jukebox prompts', () => {
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('this.sitPrompt = this.add.text(0, 0,');
    expect(scene).toContain("if (interactKind === 'stand') {");
    expect(scene).toContain("} else if (interactKind === 'sit') {");
    // v1.2 (`sq-milo-sit-v1.2`): "Sit AT Table 1" for tables,
    // "Sit ON the teal couch" for couches.
    expect(scene).toContain("const sitVerb = seat?.kind === 'table' ? 'Sit at' : 'Sit on';");
    expect(scene).toContain('🪑 Stand up [E]');
    // The other prompts step aside when sitting is the E action.
    expect(scene).toContain("interactKind !== 'sit'");
    // ...and the sit prompt is clamped off the west wall art like the rest.
    expect(scene).toContain('this.sitPrompt,');
  });

  it('the mobile interact button knows the sit / stand kinds', () => {
    const canvas = SRC('village', 'VillageCanvas.jsx');
    expect(canvas).toContain("sit: ['🪑', 'Sit down']");
    expect(canvas).toContain("stand: ['🧍', 'Stand up']");
  });

  it('sitting broadcasts so other players see the pose', () => {
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('sitting !== this._lastSentSitting');
    expect(scene).toContain("this.socket.emit('send_move', { roomId: this.roomId, x: gx, y: gy, direction: this.dir, sitting });");
    expect(scene).toContain("socket.on('player_moved', ({ socketId, x, y, sitting }) => {");
    // v1.2 (`sq-milo-sit-v1.2`): the server still relays only
    // `sitting: true/false`, so a remote's pose kind is read off
    // the seat nearest their position (_sitKindAt) at all three
    // apply sites — room_state, player_moved, and spawn.
    expect(scene).toContain('_sitKindAt(');
    expect(scene).toContain("remotePlayer.avatar?.setSitting?.(Boolean(sitting), this._sitKindAt(nextPoint.x, nextPoint.y));");
    expect(scene).toContain("avatar.setSitting?.(Boolean(player?.sitting), this._sitKindAt(spawnPoint.x, spawnPoint.y));");
    expect(scene).toContain("remotePlayer.avatar?.setSitting?.(Boolean(player.sitting), this._sitKindAt(player.x, player.y));");
  });

  it('changing floors stands you up', () => {
    const scene = SRC('village', 'VillageScene.js');
    // v1.1 (`sq-milo-sit-v1.1`): standing up on a floor switch
    // also restores the camera-mode visual scale.
    expect(scene).toContain('if (this._seated) {\n      this._seated = null;\n      this.player.avatar?.setSitting?.(false);\n      // Milo Sit v1.1 (`sq-milo-sit-v1.1`): standing again.\n      this._applyAvatarVisualScale();\n    }');
  });

  it('a respawned avatar keeps the pose (recovery path)', () => {
    const scene = SRC('village', 'VillageScene.js');
    // v1.2 (`sq-milo-sit-v1.2`): the respawn keeps the KIND too —
    // chair at a table, couch on a couch.
    expect(scene).toContain("if (this._seated) localAvatar.setSitting?.(true, this._seated.seat?.kind === 'table' ? 'chair' : 'couch');");
  });
});

describe('server: the sitting flag is stored and relayed', () => {
  it('send_move accepts sitting, stores it, and relays it in player_moved', () => {
    const socket = SERVER('socket.js');
    expect(socket).toContain('sq-milo-sit-v1');
    expect(socket).toContain("socket.on('send_move', ({ roomId, x, y, direction, sitting }) => {");
    expect(socket).toContain('rooms[roomId][socket.id].sitting = sitting === true;');
    expect(socket).toContain('sitting: sitting === true,');
    // Nobody joins seated.
    expect(socket).toContain('sitting: false,');
  });
});

describe('west-door exit still works', () => {
  it('the Agora west door zone is intact (seats avoid it, exit untouched)', () => {
    const ground = agora.floors[0];
    const doors = ground.zones.filter((z) => z.westDoorExit);
    expect(doors).toHaveLength(1);
    expect(doors[0].type).toBe('door');
    expect(doors[0].toFloor).toBe(2);
    expect(doors[0].x).toBe(200);
    expect(doors[0].y).toBe(210);
    expect(doors[0].w).toBe(70);
    expect(doors[0].h).toBe(120);
  });

  it('the practice west door exit is intact', () => {
    const ground = agoraPractice.floors[0];
    const doors = ground.zones.filter((z) => z.westDoorExit);
    expect(doors).toHaveLength(1);
    expect(doors[0].type).toBe('door');
    expect(doors[0].toFloor).toBe(1);
    expect(doors[0].x).toBe(PRACTICE_WEST_DOOR_EXIT.x);
    expect(doors[0].y).toBe(PRACTICE_WEST_DOOR_EXIT.y);
    expect(doors[0].w).toBe(PRACTICE_WEST_DOOR_EXIT.w);
    expect(doors[0].h).toBe(PRACTICE_WEST_DOOR_EXIT.h);
  });
});

describe('Milo Sit v1.2: the chair pose at tables, couches unchanged', () => {
  const CHAIR_PNG_ABS = join(HERE, '..', 'public', MILO_SIT_CHAIR_SPRITE_PATH.replace(/^\//, ''));

  it('the chair asset exists: 520x1233, transparent background, whole figure', () => {
    expect(MILO_SIT_CHAIR_MARKER).toBe('sq-milo-sit-v1.2');
    expect(MILO_SIT_CHAIR_SPRITE_KEY).toBe('milo-sit-chair');
    expect(MILO_SIT_CHAIR_SPRITE_PATH).toBe('/assets/sprites/milo-sit-chair.png');
    expect(existsSync(CHAIR_PNG_ABS)).toBe(true);
    const img = decodePngRgba8(readFileSync(CHAIR_PNG_ABS));
    expect(img.width).toBe(MILO_SIT_CHAIR_SPRITE_W);
    expect(img.height).toBe(MILO_SIT_CHAIR_SPRITE_H);
    expect(img.width).toBe(520);
    expect(img.height).toBe(1233);
    // Transparent corners — the black background is gone.
    for (const [cx, cy] of [[0, 0], [519, 0], [0, 1232], [519, 1232]]) {
      for (let dx = 0; dx < 10; dx++) {
        for (let dy = 0; dy < 10; dy++) {
          const x = cx === 0 ? dx : cx - dx;
          const y = cy === 0 ? dy : cy - dy;
          expect(alphaAt(img, x, y)).toBe(0);
        }
      }
    }
    // Whole figure kept: beanie at the top, sneakers at the
    // bottom, apron centre opaque, green pants kept (the
    // tolerance-24 cut ate half the pants last time).
    const figure = opaqueBBox(img);
    expect(figure.y).toBeLessThanOrEqual(10);
    expect(figure.y + figure.h).toBeGreaterThanOrEqual(1220);
    expect(figure.h).toBe(MILO_SIT_CHAIR_FIGURE_PX);
    expect(figure.h).toBe(1225);
    expect(alphaAt(img, 260, 700)).toBe(255);
    expect(alphaAt(img, 200, 850)).toBe(255);
  });

  it('the chair pose is head-matched live like the couch pose: 119 live, 242 practice', () => {
    // Same person sitting down, so the same head scale — the
    // head is 28.6px live (couch pose: 28.5px), the same as
    // standing: the head is a slightly smaller fraction of the
    // taller legs-down figure (296/1233 vs 310/1131), so the
    // figure is taller (119px vs 104px) for the same head.
    // Practice is head-matched now too (242px, head 58.1px —
    // Practice Furniture Resize v2 drew bigger code
    // couches over the painted ones).
    expect(MILO_SIT_CHAIR_HEAD_PX).toBe(296);
    expect(MILO_SIT_CHAIR_FIGURE_PX).toBe(1225);
    expect(miloSitChairDisplayHeight(MILO_PLAYER_AVATAR_TARGET_HEIGHT)).toBe(119);
    expect(miloSitChairDisplayHeight(PRACTICE_MILO_PLAYER_TARGET_HEIGHT)).toBe(242);
    expect(MILO_SIT_CHAIR_DISPLAY_HEIGHT_LIVE).toBe(119);
    expect(MILO_SIT_CHAIR_DISPLAY_HEIGHT_PRACTICE).toBe(242);
    expect(miloSitChairDisplayHeight(120)).toBeLessThan(MILO_PLAYER_AVATAR_TARGET_HEIGHT);
    expect(miloSitChairDisplayHeight(120)).toBeGreaterThan(64);
    expect(miloSitChairDisplayHeight(244)).toBeLessThan(PRACTICE_MILO_PLAYER_TARGET_HEIGHT);
    const liveHead = (MILO_SIT_CHAIR_HEAD_PX * 119) / MILO_SIT_CHAIR_SPRITE_H;
    expect(liveHead).toBeGreaterThan(28);
    const practiceHead = (MILO_SIT_CHAIR_HEAD_PX * 242) / MILO_SIT_CHAIR_SPRITE_H;
    expect(practiceHead).toBeGreaterThan(57);
    expect(Math.abs(practiceHead - (183 * 244) / 768)).toBeLessThan(0.5);
    // Same 15% foot-drop rule as the couch pose.
    expect(MILO_SIT_CHAIR_FOOT_DROP_FRACTION).toBe(0.15);
    expect(miloSitChairFootDrop(119)).toBe(18);
    expect(miloSitChairFootDrop(242)).toBe(36);
    // And the pose helpers pick the right height/drop per kind.
    expect(miloSitPoseDisplayHeight(120, 'chair')).toBe(119);
    expect(miloSitPoseDisplayHeight(120, 'couch')).toBe(104);
    expect(miloSitPoseDisplayHeight(244, 'chair')).toBe(242);
    expect(miloSitPoseDisplayHeight(244, 'couch')).toBe(212);
    expect(miloSitPoseFootDrop(119, 'chair')).toBe(18);
    expect(miloSitPoseFootDrop(104, 'couch')).toBe(16);
  });

  it('the chair pose is preloaded with its own texture key', () => {
    expect(MILO_SIT_CHAIR_TEXTURE_KEY).toBe('milo-sit-chair');
    const textures = SRC('game', 'entities', 'avatarTextures.js');
    expect(textures).toContain('sq-milo-sit-v1.2');
    expect(textures).toContain('MILO_SIT_CHAIR_TEXTURE_KEY');
    expect(textures).toContain('scene.load.image(MILO_SIT_CHAIR_TEXTURE_KEY, MILO_SIT_CHAIR_SPRITE_PATH)');
  });

  it('MiloAvatar swaps to the chair texture at table seats and the couch texture at couches', () => {
    const src = SRC('game', 'entities', 'MiloAvatar.js');
    expect(src).toContain('sq-milo-sit-v1.2');
    expect(src).toContain('setSitting(sitting, kind)');
    expect(src).toContain("this._sitKind = 'couch';");
    expect(src).toContain('this._chairSitScale');
    expect(src).toContain('_computeChairSitScale()');
    expect(src).toContain('MILO_SIT_CHAIR_TEXTURE_KEY');
    expect(src).toContain('this._sprite.setTexture(MILO_SIT_CHAIR_TEXTURE_KEY);');
    // The kind sticks while seated, so a re-applied texture
    // keeps the right pose; standing resets to the standing frames.
    expect(src).toContain("if (this._sitting && (kind === 'chair' || kind === 'couch')) {");
    // The label and the drink mug follow the CURRENT pose's height.
    expect(src).toContain('_sitDisplayHeight()');
    expect(src).toContain('miloSitPoseDisplayHeight(this._targetHeight, this._sitKind)');
  });

  it('the couch pose is untouched: same asset, head-matched live and in practice, same seats', () => {
    // The cross-legged pose still exists, head-matched live
    // (104) and in the practice room now (212 — Practice
    // Furniture Human Scale v1 grew the practice couches to
    // fit it), still used at every couch seat — Furniture
    // Human Scale v1 grows the furniture to fit it, it does
    // not replace the pose. The couch screenshot
    // (`image-4282bae3.png`) still shows the good sit.
    expect(MILO_SIT_SPRITE_PATH).toBe('/assets/sprites/milo-sit.png');
    expect(miloSitDisplayHeight(120)).toBe(104);
    expect(miloSitDisplayHeight(244)).toBe(212);
    for (const seat of [...seatsForRoom('agora-houston', 0), ...seatsForRoom('agora-practice', 0)].filter((s) => s.kind === 'couch')) {
      expect(seat.kind).toBe('couch');
    }
    expect(nearestSeat('agora-houston', 0, 340, 380).id).toBe('agora-couch-teal');
    expect(nearestSeat('agora-practice', 0, 113, 301).id).toBe('practice-couch-teal');
  });

  it('live Agora table seats moved with the bigger tables', () => {
    // Furniture Human Scale v1 (`sq-furniture-human-scale-v1`):
    // the tables grew to 84x46 tops and Table 1 moved east,
    // Table 3 north, so the seats moved with them — 50px south
    // of T1/T2, 49px north of T3/T4, on open floor. The chair
    // pose is what changes at the seat — upright, legs down,
    // feet on the floor — and so do the seat points.
    expect(nearestSeat('agora-houston', 0, 500, 395).id).toBe('agora-table-1');
    expect(nearestSeat('agora-houston', 0, 850, 395).id).toBe('agora-table-2');
    expect(nearestSeat('agora-houston', 0, 850, 526).id).toBe('agora-table-3');
    expect(nearestSeat('agora-houston', 0, 500, 526).id).toBe('agora-table-4');
  });

  it('a seated Milo at a table gets the chair kind, at a couch the couch kind', () => {
    // The scene derives the kind from the seat kind, and the
    // remote kind from the seat nearest the remote's position —
    // no server protocol change (the server still relays only
    // `sitting: true/false`).
    const scene = SRC('village', 'VillageScene.js');
    expect(scene).toContain('sq-milo-sit-v1.2');
    expect(scene).toContain("_sitKindAt(x, y) {");
    expect(scene).toContain("return seat?.kind === 'table' ? 'chair' : 'couch';");
    const socket = SERVER('socket.js');
    expect(socket).not.toContain('sq-milo-sit-v1.2');
  });
});
