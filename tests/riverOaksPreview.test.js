// riverOaksPreview.test.js — River Oaks Preview v1
// (`sq-river-oaks-preview-v1`).
//
// OSM Cap 5 + Radius 200 v1 (`sq-osm-cap5-radius200-v1`): the
// cap is now 5 (was 10) and the OSM pin entry radius is 200m
// (was 100m) — the user live-tested River Oaks and asked for
// both changes.
//
// The user is stuck at home and the Chrome DevTools Sensors
// geolocation override does not work for this app, so the
// landing page gets a River Oaks Shopping Center shortcut that
// centers the map on the Barnes & Noble there and loads that
// area's OSM pins — the same fetchNearbyPOIs path, so the cap
// (nearest 5 gathering places) applies exactly as it would
// on site.
//
// TEMPORARY testing arrangement: while the preview is active,
// the GPS entry gate is off for River Oaks shops — entry
// checks measure from the preview center instead of the real
// GPS location, so a River Oaks OSM pin can be entered from
// home. These tests pin that behaviour both ways: previewing
// → enterable, preview cleared → refused as too far. The real
// GPS location is never changed; the bypass is scoped to the
// preview only (River Oaks is NOT in OPEN_ACCESS_ROOM_IDS).
//
// The center is the Barnes & Noble, 2030 W. Gray St, Houston,
// TX 77019 (store locator) — NOT the generic 1973 W Gray St
// shopping-center address from the first draft of the spec.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  RIVER_OAKS_CENTER,
  RIVER_OAKS_PREVIEW_LABEL,
  isPreviewActive,
  resolveEffectiveLocation,
  entryDistanceCheck,
} from '../src/village/riverOaksPreview.js';
import { filterAndCapPois, OSM_POI_CAP } from '../src/village/osmPoiFilter.js';

const here = dirname(fileURLToPath(import.meta.url));
const appSrc = readFileSync(join(here, '..', 'src', 'components', 'app.jsx'), 'utf8');
const mapSrc = readFileSync(join(here, '..', 'src', 'components', 'MapView.jsx'), 'utf8');
const accessSrc = readFileSync(join(here, '..', 'src', 'accessPolicy.js'), 'utf8');
const previewSrc = readFileSync(join(here, '..', 'src', 'village', 'riverOaksPreview.js'), 'utf8');

// The user's real GPS location for the refusal tests: his
// home area (Candlelight Lane, Houston), ~4km from the
// Barnes & Noble — far outside any room's entry radius.
const HOME_GPS = { latitude: 29.76, longitude: -95.45 };
// A River Oaks OSM pin ~50m north of the Barnes & Noble.
const RIVER_OAKS_PIN = { lat: RIVER_OAKS_CENTER.lat + 0.00045, lng: RIVER_OAKS_CENTER.lng };
// OSM Cap 5 + Radius 200 v1 (`sq-osm-cap5-radius200-v1`): the
// OSM pin entry radius is 200m (was 100m) — POI_RADIUS in
// MapView.jsx. The boundary test below pins it: a pin ~134m
// away is allowed (it would be refused at the old 100m), and
// a pin ~278m away is refused (a 300m radius would allow it).
const ENTRY_RADIUS = 200;

describe('RIVER_OAKS_CENTER: the Barnes & Noble, not the old address', () => {
  it('is the Barnes & Noble at 2030 W. Gray St', () => {
    expect(RIVER_OAKS_CENTER.lat).toBe(29.753367);
    expect(RIVER_OAKS_CENTER.lng).toBe(-95.409801);
    expect(RIVER_OAKS_CENTER.name).toBe('River Oaks Shopping Center');
  });

  it('is not the superseded 1973 W Gray St shopping-center coords', () => {
    expect(RIVER_OAKS_CENTER.lat).not.toBe(29.75277);
    expect(RIVER_OAKS_CENTER.lng).not.toBe(-95.40755);
  });

  it('has a human label for the banner', () => {
    expect(RIVER_OAKS_PREVIEW_LABEL).toBe('River Oaks Shopping Center');
  });
});

describe('isPreviewActive', () => {
  it('is active for the River Oaks center', () => {
    expect(isPreviewActive(RIVER_OAKS_CENTER)).toBe(true);
  });

  it('is inactive for null, undefined, and a center without coords', () => {
    expect(isPreviewActive(null)).toBe(false);
    expect(isPreviewActive(undefined)).toBe(false);
    expect(isPreviewActive({})).toBe(false);
    expect(isPreviewActive({ lat: 29.75 })).toBe(false);
  });
});

