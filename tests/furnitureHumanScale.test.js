// Furniture Human Scale v1 (`sq-furniture-human-scale-v1`).
//
// The user's point, Dec 2: "i don't see how the head match
// should work, if you decrease the rest of the body. if the
// problem is furniture scale, can't we fix the size of the
// couches and chairs?"
//
// He is right. When a person sits, the legs fold — the total
// figure gets shorter, but the HEAD stays the same size. The
// v1.1 sit pose shrank the WHOLE figure (head included, 80px
// live, head 22px vs 28.6px standing) to fit a 60px couch
// built for ~52px chibis, which read as shrinking. The fix is
// the furniture: the live Agora couches and chairs are
// human-scale now, so the sit figure can be head-matched.
//
// Head math (pixel-measured, see miloState.js):
//   standing head 183/768 of the frame = 28.6px at 120 live
//   (58.1px at 244 practice)
//   couch-sit head 310/1131 of the frame -> 104px live for the
//   same 28.5px head
//   chair-sit head 296/1233 of the frame -> 119px live for the
//   same 28.6px head
//
// Practice room: the furniture is PAINTED in the reference
// image and cannot grow, so practice keeps the couch-fit 110
// (head 30px vs 58.1px standing) — stated plainly, not hidden.
// The live Agora is where the scale fix applies.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { agora } from '../src/village/layouts/agora.js';
import { agoraPractice } from '../src/village/layouts/agoraPractice.js';
import {
  MILO_PLAYER_AVATAR_TARGET_HEIGHT,
  PRACTICE_MILO_PLAYER_TARGET_HEIGHT,
} from '../src/village/miloState.js';
import {
  MILO_SIT_CHAIR_DISPLAY_HEIGHT_LIVE,
  MILO_SIT_CHAIR_DISPLAY_HEIGHT_PRACTICE,
  MILO_SIT_CHAIR_HEAD_PX,
  MILO_SIT_CHAIR_SPRITE_H,
  MILO_SIT_DISPLAY_HEIGHT_LIVE,
  MILO_SIT_DISPLAY_HEIGHT_PRACTICE,
  MILO_SIT_HEAD_PX,
  MILO_SIT_LIVE_COUCH_H,
  MILO_SIT_SPRITE_H,
  miloSitChairDisplayHeight,
  miloSitDisplayHeight,
} from '../src/village/miloState.js';
import { seatsForRoom } from '../src/village/seats.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = (...p) => fs.readFileSync(path.join(__dirname, '..', 'src', ...p), 'utf8');

