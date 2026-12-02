// snowPatches.test.js — Snow Patches v1 (`sq-snow-patches-v1`).
//
// These tests cover the pure module only: the park gate (not
// every outdoor room — Downtown Plaza is outdoor but not a
// park), the November + December gate (shared with snowfall),
// the `?snow=` override, deterministic placement (same park,
// same patches, every visit), and placement that stays inside
// the room and clear of solid furniture. The visual drawing
// itself has no unit tests — the live check in a park in
// December is the real verification for it.

import { describe, it, expect } from 'vitest';
import {
  isParkRoom,
  shouldShowSnowPatches,
  hashRoomSeed,
  mulberry32,
  generateSnowPatches,
  pointInSolid,
  placeSnowPatches,
  SNOW_PATCH_COUNT,
  SNOW_PATCH_RX_MIN,
  SNOW_PATCH_RX_MAX,
  SNOW_PATCH_RY_MIN,
  SNOW_PATCH_RY_MAX,
} from '../src/village/snowPatches.js';

// Midday Chicago times, so the UTC/Chicago offset can never
// flip the month on us.
const DEC_15 = new Date('2026-12-15T12:00:00-06:00');
const NOV_30 = new Date('2026-11-30T12:00:00-06:00');
const OCT_31 = new Date('2026-10-31T12:00:00-05:00');
const JAN_05 = new Date('2027-01-05T12:00:00-06:00');
const JUL_04 = new Date('2026-07-04T12:00:00-05:00');

describe('isParkRoom', () => {
  it('featured parks count (amenity park)', () => {
    expect(isParkRoom('shepherd-park', 'Shepherd Park', 'park', '')).toBe(true);
    expect(isParkRoom('hermann-park', 'Hermann Park', 'park', '')).toBe(true);
    expect(isParkRoom('forest-gate', 'Forest Gate', 'park', '')).toBe(true);
  });
  it('an OSM park counts via its amenity tag', () => {
    expect(isParkRoom('osm-12345', 'Live Oak Park', 'park', '')).toBe(true);
  });
  it('a room named like a park counts even without the tag', () => {
    expect(isParkRoom('osm-999', 'Memorial Park', '', '')).toBe(true);
    expect(isParkRoom('geo-29.7--95.4', 'Buffalo Bayou Park', '', '')).toBe(true);
  });
  it('the Agora does not count', () => {
    expect(isParkRoom('agora-houston', 'Agora', 'cafe', '')).toBe(false);
  });
  it('Downtown Plaza is outdoor but not a park', () => {
    expect(isParkRoom('downtown-hub', 'Downtown Plaza', '', '')).toBe(false);
  });
  it('a bar or shop does not count', () => {
    expect(isParkRoom('asgard-games', 'Asgard Games', 'games', '')).toBe(false);
    expect(isParkRoom('osm-2180297848', 'Barnes & Noble', 'books', 'books')).toBe(false);
  });
  it('a name that merely contains "park" as part of another word does not count', () => {
    expect(isParkRoom('x', 'Parking Lot', '', '')).toBe(false);
    expect(isParkRoom('x', 'Sparkle Cafe', '', '')).toBe(false);
  });
});

describe('shouldShowSnowPatches', () => {
  it('shows in a park in December', () => {
    expect(shouldShowSnowPatches({ park: true, date: DEC_15 })).toBe(true);
  });
  it('shows in a park in November', () => {
    expect(shouldShowSnowPatches({ park: true, date: NOV_30 })).toBe(true);
  });
  it('does not show in a park in October', () => {
    expect(shouldShowSnowPatches({ park: true, date: OCT_31 })).toBe(false);
  });
  it('does not show in a park in January', () => {
    expect(shouldShowSnowPatches({ park: true, date: JAN_05 })).toBe(false);
  });
  it('does not show in a non-park room even in December', () => {
    expect(shouldShowSnowPatches({ park: false, date: DEC_15 })).toBe(false);
  });
  it('the override wins both ways (same as snowfall)', () => {
    expect(shouldShowSnowPatches({ park: false, date: JUL_04, override: true })).toBe(true);
    expect(shouldShowSnowPatches({ park: true, date: DEC_15, override: false })).toBe(false);
  });
});

