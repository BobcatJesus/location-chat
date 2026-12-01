// barnesNobleLanding.test.js — Barnes & Noble Landing v1
// (`sq-barnes-noble-landing-v1`).
//
// The landing page gets a "📚 Barnes & Noble" button that enters
// the bookshop DIRECTLY — one tap, straight into the room, no
// map stop. (The River Oaks button only opens the map.) The
// bookshop is an OSM place, not a room in allRooms, so it needs
// its own handler, like the River Oaks preview did.
//
// The room id MUST match the pin's id: the client builds OSM
// pin ids as 'osm-' + the OSM element id (fetchNearbyPOIs in
// MapView.jsx). The live /api/nearby-places endpoint returns
// exactly ONE Barnes & Noble element (fetched 2026-11-30):
// node 2180297848, shop=books, name 'Barnes & Noble', at
// 29.7533356, -95.4098522 (2030 W. Gray St, Houston, TX 77019).
// There is no second element, so there is no ambiguity — but
// these tests pin the id and coords anyway, so a later edit
// cannot silently split the button entry from the pin entry
// into two different rooms.
//
// The handler turns the River Oaks preview on AND enters in
// the same tick. React state is async, so the preview state
// has not committed yet when handleEnterRoom runs — that is
// why handleEnterRoom takes an entryLocationOverride (the
// preview center) instead of relying on the preview state.
// Without it, the gate would measure from the real GPS
// location (home, ~4km away) and refuse. These tests pin
// both directions: preview/override on → enterable, plain
// home GPS → refused.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  RIVER_OAKS_CENTER,
  BARNES_AND_NOBLE_OSM_ID,
  BARNES_AND_NOBLE_ROOM_ID,
  BARNES_AND_NOBLE_POI,
  resolveEffectiveLocation,
  entryDistanceCheck,
} from '../src/village/riverOaksPreview.js';

const here = dirname(fileURLToPath(import.meta.url));
const appSrc = readFileSync(join(here, '..', 'src', 'components', 'app.jsx'), 'utf8');
const mapSrc = readFileSync(join(here, '..', 'src', 'components', 'MapView.jsx'), 'utf8');
const accessSrc = readFileSync(join(here, '..', 'src', 'accessPolicy.js'), 'utf8');
const previewSrc = readFileSync(join(here, '..', 'src', 'village', 'riverOaksPreview.js'), 'utf8');

// The user's real GPS location: his home area (Candlelight
// Lane, Houston), ~4km from the Barnes & Noble — far outside
// any room's entry radius.
const HOME_GPS = { latitude: 29.76, longitude: -95.45 };

describe('Barnes & Noble identity: the one live OSM element', () => {
  it('the OSM id is the node the live endpoint returns (no second element)', () => {
    expect(BARNES_AND_NOBLE_OSM_ID).toBe(2180297848);
  });

  it('the room id is exactly the pin id: "osm-" + the OSM id', () => {
    // This is the construction fetchNearbyPOIs uses in MapView.jsx.
    const pinId = `osm-${2180297848}`;
    expect(BARNES_AND_NOBLE_ROOM_ID).toBe(pinId);
    expect(BARNES_AND_NOBLE_ROOM_ID).toBe('osm-2180297848');
  });

  it('the POI carries the node\'s exact coords and name', () => {
    expect(BARNES_AND_NOBLE_POI.lat).toBe(29.7533356);
    expect(BARNES_AND_NOBLE_POI.lng).toBe(-95.4098522);
    expect(BARNES_AND_NOBLE_POI.name).toBe('Barnes & Noble');
    expect(BARNES_AND_NOBLE_POI.id).toBe(BARNES_AND_NOBLE_ROOM_ID);
  });

  it('the POI matches the pin shape fetchNearbyPOIs builds', () => {
    expect(BARNES_AND_NOBLE_POI.kind).toBe('osm');
    expect(BARNES_AND_NOBLE_POI.amenity).toBe('books');
    expect(BARNES_AND_NOBLE_POI.emoji).toBe('📚');
    expect(BARNES_AND_NOBLE_POI.color).toBe('#6366f1');
    expect(BARNES_AND_NOBLE_POI.tags).toEqual({ shop: 'books', name: 'Barnes & Noble' });
  });

  it('the POI radius is the pin radius (200m), not a second value', () => {
    expect(BARNES_AND_NOBLE_POI.radiusMeters).toBe(200);
    // POI_RADIUS in MapView.jsx is the single source for the OSM
    // pin radius — the POI must stay equal to it, or the gate
    // would treat a button entry differently from a pin tap.
    // (Entry Radius 200 Everywhere v1, `sq-entry-radius-200-everywhere-v1`:
    // POI_RADIUS now aliases the shared entry radius, still 200.)
    expect(mapSrc).toContain('const POI_RADIUS = ENTRY_RADIUS_METERS');
  });
});

