// osmCapFilter.test.js — OSM Cap + Filter v1
// (`sq-osm-cap-filter-v1`).
//
// OSM Cap 5 + Radius 200 v1 (`sq-osm-cap5-radius200-v1`): the
// cap is now 5 (was 10) — the user live-tested River Oaks and
// asked for five.
//
// In a dense commercial spot the server returns every OSM place
// within 1000m — shops, offices, errand stops — and the map turned
// each one into an enterable room, so the list flooded. This kit
// narrows it client-side: keep only gathering places (types where
// people actually hang out), sort nearest first, cap at five.
//
// These tests cover the pure filter (src/village/osmPoiFilter.js):
// every gathering group is kept, errand/office/shop types are
// dropped, the cap keeps exactly the nearest five, the cap applies
// AFTER the filter (never five mixed), and empty/edge input returns
// empty without crashing. The River Oaks count was inconclusive
// (the live endpoint returned 0 elements and direct Overpass was
// unreachable from this VM), so no count is asserted here — only
// the filter/cap behaviour.
import { describe, it, expect } from 'vitest';
import {
  OSM_POI_CAP,
  GATHERING_POI_TYPES,
  isGatheringPoi,
  filterAndCapPois,
} from '../src/village/osmPoiFilter.js';

// River Oaks Shopping Center, the spot that motivated this kit.
const BASE_LAT = 29.75277;
const BASE_LNG = -95.40755;
// ~111m per 0.001 degrees of latitude — strictly increasing
// distances, so "nearest" order is unambiguous.
const poi = (id, latOffset, tags) => ({
  id,
  name: id,
  lat: BASE_LAT + latOffset,
  lng: BASE_LNG,
  tags,
});

describe('isGatheringPoi: every gathering group is kept', () => {
  it('keeps at least one type from each gathering group', () => {
    const kept = [
      { amenity: 'cafe' }, // food & drink
      { amenity: 'restaurant' },
      { amenity: 'bar' },
      { tourism: 'museum' }, // culture & learning
      { amenity: 'library' },
      { amenity: 'cinema' },
      { leisure: 'park' }, // nature & outdoors
      { leisure: 'dog_park' },
      { leisure: 'swimming_pool' },
      { natural: 'beach' },
      { natural: 'spring' },
      { tourism: 'viewpoint' }, // trails & viewpoints
      { tourism: 'picnic_site' },
      { highway: 'trailhead' },
      { amenity: 'place_of_worship' }, // spiritual & historic
      { historic: 'monument' },
      { historic: 'castle' },
      { amenity: 'gym' }, // fitness & sport
      { leisure: 'sports_centre' },
      { leisure: 'golf_course' },
      { amenity: 'marketplace' }, // practical
      { shop: 'supermarket' },
      { shop: 'bakery' },
      { shop: 'deli' },
      { amenity: 'deli' },
      // Bookshops as gathering places v1 (`sq-bookshops-gathering-v1`):
      // shop=books moved here from the dropped list — bookshops
      // are gathering places now (Barnes & Noble at River Oaks).
      { shop: 'books' },
    ];
    for (const tags of kept) {
      expect(isGatheringPoi({ tags })).toBe(true);
    }
  });

  it('keeps a place that has a gathering tag alongside a non-gathering one', () => {
    // A shop that is also a cafe (e.g. a clothing store with a
    // coffee counter) — the gathering tag is what matters.
    expect(isGatheringPoi({ tags: { shop: 'clothes', amenity: 'cafe' } })).toBe(true);
  });
});