describe('furniture human scale: the live couches grew', () => {
  it('teal couch and mustard chair are 220x100, not 200x60', () => {
    const ground = agora.floors[0];
    const couches = ground.zones.filter((z) => z.type === 'couch');
    expect(couches).toHaveLength(2);
    expect([couches[0].x, couches[0].y, couches[0].w, couches[0].h]).toEqual([230, 330, 220, 100]);
    expect([couches[1].x, couches[1].y, couches[1].w, couches[1].h]).toEqual([230, 450, 220, 100]);
    // A 120px standing Milo fits ON them now, not over them:
    // the couch is ~83% of her standing height.
    expect(220 / MILO_PLAYER_AVATAR_TARGET_HEIGHT).toBeGreaterThan(1.5);
    expect(100 / MILO_PLAYER_AVATAR_TARGET_HEIGHT).toBeGreaterThan(0.8);
  });

  it('the cafe tables grew to 84x46 tops and moved with the furniture', () => {
    const ground = agora.floors[0];
    const tables = ground.zones.filter((z) => z.type === 'cafe_table');
    expect(tables).toHaveLength(4);
    expect(tables.map((t) => [t.x, t.y])).toEqual([
      [500, 345], [850, 345], [850, 575], [500, 575],
    ]);
    const room = SRC('village', 'RoomLayout.js');
    expect(room).toContain('FURNITURE_HUMAN_SCALE_MARKER');
    // Pedestal top 84x46, not 60x38; inner ellipse 56x30.
    expect(room).toContain('fillEllipse(x, y - 8, 84, 46)');
    expect(room).toContain('strokeEllipse(x, y - 8, 56, 30)');
    const puzzle = SRC('village', 'PuzzleQuest.js');
    expect(puzzle).toContain('FURNITURE_HUMAN_SCALE_MARKER');
    expect(puzzle).toContain('fillEllipse(0, -8, 84, 46)');
  });

  it('the bigger furniture did not swallow its neighbours', () => {
    const ground = agora.floors[0];
    const zones = ground.zones;
    const teal = zones.find((z) => z.type === 'couch');
    const mustard = zones.filter((z) => z.type === 'couch')[1];
    const tables = zones.filter((z) => z.type === 'cafe_table');
    const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x
      && a.y < b.y + b.h && a.y + a.h > b.y;
    // Couches do not overlap any table.
    for (const t of tables) {
      expect(overlaps(teal, { ...t, w: 84, h: 46, x: t.x - 42, y: t.y - 8 })).toBe(false);
      expect(overlaps(mustard, { ...t, w: 84, h: 46, x: t.x - 42, y: t.y - 8 })).toBe(false);
    }
    // Couches do not overlap each other, the stairs, or the SW plant.
    expect(overlaps(teal, mustard)).toBe(false);
    const stairs = zones.find((z) => z.type === 'stairs');
    expect([stairs.x, stairs.y, stairs.w, stairs.h]).toEqual([215, 555, 70, 95]);
    expect(overlaps(teal, stairs)).toBe(false);
    expect(overlaps(mustard, stairs)).toBe(false);
    const plant = zones.find((z) => z.type === 'plant' && z.x === 300);
    expect([plant.x, plant.y, plant.w, plant.h]).toEqual([300, 570, 48, 48]);
    expect(overlaps(teal, plant)).toBe(false);
    expect(overlaps(mustard, plant)).toBe(false);
    // The west door's angled strip still ends where the couch
    // begins (y330), so the exit stays walkable.
    const door = zones.find((z) => z.type === 'door');
    expect(door).toBeDefined();
    expect(teal.y).toBe(330);
  });

  it('the seats moved onto the bigger furniture', () => {
    const seats = seatsForRoom('agora-houston', 0);
    expect(seats).toHaveLength(6);
    const byId = Object.fromEntries(seats.map((s) => [s.id, s]));
    expect([byId['agora-couch-teal'].x, byId['agora-couch-teal'].y]).toEqual([340, 380]);
    expect([byId['agora-couch-mustard'].x, byId['agora-couch-mustard'].y]).toEqual([340, 500]);
    expect([byId['agora-table-1'].x, byId['agora-table-1'].y]).toEqual([500, 395]);
    expect([byId['agora-table-2'].x, byId['agora-table-2'].y]).toEqual([850, 395]);
    expect([byId['agora-table-3'].x, byId['agora-table-3'].y]).toEqual([850, 526]);
    expect([byId['agora-table-4'].x, byId['agora-table-4'].y]).toEqual([500, 526]);
    // Couch seats sit at the couch centres; table seats sit
    // 49-50px off their table centres, on open floor.
    const ground = agora.floors[0];
    for (const couch of ground.zones.filter((z) => z.type === 'couch')) {
      const seat = seats.find((s) => s.kind === 'couch'
        && s.x === couch.x + couch.w / 2 && s.y === couch.y + couch.h / 2);
      expect(seat).toBeDefined();
    }
  });
});