describe('the gate: preview/override enters from home, plain GPS refuses', () => {
  it('with the preview center as the effective location, the bookshop is enterable', () => {
    const effective = resolveEffectiveLocation({
      location: HOME_GPS,
      previewCenter: RIVER_OAKS_CENTER,
    });
    const check = entryDistanceCheck(
      effective,
      BARNES_AND_NOBLE_POI.lat,
      BARNES_AND_NOBLE_POI.lng,
      BARNES_AND_NOBLE_POI.radiusMeters,
    );
    expect(check.allowed).toBe(true);
    // The node sits a few metres from the preview center.
    expect(check.distance).toBeLessThanOrEqual(10);
  });

  it('from home GPS with no preview, the bookshop is refused as too far', () => {
    const effective = resolveEffectiveLocation({
      location: HOME_GPS,
      previewCenter: null,
    });
    const check = entryDistanceCheck(
      effective,
      BARNES_AND_NOBLE_POI.lat,
      BARNES_AND_NOBLE_POI.lng,
      BARNES_AND_NOBLE_POI.radiusMeters,
    );
    expect(check.allowed).toBe(false);
    expect(check.distance).toBeGreaterThan(200);
  });
});

describe('wiring: landing button, direct handler, same-tick override', () => {
  it('the landing page renders a Barnes & Noble button with the new prop', () => {
    expect(appSrc).toContain('onOpenBarnesAndNoble');
    expect(appSrc).toContain('📚 Barnes & Noble');
    expect(appSrc).toContain('onOpenBarnesAndNoble={openBarnesAndNoble}');
  });

  it('the button sits after the River Oaks button and uses warm amber, not teal or purple', () => {
    const riverOaksAt = appSrc.indexOf('🛍️ Open River Oaks Shopping Center');
    const barnesAt = appSrc.indexOf('📚 Barnes & Noble');
    expect(riverOaksAt).toBeGreaterThan(-1);
    expect(barnesAt).toBeGreaterThan(riverOaksAt);
    // Amber background/text for the bookshop button.
    expect(appSrc).toContain("background: '#b45309'");
    expect(appSrc).toContain("color: '#fef3c7'");
  });

  it('the handler enters the bookshop directly through handleEnterRoom', () => {
    expect(appSrc).toContain('const openBarnesAndNoble = () => {');
    expect(appSrc).toContain('handleEnterRoom(BARNES_AND_NOBLE_ROOM_ID, BARNES_AND_NOBLE_POI, {');
    // It hides the landing and turns the preview on in the same
    // handler — no map stop, and the map stays in preview mode
    // when the player leaves the room.
    const handlerAt = appSrc.indexOf('const openBarnesAndNoble = () => {');
    const handlerBody = appSrc.slice(handlerAt, handlerAt + 800);
    expect(handlerBody).toContain('setShowLanding(false)');
    expect(handlerBody).toContain('setRiverOaksPreview(true)');
    expect(handlerBody).toContain('entryLocationOverride');
    expect(handlerBody).toContain('RIVER_OAKS_CENTER.lat');
    expect(handlerBody).toContain('RIVER_OAKS_CENTER.lng');
    // It does NOT route through openLandingRoom (the bookshop is
    // not in allRooms — that would hit "not available yet").
    expect(handlerBody).not.toContain('openLandingRoom');
    expect(handlerBody).not.toContain('openFeaturedRoomDirect');
  });

  it('handleEnterRoom accepts an entryLocationOverride and uses it for the gates', () => {
    expect(appSrc).toContain('const handleEnterRoom = (roomId, poiMeta = null, options = {}) => {');
    expect(appSrc).toContain('options.entryLocationOverride || resolveEffectiveLocation({');
  });

  it('the River Oaks preview button is unchanged', () => {
    expect(appSrc).toContain('🛍️ Open River Oaks Shopping Center');
    expect(appSrc).toContain('onOpenRiverOaks={openRiverOaksPreview}');
    expect(appSrc).toContain('const openRiverOaksPreview = () => {');
  });

  it('the bookshop is NOT added to open access or routed as a featured room', () => {
    expect(accessSrc).not.toContain('2180297848');
    expect(accessSrc).not.toContain('barnes');
    // The room id appears only in the import and in the direct
    // handler call — never in an openLandingRoom / featured path.
    const uses = appSrc.split('BARNES_AND_NOBLE_ROOM_ID').length - 1;
    expect(uses).toBe(2);
    expect(previewSrc).toContain('BARNES_AND_NOBLE_ROOM_ID');
  });
});