describe('isGatheringPoi: errands, offices, and commerce are dropped', () => {
  it('drops office, money, health, and errand types', () => {
    const dropped = [
      { office: 'company' },
      { office: 'coworking' },
      { office: 'lawyer' },
      { amenity: 'bank' },
      { amenity: 'atm' },
      { amenity: 'pharmacy' },
      { amenity: 'clinic' },
      { amenity: 'doctors' },
      { amenity: 'dentist' },
      { amenity: 'veterinary' },
      { amenity: 'post_office' },
      { amenity: 'fuel' },
      { amenity: 'school' },
      { healthcare: 'doctor' },
      { healthcare: 'clinic' },
      { craft: 'brewery' },
      { craft: 'photographer' },
    ];
    for (const tags of dropped) {
      expect(isGatheringPoi({ tags })).toBe(false);
    }
  });

  it('drops retail and errand shops', () => {
    const dropped = [
      { shop: 'clothes' },
      // Bookshops as gathering places v1 (`sq-bookshops-gathering-v1`):
      // { shop: 'books' } was here — it is now KEPT (see the kept
      // list above), so it no longer belongs in the dropped list.
      { shop: 'music' },
      { shop: 'art' },
      { shop: 'hairdresser' },
      { shop: 'beauty' },
      { shop: 'car_parts' },
      { shop: 'hardware' },
      { shop: 'florist' },
      { shop: 'gift' },
      { shop: 'shoes' },
      { shop: 'jewelry' },
      { shop: 'mobile_phone' },
      { shop: 'electronics' },
      { shop: 'laundry' },
      { shop: 'dry_cleaning' },
      { shop: 'bicycle' },
      { shop: 'pet' },
      { shop: 'optician' },
      { shop: 'variety_store' },
      { shop: 'mall' },
      { shop: 'department_store' },
      { shop: 'convenience' },
      { shop: 'butcher' },
      { shop: 'seafood' },
      { shop: 'wine' },
      { shop: 'coffee' },
      { shop: 'ticket' },
    ];
    for (const tags of dropped) {
      expect(isGatheringPoi({ tags })).toBe(false);
    }
  });

  it('drops types that are in the map classifier but not in the gathering set', () => {
    // natural=peak and tourism artwork/information are classifiable
    // places on the map, but the spec's keep list does not include
    // them, so they are not gathering places.
    expect(isGatheringPoi({ tags: { natural: 'peak' } })).toBe(false);
    expect(isGatheringPoi({ tags: { tourism: 'artwork' } })).toBe(false);
    expect(isGatheringPoi({ tags: { tourism: 'information' } })).toBe(false);
    expect(isGatheringPoi({ tags: { amenity: 'juice_bar' } })).toBe(false);
    expect(isGatheringPoi({ tags: { amenity: 'hookah_lounge' } })).toBe(false);
  });

  it('drops a POI with no tags, empty tags, or an unclassifiable tag', () => {
    expect(isGatheringPoi({ tags: {} })).toBe(false);
    expect(isGatheringPoi({})).toBe(false);
    expect(isGatheringPoi(null)).toBe(false);
    expect(isGatheringPoi({ tags: { building: 'yes', name: 'Some Place' } })).toBe(false);
  });
});

describe('filterAndCapPois: the cap', () => {
  it('keeps exactly the nearest 5, in distance order', () => {
    expect(OSM_POI_CAP).toBe(5);
    const pois = Array.from({ length: 15 }, (_, i) =>
      poi(`g${i + 1}`, 0.001 * (i + 1), { amenity: 'cafe' }),
    );
    // Shuffle so the input is not already sorted.
    const shuffled = [pois[7], pois[2], pois[14], pois[0], pois[10], pois[4], pois[12], pois[1], pois[9], pois[5], pois[13], pois[3], pois[11], pois[6], pois[8]];
    const out = filterAndCapPois(shuffled, BASE_LAT, BASE_LNG);
    expect(out).toHaveLength(5);
    expect(out.map((p) => p.id)).toEqual([
      'g1', 'g2', 'g3', 'g4', 'g5',
    ]);
  });

  it('does not mutate the input array', () => {
    const pois = [
      poi('far', 0.005, { leisure: 'park' }),
      poi('near', 0.001, { leisure: 'park' }),
    ];
    const before = pois.map((p) => p.id);
    filterAndCapPois(pois, BASE_LAT, BASE_LNG);
    expect(pois.map((p) => p.id)).toEqual(before);
  });

  it('respects a custom cap', () => {
    const pois = Array.from({ length: 5 }, (_, i) =>
      poi(`g${i + 1}`, 0.001 * (i + 1), { amenity: 'cafe' }),
    );
    expect(filterAndCapPois(pois, BASE_LAT, BASE_LNG, { cap: 3 })).toHaveLength(3);
    expect(filterAndCapPois(pois, BASE_LAT, BASE_LNG, { cap: 0 })).toHaveLength(0);
  });
});

