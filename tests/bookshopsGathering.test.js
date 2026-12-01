// bookshopsGathering.test.js — Bookshops as gathering places v1
// (`sq-bookshops-gathering-v1`).
//
// The user is building River Oaks Shopping Center as a template
// location. The preview is centered on Barnes & Noble, but it
// never showed as a pin because shop=books was in the dropped
// retail list. Bookshops are now gathering places: a named
// bookshop is kept, and at River Oaks the bookshop (at the
// preview center, ~0m) becomes the nearest pin, pushing
// La Madeleine (128m) out of the top 5.
//
// CORRECTION — there is no name requirement in the filter.
// The brief assumed an unnamed bookshop would be dropped
// ("the filter requires a name"), but that rule does not exist
// anywhere in the path: the server's shop clause has no
// ["name"] (only office/healthcare/craft require one),
// fetchNearbyPOIs gives an unnamed element the fallback name
// (its type label, "Bookstore"), and filterAndCapPois only
// checks finite coordinates plus isGatheringPoi. So an unnamed
// bookshop PASSES the filter and shows as "Bookstore" — that
// real behavior is pinned here instead of the assumed one.
// Nothing was changed to make it so; the filter is untouched
// apart from adding shop=books to the kept set.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  OSM_POI_CAP,
  GATHERING_POI_TYPES,
  isGatheringPoi,
  filterAndCapPois,
} from '../src/village/osmPoiFilter.js';

const here = dirname(fileURLToPath(import.meta.url));
const mapSrc = readFileSync(join(here, '..', 'src', 'components', 'MapView.jsx'), 'utf8');

// River Oaks Shopping Center, Barnes & Noble as the preview
// center (29.753367, -95.409801). ~111m per 0.001 degrees of
// latitude, so the offsets below reproduce the live distances.
const BARNES_LAT = 29.753367;
const BARNES_LNG = -95.409801;
const poi = (id, latOffset, tags, name = id) => ({
  id,
  name,
  lat: BARNES_LAT + latOffset,
  lng: BARNES_LNG,
  tags,
});

describe('bookshops are gathering places', () => {
  it('shop=books is in the kept set', () => {
    expect(GATHERING_POI_TYPES.has('shop:books')).toBe(true);
  });

  it('a named bookshop is kept by isGatheringPoi', () => {
    expect(isGatheringPoi({ tags: { shop: 'books', name: 'Barnes & Noble' } })).toBe(true);
  });

  it('a named bookshop survives filterAndCapPois', () => {
    const pois = [poi('barnes-noble', 0, { shop: 'books', name: 'Barnes & Noble' }, 'Barnes & Noble')];
    const out = filterAndCapPois(pois, BARNES_LAT, BARNES_LNG);
    expect(out.map((p) => p.id)).toEqual(['barnes-noble']);
  });

  it('an unnamed bookshop also passes the filter (no name requirement exists)', () => {
    // Verified in code: neither the server shop clause nor
    // fetchNearbyPOIs nor filterAndCapPois requires a name. Upstream,
    // fetchNearbyPOIs gives an unnamed element its type label
    // ("Bookstore") as the name, so it shows and is enterable.
    expect(isGatheringPoi({ tags: { shop: 'books' } })).toBe(true);
    const pois = [poi('unnamed-bookshop', 0.0005, { shop: 'books' }, undefined)];
    const out = filterAndCapPois(pois, BARNES_LAT, BARNES_LNG);
    expect(out.map((p) => p.id)).toEqual(['unnamed-bookshop']);
  });
});

describe('River Oaks: the bookshop becomes the nearest pin', () => {
  it('Barnes & Noble at the center pushes La Madeleine out of the top 5', () => {
    // The five nearest gathering places before this kit, by live
    // distance: Jamba 41m, Starbucks 53m, Marble Slab 82m, River
    // Oaks Theater 99m, La Madeleine 128m. Barnes & Noble sits at
    // the preview center (~0m), so with the cap at 5 it takes the
    // first slot and La Madeleine drops out — the expected outcome,
    // not a regression.
    const pois = [
      poi('barnes-noble', 0, { shop: 'books', name: 'Barnes & Noble' }, 'Barnes & Noble'),
      poi('jamba', 0.00037, { amenity: 'fast_food', name: 'Jamba' }, 'Jamba'),
      poi('starbucks', 0.00048, { amenity: 'cafe', name: 'Starbucks' }, 'Starbucks'),
      poi('marble-slab', 0.00074, { amenity: 'ice_cream', name: 'Marble Slab Creamery' }, 'Marble Slab Creamery'),
      poi('river-oaks-theater', 0.00089, { amenity: 'cinema', name: 'River Oaks Theater' }, 'River Oaks Theater'),
      poi('la-madeleine', 0.00115, { amenity: 'restaurant', name: 'La Madeleine' }, 'La Madeleine'),
    ];
    const out = filterAndCapPois(pois, BARNES_LAT, BARNES_LNG);
    expect(out).toHaveLength(5);
    expect(out.map((p) => p.id)).toEqual([
      'barnes-noble',
      'jamba',
      'starbucks',
      'marble-slab',
      'river-oaks-theater',
    ]);
  });
});

describe('the bookshop pin renders (MapView classification already existed)', () => {
  it('MapView classifies shop=books as a Bookstore with the books emoji', () => {
    // Scope check: no MapView change was needed — POI_TYPES
    // already had a shop=books entry. This pins it so a later
    // edit cannot silently drop the bookshop's pin styling.
    // (The entries are column-aligned, so match with a regex
    // rather than an exact-spaced string.)
    const booksLine = mapSrc.split('\n').find((line) => /tag:\s*'shop',\s*value:\s*'books'/.test(line));
    expect(booksLine).toBeDefined();
    expect(booksLine).toContain("emoji: '📚'");
    expect(booksLine).toContain("label: 'Bookstore'");
  });
});

describe('nothing else moved', () => {
  it('the cap is still 5', () => {
    expect(OSM_POI_CAP).toBe(5);
  });

  it('the pin radius is still 200m (now via the shared entry radius, `sq-entry-radius-200-everywhere-v1`)', () => {
    expect(mapSrc).toMatch(/const POI_RADIUS = ENTRY_RADIUS_METERS;/);
  });

  it('other retail shops are still dropped', () => {
    for (const tags of [
      { shop: 'clothes' },
      { shop: 'music' },
      { shop: 'art' },
      { shop: 'gift' },
      { shop: 'mall' },
    ]) {
      expect(isGatheringPoi({ tags })).toBe(false);
    }
  });
});