describe('deterministic placement', () => {
  const bounds = { x: 0, y: 0, w: 1600, h: 900 };

  it('same room, same patches — every time', () => {
    const a = generateSnowPatches('shepherd-park', bounds);
    const b = generateSnowPatches('shepherd-park', bounds);
    expect(b).toEqual(a);
  });
  it('different parks get different patches', () => {
    const a = generateSnowPatches('shepherd-park', bounds);
    const b = generateSnowPatches('hermann-park', bounds);
    expect(b).not.toEqual(a);
  });
  it('the seed and PRNG are deterministic on their own', () => {
    expect(hashRoomSeed('shepherd-park')).toBe(hashRoomSeed('shepherd-park'));
    expect(hashRoomSeed('shepherd-park')).not.toBe(hashRoomSeed('hermann-park'));
    const first = mulberry32(42);
    const second = mulberry32(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });
  it('generates the requested count, inside the bounds, at little-patch sizes', () => {
    const patches = generateSnowPatches('shepherd-park', bounds);
    expect(patches).toHaveLength(SNOW_PATCH_COUNT);
    for (const p of patches) {
      expect(p.x).toBeGreaterThanOrEqual(bounds.x);
      expect(p.x).toBeLessThanOrEqual(bounds.x + bounds.w);
      expect(p.y).toBeGreaterThanOrEqual(bounds.y);
      expect(p.y).toBeLessThanOrEqual(bounds.y + bounds.h);
      expect(p.rx).toBeGreaterThanOrEqual(SNOW_PATCH_RX_MIN);
      expect(p.rx).toBeLessThanOrEqual(SNOW_PATCH_RX_MAX);
      expect(p.ry).toBeGreaterThanOrEqual(SNOW_PATCH_RY_MIN);
      expect(p.ry).toBeLessThanOrEqual(SNOW_PATCH_RY_MAX);
      expect(p.blobs.length).toBeGreaterThanOrEqual(3);
    }
  });
  it('zero count means zero patches', () => {
    expect(generateSnowPatches('shepherd-park', bounds, 0)).toEqual([]);
  });
});

describe('placeSnowPatches', () => {
  const bounds = { x: 0, y: 0, w: 1600, h: 900 };

  it('places the full count when nothing blocks', () => {
    const placed = placeSnowPatches('shepherd-park', bounds, {});
    expect(placed).toHaveLength(SNOW_PATCH_COUNT);
  });
  it('drops patches whose centre is inside a solid rect (furniture, pond)', () => {
    const all = generateSnowPatches('shepherd-park', bounds, SNOW_PATCH_COUNT * 3);
    const first = all[0];
    const solids = [{
      left: first.x - 10, top: first.y - 10,
      right: first.x + 10, bottom: first.y + 10,
    }];
    const placed = placeSnowPatches('shepherd-park', bounds, { solids });
    expect(placed).not.toContainEqual(first);
    expect(placed.length).toBeLessThanOrEqual(SNOW_PATCH_COUNT);
  });
  it('drops patches outside the room polygon', () => {
    const placed = placeSnowPatches('shepherd-park', bounds, {
      isInside: (x) => x < 800, // only the west half is inside
    });
    expect(placed.length).toBeGreaterThan(0);
    for (const p of placed) expect(p.x).toBeLessThan(800);
  });
  it('a solid pad keeps patches clear of furniture feet', () => {
    const all = generateSnowPatches('shepherd-park', bounds, SNOW_PATCH_COUNT * 3);
    const first = all[0];
    // Solid ends 10px from the centre; a 24px pad still excludes it.
    const solids = [{
      left: first.x + 11, top: first.y - 10,
      right: first.x + 30, bottom: first.y + 10,
    }];
    const placed = placeSnowPatches('shepherd-park', bounds, { solids, solidPad: 24 });
    expect(placed).not.toContainEqual(first);
  });
});

describe('pointInSolid', () => {
  it('detects points inside and outside rects', () => {
    const solids = [{ left: 100, top: 100, right: 200, bottom: 200 }];
    expect(pointInSolid(150, 150, solids)).toBe(true);
    expect(pointInSolid(50, 50, solids)).toBe(false);
    expect(pointInSolid(150, 150, solids, 60)).toBe(true);
    expect(pointInSolid(250, 150, solids, 60)).toBe(true); // pad reaches it
    expect(pointInSolid(250, 150, solids, 10)).toBe(false);
  });
  it('ignores malformed rects', () => {
    expect(pointInSolid(150, 150, [{ left: 100 }])).toBe(false);
    expect(pointInSolid(150, 150, [])).toBe(false);
  });
});

describe('decorative only', () => {
  it('patch data carries position and shape only — no collision or interaction payload', () => {
    const patches = generateSnowPatches('shepherd-park', { x: 0, y: 0, w: 1600, h: 900 });
    for (const p of patches) {
      expect(Object.keys(p).sort()).toEqual(['blobs', 'rx', 'ry', 'x', 'y']);
      for (const blob of p.blobs) {
        expect(Object.keys(blob).sort()).toEqual(['dx', 'dy', 'rx', 'ry']);
      }
      expect(p.solid).toBeUndefined();
      expect(p.interact).toBeUndefined();
      expect(p.clickable).toBeUndefined();
    }
  });
});