describe('filterAndCapPois: the cap applies after the filter', () => {
  it('returns the 5 nearest gathering POIs, not 5 mixed, when errands are nearer', () => {
    // 12 errand POIs, all nearer than the gathering ones. If the
    // cap ran before the filter, the five nearest would all be
    // errands and the filter would leave nothing. Filter-first
    // returns the 5 nearest gathering places.
    const errands = Array.from({ length: 12 }, (_, i) =>
      poi(`e${i + 1}`, 0.001 * (i + 1), { shop: 'clothes' }),
    );
    const gathering = Array.from({ length: 8 }, (_, i) =>
      poi(`g${i + 1}`, 0.020 + 0.001 * i, { amenity: 'cafe' }),
    );
    const out = filterAndCapPois([...errands, ...gathering], BASE_LAT, BASE_LNG);
    expect(out).toHaveLength(5);
    expect(out.map((p) => p.id)).toEqual([
      'g1', 'g2', 'g3', 'g4', 'g5',
    ]);
  });

  it('a mixed list keeps only gathering places, nearest first', () => {
    const pois = [
      poi('bank', 0.001, { amenity: 'bank' }),
      poi('park', 0.003, { leisure: 'park' }),
      poi('office', 0.002, { office: 'company' }),
      poi('cafe', 0.004, { amenity: 'cafe' }),
      poi('mall', 0.0015, { shop: 'mall' }),
    ];
    const out = filterAndCapPois(pois, BASE_LAT, BASE_LNG);
    expect(out.map((p) => p.id)).toEqual(['park', 'cafe']);
  });
});

describe('filterAndCapPois: empty and edge input', () => {
  it('returns [] for empty, null, or undefined input', () => {
    expect(filterAndCapPois([], BASE_LAT, BASE_LNG)).toEqual([]);
    expect(filterAndCapPois(null, BASE_LAT, BASE_LNG)).toEqual([]);
    expect(filterAndCapPois(undefined, BASE_LAT, BASE_LNG)).toEqual([]);
  });

  it('skips POIs without finite coordinates', () => {
    const pois = [
      poi('good', 0.001, { amenity: 'cafe' }),
      { id: 'bad-lat', name: 'bad', lat: NaN, lng: BASE_LNG, tags: { amenity: 'cafe' } },
      { id: 'no-coords', name: 'none', tags: { amenity: 'cafe' } },
    ];
    const out = filterAndCapPois(pois, BASE_LAT, BASE_LNG);
    expect(out.map((p) => p.id)).toEqual(['good']);
  });

  it('returns [] when nothing is a gathering place', () => {
    const pois = [
      poi('bank', 0.001, { amenity: 'bank' }),
      poi('shop', 0.002, { shop: 'clothes' }),
    ];
    expect(filterAndCapPois(pois, BASE_LAT, BASE_LNG)).toEqual([]);
  });
});

describe('GATHERING_POI_TYPES: the set is the spec', () => {
  it('contains the gathering pairs and none of the dropped pairs', () => {
    for (const pair of ['amenity:cafe', 'leisure:park', 'tourism:museum', 'historic:castle', 'highway:trailhead', 'shop:bakery', 'natural:beach']) {
      expect(GATHERING_POI_TYPES.has(pair)).toBe(true);
    }
    for (const pair of ['office:company', 'amenity:bank', 'shop:clothes', 'amenity:pharmacy', 'natural:peak', 'shop:mall']) {
      expect(GATHERING_POI_TYPES.has(pair)).toBe(false);
    }
  });
});