describe('resolveEffectiveLocation: preview wins, GPS otherwise', () => {
  it('returns the preview center while previewing, ignoring the real GPS', () => {
    expect(resolveEffectiveLocation({
      location: HOME_GPS,
      previewCenter: RIVER_OAKS_CENTER,
    })).toEqual({ latitude: 29.753367, longitude: -95.409801 });
  });

  it('returns the real GPS location when there is no preview', () => {
    expect(resolveEffectiveLocation({ location: HOME_GPS, previewCenter: null }))
      .toEqual({ latitude: 29.76, longitude: -95.45 });
  });

  it('returns null when there is neither a preview nor a GPS location', () => {
    expect(resolveEffectiveLocation({ location: null, previewCenter: null })).toBeNull();
    expect(resolveEffectiveLocation({})).toBeNull();
  });

  it('falls back to GPS when the preview center has no coords', () => {
    expect(resolveEffectiveLocation({ location: HOME_GPS, previewCenter: {} }))
      .toEqual({ latitude: 29.76, longitude: -95.45 });
  });
});

describe('entryDistanceCheck: previewing enters, cleared refuses', () => {
  it('allows a River Oaks pin while previewing (effective location is the preview center)', () => {
    const effective = resolveEffectiveLocation({
      location: HOME_GPS,
      previewCenter: RIVER_OAKS_CENTER,
    });
    const check = entryDistanceCheck(effective, RIVER_OAKS_PIN.lat, RIVER_OAKS_PIN.lng, ENTRY_RADIUS);
    expect(check.allowed).toBe(true);
    expect(check.needsLocation).toBe(false);
    expect(check.distance).toBeLessThanOrEqual(ENTRY_RADIUS);
  });

  it('refuses the same pin once the preview is cleared (effective location is home GPS)', () => {
    const effective = resolveEffectiveLocation({
      location: HOME_GPS,
      previewCenter: null,
    });
    const check = entryDistanceCheck(effective, RIVER_OAKS_PIN.lat, RIVER_OAKS_PIN.lng, ENTRY_RADIUS);
    expect(check.allowed).toBe(false);
    expect(check.needsLocation).toBe(false);
    // Home is ~4km from River Oaks — far outside the radius.
    expect(check.distance).toBeGreaterThan(3000);
  });

  it('refuses a far pin even while previewing (the bypass is distance-based, not a blanket pass)', () => {
    const effective = resolveEffectiveLocation({
      location: HOME_GPS,
      previewCenter: RIVER_OAKS_CENTER,
    });
    // A pin at the user's home, measured from the preview center.
    const check = entryDistanceCheck(effective, HOME_GPS.latitude, HOME_GPS.longitude, ENTRY_RADIUS);
    expect(check.allowed).toBe(false);
  });

  it('pins the 200m radius: a pin ~134m away is allowed, a pin ~278m away is refused', () => {
    // ~111m per 0.001 degrees of latitude. At the old 100m
    // radius the near pin would be refused; at 300m the far
    // pin would be allowed. Only a 200m radius passes both.
    const effective = resolveEffectiveLocation({
      location: HOME_GPS,
      previewCenter: RIVER_OAKS_CENTER,
    });
    const near = entryDistanceCheck(
      effective,
      RIVER_OAKS_CENTER.lat + 0.0012,
      RIVER_OAKS_CENTER.lng,
      ENTRY_RADIUS,
    );
    expect(near.allowed).toBe(true);
    expect(near.distance).toBeGreaterThan(100);
    expect(near.distance).toBeLessThanOrEqual(200);
    const far = entryDistanceCheck(
      effective,
      RIVER_OAKS_CENTER.lat + 0.0025,
      RIVER_OAKS_CENTER.lng,
      ENTRY_RADIUS,
    );
    expect(far.allowed).toBe(false);
    expect(far.distance).toBeGreaterThan(200);
  });

  it('needs a location when there is no effective location', () => {
    const check = entryDistanceCheck(null, RIVER_OAKS_PIN.lat, RIVER_OAKS_PIN.lng, ENTRY_RADIUS);
    expect(check).toEqual({ allowed: false, distance: null, needsLocation: true });
  });

  it('never allows a target without coords or a non-positive radius', () => {
    const effective = resolveEffectiveLocation({
      location: HOME_GPS,
      previewCenter: RIVER_OAKS_CENTER,
    });
    expect(entryDistanceCheck(effective, NaN, RIVER_OAKS_PIN.lng, ENTRY_RADIUS).allowed).toBe(false);
    expect(entryDistanceCheck(effective, RIVER_OAKS_PIN.lat, RIVER_OAKS_PIN.lng, 0).allowed).toBe(false);
    expect(entryDistanceCheck(effective, RIVER_OAKS_PIN.lat, RIVER_OAKS_PIN.lng, -5).allowed).toBe(false);
  });
});

