// entryRadius200Everywhere.test.js — Entry Radius 200 Everywhere v1
// (`sq-entry-radius-200-everywhere-v1`).
//
// The user asked (Dec 1) for the 200m entry radius to apply
// everywhere: every pin's circle is 200m and every room is
// enterable from 200m away — OSM pins, featured rooms, community
// rooms, and home rooms alike. Before this kit the 200m only ever
// applied to OSM pins; community rooms defaulted to 60m, home
// rooms to 60m, featured rooms to their own 50–320m, and the
// manual-room circles on the map were drawn at loc.radius || 50.
//
// These tests pin the one shared constant, every room type
// resolving to 200, the old-default mapping (a stored 50/60 is
// the old default, not a choice), and the scope: the entry gate,
// the fetch radius, the OSM cap, the bookshops filter and the
// River Oaks preview are all unchanged.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ENTRY_RADIUS_METERS, resolveEntryRadius } from '../src/village/roomRadius.js';
import { ROOMS, createUserRoom } from '../rooms/rooms.js';
import { HOME_ROOM_RADIUS } from '../src/village/homeStorage.js';
import { OSM_POI_CAP } from '../src/village/osmPoiFilter.js';

const here = dirname(fileURLToPath(import.meta.url));
const mapSrc = readFileSync(join(here, '..', 'src', 'components', 'MapView.jsx'), 'utf8');
const appSrc = readFileSync(join(here, '..', 'src', 'components', 'app.jsx'), 'utf8');
const roomsSrc = readFileSync(join(here, '..', 'rooms', 'rooms.js'), 'utf8');
const homeSrc = readFileSync(join(here, '..', 'src', 'village', 'homeStorage.js'), 'utf8');
const filterSrc = readFileSync(join(here, '..', 'src', 'village', 'osmPoiFilter.js'), 'utf8');
const radiusSrc = readFileSync(join(here, '..', 'src', 'village', 'roomRadius.js'), 'utf8');

describe('the shared entry radius is 200', () => {
  it('ENTRY_RADIUS_METERS is 200', () => {
    expect(ENTRY_RADIUS_METERS).toBe(200);
  });

  it('there is exactly one source for 200 — no bare 200 literals drive a room radius', () => {
    // POI_RADIUS aliases the constant, HOME_ROOM_RADIUS aliases
    // it, and the featured rooms reference it by name.
    expect(mapSrc).toContain('const POI_RADIUS = ENTRY_RADIUS_METERS;');
    expect(homeSrc).toContain('export const HOME_ROOM_RADIUS = ENTRY_RADIUS_METERS;');
    expect(roomsSrc).toContain('radiusMeters: ENTRY_RADIUS_METERS,');
  });
});

describe('resolveEntryRadius: old defaults become 200, real choices win', () => {
  it('missing / non-numeric / non-positive resolves to 200', () => {
    expect(resolveEntryRadius(undefined)).toBe(200);
    expect(resolveEntryRadius(null)).toBe(200);
    expect(resolveEntryRadius(0)).toBe(200);
    expect(resolveEntryRadius(-10)).toBe(200);
    expect(resolveEntryRadius('nope')).toBe(200);
  });

  it('the old defaults (50 server, 60 client) resolve to 200', () => {
    // A stored 50/60 is the old default, never a radius anyone
    // chose — there is no UI for picking one. Rooms created
    // before this kit stored 60 (or 50 via the server default).
    expect(resolveEntryRadius(50)).toBe(200);
    expect(resolveEntryRadius(60)).toBe(200);
    expect(resolveEntryRadius('60')).toBe(200);
  });

  it('any other stored radius is a real explicit choice and wins', () => {
    expect(resolveEntryRadius(150)).toBe(150);
    expect(resolveEntryRadius(200)).toBe(200);
    expect(resolveEntryRadius(320)).toBe(320);
  });
});

