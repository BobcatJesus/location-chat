// osmCap5Radius200.test.js — OSM Cap 5 + Radius 200 v1
// (`sq-osm-cap5-radius200-v1`).
//
// The user live-tested River Oaks (legend showed 10, he entered
// Starbucks from home) and asked for two tuning changes:
//   1. limit nearby places to just 5 (was 10);
//   2. expand the OSM pin's circle to 200m (was 100m) so a place
//      can be entered from farther away.
//
// These tests pin both values and the scope: the cap lives in
// osmPoiFilter.js, the radius lives in POI_RADIUS in MapView.jsx.
// NOTE (Entry Radius 200 Everywhere v1, `sq-entry-radius-200-everywhere-v1`,
// Dec 1): the scope pins below were SUPERSEDED on purpose — the user
// asked for 200m everywhere, so the featured rooms, the manual/community
// rooms and the app.jsx rooms fallback are all 200m now too. The two
// scope tests that used to pin "untouched" now pin the new 200m
// behavior instead. The authoritative-footprint match radius floor
// (100m) is a park GPS-matching number, not the OSM pin radius, and
// is unchanged.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { OSM_POI_CAP, filterAndCapPois } from '../src/village/osmPoiFilter.js';

const here = dirname(fileURLToPath(import.meta.url));
const mapSrc = readFileSync(join(here, '..', 'src', 'components', 'MapView.jsx'), 'utf8');
const appSrc = readFileSync(join(here, '..', 'src', 'components', 'app.jsx'), 'utf8');
const filterSrc = readFileSync(join(here, '..', 'src', 'village', 'osmPoiFilter.js'), 'utf8');

describe('the cap is 5', () => {
  it('OSM_POI_CAP is 5', () => {
    expect(OSM_POI_CAP).toBe(5);
  });

  it('a dense load returns exactly the 5 nearest gathering places', () => {
    const BASE_LAT = 29.75277;
    const BASE_LNG = -95.40755;
    const pois = Array.from({ length: 12 }, (_, i) => ({
      id: `g${i + 1}`,
      name: `g${i + 1}`,
      lat: BASE_LAT + 0.001 * (i + 1),
      lng: BASE_LNG,
      tags: { amenity: 'cafe' },
    }));
    const out = filterAndCapPois(pois, BASE_LAT, BASE_LNG);
    expect(out).toHaveLength(5);
    expect(out.map((p) => p.id)).toEqual(['g1', 'g2', 'g3', 'g4', 'g5']);
  });
});

describe('the OSM pin radius is 200m', () => {
  it('POI_RADIUS is 200 in MapView.jsx (aliases the shared entry radius)', () => {
    expect(mapSrc).toMatch(/const POI_RADIUS = ENTRY_RADIUS_METERS;/);
    expect(mapSrc).toContain("import { ENTRY_RADIUS_METERS, resolveEntryRadius } from '../village/roomRadius.js';");
    expect(mapSrc).not.toMatch(/const POI_RADIUS = 100;/);
    expect(mapSrc).not.toMatch(/const POI_RADIUS = 200; \/\/ metres/);
  });

  it('OSM POIs carry POI_RADIUS as their radiusMeters', () => {
    expect(mapSrc).toContain('radiusMeters: POI_RADIUS,');
  });

  it('the pin circle and lit/dim check use that radiusMeters', () => {
    // addPin draws the Leaflet circle from the passed radius
    // and marks the pin lit when the player is inside it.
    expect(mapSrc).toContain('radius: radiusMeters, color, fillColor: color,');
    expect(mapSrc).toContain('const inRange = dist <= radiusMeters;');
  });
});

describe('scope: 200m everywhere supersedes the old per-type radii', () => {
  it('manual/community rooms now resolve through the shared entry radius (no loc.radius || 50 left)', () => {
    // Two addPin call sites for manual/community rooms — both
    // now resolve the room radius through resolveEntryRadius, so
    // the drawn circle matches the 200m entry gate.
    const manualPins = mapSrc.match(/resolveEntryRadius\(loc\.radiusMeters \?\? loc\.radius\)/g) || [];
    expect(manualPins.length).toBe(2);
    expect(mapSrc).not.toContain('loc.radius || 50');
  });

  it('featured rooms still carry their own radiusMeters', () => {
    expect(mapSrc).toContain('room.radiusMeters,');
  });

  it('the app.jsx rooms fallback is now the shared entry radius, not 100', () => {
    expect(appSrc).toContain('radiusMeters: r.radiusMeters || r.radius || ENTRY_RADIUS_METERS');
    expect(appSrc).not.toContain('radiusMeters: r.radiusMeters || r.radius || 100');
  });

  it('the authoritative-footprint match radius floor is still 100m', () => {
    // Park GPS matching, not the OSM pin radius.
    expect(mapSrc).toContain('matchRadiusMeters: Math.max(100, Number(feature?.properties?.matchRadiusMeters || 320))');
  });

  it('the 40m manual-room dedupe and the 1000m fetch radius are unchanged', () => {
    expect(mapSrc).toContain('fetchNearbyPOIs(lat, lng, 1000)');
    expect(mapSrc).toContain('getDistanceMeters(poi.lat, poi.lng, rlat, rlng) < 40');
  });
});

describe('every touched file carries the kit marker', () => {
  it('osmPoiFilter.js, MapView.jsx, and the test files carry sq-osm-cap5-radius200-v1', () => {
    expect(filterSrc).toContain('sq-osm-cap5-radius200-v1');
    expect(mapSrc).toContain('sq-osm-cap5-radius200-v1');
    expect(readFileSync(join(here, 'osmCap5Radius200.test.js'), 'utf8'))
      .toContain('sq-osm-cap5-radius200-v1');
    expect(readFileSync(join(here, 'osmCapFilter.test.js'), 'utf8'))
      .toContain('sq-osm-cap5-radius200-v1');
    expect(readFileSync(join(here, 'riverOaksPreview.test.js'), 'utf8'))
      .toContain('sq-osm-cap5-radius200-v1');
  });
});