describe('preview POI load: the OSM cap/filter still applies', () => {
  it('caps a dense River Oaks load at five gathering places, nearest first', () => {
    // 12 gathering places at strictly increasing distances
    // from the Barnes & Noble, plus 7 errand stops placed
    // NEARER than any of them. The preview load must return
    // the five nearest gathering places — never an errand, and
    // never more than the cap. ~111m per 0.001 degrees of
    // latitude, so the order is unambiguous.
    const gatheringTags = [
      { amenity: 'cafe' },
      { amenity: 'restaurant' },
      { amenity: 'bar' },
      { amenity: 'library' },
      { leisure: 'park' },
      { amenity: 'gym' },
      { shop: 'bakery' },
      { tourism: 'museum' },
      { amenity: 'fast_food' },
      { amenity: 'pub' },
      { leisure: 'garden' },
      { amenity: 'ice_cream' },
    ];
    const errandTags = [
      { shop: 'clothes' },
      { office: 'company' },
      { amenity: 'bank' },
      { amenity: 'pharmacy' },
      { shop: 'electronics' },
      { amenity: 'fuel' },
      { shop: 'hardware' },
    ];
    const pois = [
      ...gatheringTags.map((tags, i) => ({
        id: `gathering-${i}`,
        name: `gathering-${i}`,
        lat: RIVER_OAKS_CENTER.lat + (i + 1) * 0.001,
        lng: RIVER_OAKS_CENTER.lng,
        tags,
      })),
      ...errandTags.map((tags, i) => ({
        id: `errand-${i}`,
        name: `errand-${i}`,
        lat: RIVER_OAKS_CENTER.lat + (i + 1) * 0.0001,
        lng: RIVER_OAKS_CENTER.lng,
        tags,
      })),
    ];
    const result = filterAndCapPois(pois, RIVER_OAKS_CENTER.lat, RIVER_OAKS_CENTER.lng);
    expect(result).toHaveLength(OSM_POI_CAP);
    expect(result.every((poi) => poi.id.startsWith('gathering-'))).toBe(true);
    expect(result[0].id).toBe('gathering-0');
    expect(result[4].id).toBe('gathering-4');
  });
});

describe('wiring: landing button, preview state, entry gate, banner', () => {
  it('the landing page renders a River Oaks button wired to its own handler', () => {
    expect(appSrc).toContain('onOpenRiverOaks');
    expect(appSrc).toContain('🛍️ Open River Oaks Shopping Center');
    expect(appSrc).toContain('openRiverOaksPreview');
  });

  it('the preview state lives in App and is passed to MapView', () => {
    expect(appSrc).toContain('riverOaksPreview');
    expect(appSrc).toContain('previewCenter={riverOaksPreview ? RIVER_OAKS_CENTER : null}');
    expect(appSrc).toContain('onClearPreview={clearRiverOaksPreview}');
  });

  it('handleEnterRoom measures the GPS gates from the effective location, not the raw GPS', () => {
    expect(appSrc).toContain('resolveEffectiveLocation');
    expect(appSrc).toContain('entryLocation');
    // Both gate blocks use entryLocation for the distance.
    const gateDistances = appSrc.match(/getDistanceMeters\(entryLocation\.latitude, entryLocation\.longitude/g) || [];
    expect(gateDistances.length).toBe(2);
    // And neither gate measures from the raw location any more.
    expect(appSrc).not.toMatch(/getDistanceMeters\(location\.latitude, location\.longitude, (target|mergedPoiMeta)/);
  });

  it('MapView centers on the preview, loads its POIs, shows the banner, and offers the way back', () => {
    expect(mapSrc).toContain('previewCenter');
    expect(mapSrc).toContain('onClearPreview');
    expect(mapSrc).toContain('loadPOIs(previewCenter.lat, previewCenter.lng)');
    expect(mapSrc).toContain('Previewing');
    expect(mapSrc).toContain('GPS is off for these shops');
    expect(mapSrc).toContain('← Back to my location');
  });

  it('MapView does not re-center or reload home POIs on a GPS move while previewing', () => {
    expect(mapSrc).toContain('if (previewCenterRef.current) return;');
  });

  it('River Oaks is NOT in OPEN_ACCESS_ROOM_IDS — the bypass is preview-only, not permanent', () => {
    expect(accessSrc).not.toMatch(/river/i);
  });

  it('every touched file carries the kit marker', () => {
    expect(previewSrc).toContain('sq-river-oaks-preview-v1');
    expect(appSrc).toContain('sq-river-oaks-preview-v1');
    expect(mapSrc).toContain('sq-river-oaks-preview-v1');
    expect(readFileSync(join(here, 'riverOaksPreview.test.js'), 'utf8'))
      .toContain('sq-river-oaks-preview-v1');
  });
});
