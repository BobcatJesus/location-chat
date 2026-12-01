// dropPlaygrounds.test.js — Drop playgrounds v1
// (`sq-drop-playgrounds-v1`).
//
// Playgrounds are where children play, and this app rewards being
// near a place to enter its room, so a playground room would
// incentivise adults to hang around where kids play. Playgrounds
// must never become pins/rooms: leisure=playground is out of the
// gathering set, so isGatheringPoi drops it and filterAndCapPois
// never returns one — on the "where I am" map and in the River
// Oaks preview alike, since both go through filterAndCapPois.
//
// These tests cover the pure filter (src/village/osmPoiFilter.js):
// a playground is dropped even when it is the nearest POI, parks
// and bookshops are still kept, the cap is still five, and the set
// no longer contains the playground pair.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  OSM_POI_CAP,
  GATHERING_POI_TYPES,
  isGatheringPoi,
  filterAndCapPois,
} from '../src/village/osmPoiFilter.js';

const here = dirname(fileURLToPath(import.meta.url));

// River Oaks Shopping Center, the spot that motivated the cap kit.
const BASE_LAT = 29.75277;
const BASE_LNG = -95.40755;
const poi = (id, latOffset, tags) => ({
  id,
  name: id,
  lat: BASE_LAT + latOffset,
  lng: BASE_LNG,
  tags,
});

describe('drop playgrounds: leisure=playground is not a gathering place', () => {
  it('the set no longer contains leisure:playground', () => {
    expect(GATHERING_POI_TYPES.has('leisure:playground')).toBe(false);
  });

  it('isGatheringPoi drops a playground', () => {
    expect(isGatheringPoi({ tags: { leisure: 'playground' } })).toBe(false);
  });

  it('filterAndCapPois drops a playground even when it is the nearest POI', () => {
    // The playground is nearer than the cafe. If playgrounds were
    // still gathering places it would be first in the list.
    const pois = [
      poi('playground', 0.001, { leisure: 'playground' }),
      poi('cafe', 0.004, { amenity: 'cafe' }),
    ];
    const out = filterAndCapPois(pois, BASE_LAT, BASE_LNG);
    expect(out.map((p) => p.id)).toEqual(['cafe']);
  });

  it('filterAndCapPois returns [] when only a playground is nearby', () => {
    const pois = [poi('playground', 0.001, { leisure: 'playground' })];
    expect(filterAndCapPois(pois, BASE_LAT, BASE_LNG)).toEqual([]);
  });
});

describe('drop playgrounds: parks, bookshops, and the cap are untouched', () => {
  it('a park is still a gathering place', () => {
    expect(isGatheringPoi({ tags: { leisure: 'park' } })).toBe(true);
    const out = filterAndCapPois(
      [poi('park', 0.001, { leisure: 'park' })],
      BASE_LAT,
      BASE_LNG,
    );
    expect(out.map((p) => p.id)).toEqual(['park']);
  });

  it('a bookshop is still a gathering place', () => {
    expect(isGatheringPoi({ tags: { shop: 'books' } })).toBe(true);
  });

  it('the cap is still five', () => {
    expect(OSM_POI_CAP).toBe(5);
    const pois = Array.from({ length: 15 }, (_, i) =>
      poi(`g${i + 1}`, 0.001 * (i + 1), { amenity: 'cafe' }),
    );
    expect(filterAndCapPois(pois, BASE_LAT, BASE_LNG)).toHaveLength(5);
  });
});

describe('drop playgrounds: marker', () => {
  it('osmPoiFilter.js carries the kit marker and no playground pair', () => {
    const src = readFileSync(join(here, '..', 'src', 'village', 'osmPoiFilter.js'), 'utf8');
    expect(src).toContain('sq-drop-playgrounds-v1');
    expect(src).not.toContain("'leisure:playground'");
  });
});