describe('every room type reports 200', () => {
  // Agora Practice Room v1 (`sq-practice-room-v1`): the
  // practice room is the 12th featured room, also 200m — the
  // count pins the roster, so it grows by one with this kit.
  it('every featured room in ROOMS is 200m (all 12)', () => {
    expect(ROOMS.length).toBe(12);
    for (const room of ROOMS) {
      expect(room.radiusMeters).toBe(200);
    }
    // The two that used to be WIDER than 200 shrink to it —
    // the user asked for 200 everywhere, uniformly.
    expect(ROOMS.find((r) => r.id === 'hermann-park').radiusMeters).toBe(200);
    expect(ROOMS.find((r) => r.id === 'shepherd-park').radiusMeters).toBe(200);
    expect(ROOMS.find((r) => r.id === 'agora-houston').radiusMeters).toBe(200);
    expect(ROOMS.find((r) => r.id === 'agora-practice').radiusMeters).toBe(200);
  });

  it('a new user-created room defaults to 200, an explicit radius still wins', () => {
    const def = createUserRoom({ id: 'radius200-default', name: 'D', lat: 1, lng: 1 });
    expect(def.radiusMeters).toBe(200);
    const explicit = createUserRoom({ id: 'radius200-explicit', name: 'E', lat: 2, lng: 2, radiusMeters: 150 });
    expect(explicit.radiusMeters).toBe(150);
  });

  it('HOME_ROOM_RADIUS is 200', () => {
    expect(HOME_ROOM_RADIUS).toBe(200);
  });

  it('a stored community room with the old 60m radius resolves to 200', () => {
    // The shape the server returns for a community location.
    expect(resolveEntryRadius(60)).toBe(200);
    // And normalizeCommunityRoom routes through it (source pin).
    expect(appSrc).toContain('radiusMeters: resolveEntryRadius(room.radius ?? room.radiusMeters),');
  });
});

describe('the map draws the same 200m the gate enforces', () => {
  it('OSM pins carry POI_RADIUS as their radiusMeters', () => {
    expect(mapSrc).toContain('radiusMeters: POI_RADIUS,');
  });

  it('both manual/community pin sites resolve the room radius (no loc.radius || 50 left)', () => {
    const manualPins = mapSrc.match(/resolveEntryRadius\(loc\.radiusMeters \?\? loc\.radius\)/g) || [];
    expect(manualPins.length).toBe(2);
    expect(mapSrc).not.toContain('loc.radius || 50');
  });

  it('new community rooms are created at 200m (POST body and createUserRoom call)', () => {
    expect(appSrc).toContain('radius: ENTRY_RADIUS_METERS, category: cat.id,');
    expect(appSrc).toContain('radiusMeters: ENTRY_RADIUS_METERS, contributor: contributorName,');
  });

  it('the app.jsx rooms fallback to MapView is the shared entry radius', () => {
    expect(appSrc).toContain('radiusMeters: r.radiusMeters || r.radius || ENTRY_RADIUS_METERS');
  });
});

describe('scope: the gate, the fetch, the cap, the filter and the preview are unchanged', () => {
  it('the entry gate logic is untouched — it reads room.radiusMeters', () => {
    expect(appSrc).toContain('if (distance <= room.radiusMeters) return { room, distance: Math.round(distance) };');
    expect(roomsSrc).toContain('if (distance <= room.radiusMeters) {');
  });

  it('the nearby-places fetch radius is still 1000m', () => {
    expect(mapSrc).toContain('fetchNearbyPOIs(lat, lng, 1000)');
  });

  it('the OSM cap is still 5', () => {
    expect(OSM_POI_CAP).toBe(5);
  });

  it('the bookshops filter is still in place', () => {
    expect(filterSrc).toContain('sq-bookshops-gathering-v1');
  });

  it('the River Oaks preview is untouched', () => {
    expect(mapSrc).toContain('sq-river-oaks-preview-v1');
    expect(appSrc).toContain('sq-river-oaks-preview-v1');
  });

  it('the footprint/indoor radius derivation is untouched', () => {
    expect(appSrc).toContain('const radiusMeters = Math.max(40, Math.min(260, Number(roomSeed?.radiusMeters ?? roomSeed?.radius ?? 90) || 90));');
  });
});

describe('every touched file carries the kit marker', () => {
  it('roomRadius.js, rooms.js, homeStorage.js, MapView.jsx, app.jsx and the tests carry sq-entry-radius-200-everywhere-v1', () => {
    expect(radiusSrc).toContain('sq-entry-radius-200-everywhere-v1');
    expect(roomsSrc).toContain('sq-entry-radius-200-everywhere-v1');
    expect(homeSrc).toContain('sq-entry-radius-200-everywhere-v1');
    expect(mapSrc).toContain('sq-entry-radius-200-everywhere-v1');
    expect(appSrc).toContain('sq-entry-radius-200-everywhere-v1');
    expect(readFileSync(join(here, 'entryRadius200Everywhere.test.js'), 'utf8'))
      .toContain('sq-entry-radius-200-everywhere-v1');
    expect(readFileSync(join(here, 'rooms.test.js'), 'utf8'))
      .toContain('sq-entry-radius-200-everywhere-v1');
    expect(readFileSync(join(here, 'homeStorage.test.js'), 'utf8'))
      .toContain('sq-entry-radius-200-everywhere-v1');
    expect(readFileSync(join(here, 'osmCap5Radius200.test.js'), 'utf8'))
      .toContain('sq-entry-radius-200-everywhere-v1');
  });
});