describe('furniture human scale: Milo sits head-matched', () => {
  it('the couch sit head equals the standing head, live', () => {
    // Standing head 183/768 of the frame at 120 = 28.6px.
    // Couch-sit head 310/1131 of the frame at 104 = 28.5px.
    // Same head, shorter figure — because the legs folded.
    const standingHead = (183 * 120) / 768;
    const sitHead = (MILO_SIT_HEAD_PX * MILO_SIT_DISPLAY_HEIGHT_LIVE) / MILO_SIT_SPRITE_H;
    expect(MILO_SIT_DISPLAY_HEIGHT_LIVE).toBe(104);
    expect(miloSitDisplayHeight(120)).toBe(104);
    expect(Math.abs(sitHead - standingHead)).toBeLessThan(0.5);
    expect(MILO_SIT_DISPLAY_HEIGHT_LIVE).toBeLessThan(120);
  });

  it('the chair sit head equals the standing head, live', () => {
    // Chair-sit head 296/1233 of the frame at 119 = 28.6px —
    // the same head as standing, on a taller (legs-down) figure.
    const standingHead = (183 * 120) / 768;
    const sitHead = (MILO_SIT_CHAIR_HEAD_PX * MILO_SIT_CHAIR_DISPLAY_HEIGHT_LIVE) / MILO_SIT_CHAIR_SPRITE_H;
    expect(MILO_SIT_CHAIR_DISPLAY_HEIGHT_LIVE).toBe(119);
    expect(miloSitChairDisplayHeight(120)).toBe(119);
    expect(Math.abs(sitHead - standingHead)).toBeLessThan(0.5);
    expect(MILO_SIT_CHAIR_DISPLAY_HEIGHT_LIVE).toBeLessThan(120);
  });

  it('the seated figure fits the enlarged couch: head above the back, feet on the floor', () => {
    // Live couch (230,330,220x100), seat centre (340,380).
    // Head top 292: 38px above the back (y330). Feet 396:
    // on the floor in front of the couch front (y430).
    const seat = seatsForRoom('agora-houston', 0).find((s) => s.id === 'agora-couch-teal');
    const sitHeight = miloSitDisplayHeight(120);
    const footDrop = Math.round(sitHeight * 0.15);
    const headTop = seat.y + footDrop - sitHeight;
    expect(330 - headTop).toBeGreaterThanOrEqual(20);
    expect(330 - headTop).toBeLessThanOrEqual(45);
    expect(seat.y + footDrop).toBeLessThanOrEqual(430);
    // And she is not towering over it: sit height is ~1.0x
    // the couch height (v1 was 1.73x).
    expect(sitHeight / MILO_SIT_LIVE_COUCH_H).toBeLessThan(1.1);
  });

  it('standing Milo is unchanged: 120 live, 244 practice', () => {
    expect(MILO_PLAYER_AVATAR_TARGET_HEIGHT).toBe(120);
    expect(PRACTICE_MILO_PLAYER_TARGET_HEIGHT).toBe(244);
  });

  it('the practice room is the honest exception: painted furniture, couch-fit sit', () => {
    // The practice couch is painted in the reference image —
    // it cannot grow — so practice keeps the 110 couch-fit sit
    // (head 30px vs 58.1px standing). The practice seats and
    // zones are untouched by this kit.
    expect(MILO_SIT_DISPLAY_HEIGHT_PRACTICE).toBe(110);
    expect(MILO_SIT_CHAIR_DISPLAY_HEIGHT_PRACTICE).toBe(110);
    expect(miloSitDisplayHeight(244)).toBe(110);
    expect(miloSitChairDisplayHeight(244)).toBe(110);
    const practiceCouch = agoraPractice.floors[0].zones.find((z) => z.type === 'couch');
    expect([practiceCouch.x, practiceCouch.y, practiceCouch.w, practiceCouch.h])
      .toEqual([11, 245, 176, 107]);
    const seats = seatsForRoom('agora-practice', 0);
    expect(seats.find((s) => s.id === 'practice-couch-teal')).toMatchObject({ x: 99, y: 298 });
  });
});

describe('furniture human scale: marker and scope', () => {
  it('the marker is in every changed source file', () => {
    for (const file of [
      ['village', 'layouts', 'agora.js'],
      ['village', 'RoomLayout.js'],
      ['village', 'PuzzleQuest.js'],
      ['village', 'puzzleState.js'],
      ['village', 'miloState.js'],
      ['village', 'seats.js'],
    ]) {
      expect(SRC(...file)).toContain('sq-furniture-human-scale-v1');
    }
  });

  it('upstairs and patio furniture are untouched (out of scope)', () => {
    // Only the ground floor grew. Upstairs keeps its old
    // 200x60 couches and its 2 tables — the same chibi-scale
    // furniture as before this kit, not the new 220x100.
    const upstairs = agora.floors.find((f) => f.id === 'upstairs');
    expect(upstairs.zones.filter((z) => z.type === 'cafe_table')).toHaveLength(2);
    const couches = upstairs.zones.filter((z) => z.type === 'couch');
    expect(couches).toHaveLength(2);
    for (const couch of couches) {
      expect([couch.w, couch.h]).toEqual([200, 60]);
    }
  });
});
