// OSM Cap + Filter v1 (`sq-osm-cap-filter-v1`): narrow the
// OpenStreetMap places that become enterable rooms.
//
// The server's /api/nearby-places Overpass query is very broad —
// amenity, shop, office, healthcare, craft, leisure, tourism,
// natural, historic — and the client asks for a 1000m radius, so
// in a dense commercial spot like River Oaks Shopping Center the
// map floods with shops, offices, and errand stops, most of them
// empty rooms with no content. This module keeps only the places
// where people actually hang out ("gathering places"), sorts them
// nearest first, and caps the list.
//
// This is a pure module (no React, no Leaflet, no side effects),
// the same pattern as noteState.js / strikeState.js — MapView.jsx
// imports it, and the tests import it directly. It decides from
// the POI's raw OSM `tags` (never from the name), using the
// tag:value pair, so a place tagged both shop=clothes and
// amenity=cafe is kept (it has a gathering tag) even though the
// map's display classifier would show it as a clothing store.

import { getDistanceMeters } from '../geo.js';

// OSM Cap + Filter v1 (`sq-osm-cap-filter-v1`): the most enterable
// OSM rooms shown at once. Builder default, flagged changeable —
// raise it if the map ever feels too empty, lower it if five still
// feels like a lot. The cap applies AFTER the filter, so the five
// are the five nearest gathering places, not five of whatever the
// server returned.
//
// OSM Cap 5 + Radius 200 v1 (`sq-osm-cap5-radius200-v1`): the user
// live-tested River Oaks (legend showed 10, he entered Starbucks
// from home) and asked for five instead of ten.
export const OSM_POI_CAP = 5;

// OSM Cap + Filter v1 (`sq-osm-cap-filter-v1`): the gathering
// places — tag:value pairs where people actually hang out. One
// explicit set, easy to change: add a pair here and that kind of
// place becomes a room; remove one and it stops. Everything not
// listed here is dropped — all office types, bank, atm, pharmacy,
// clinic, doctors, dentist, veterinary, post_office, fuel, school,
// playground, and the retail/errand shops (clothes, music, art,
// hairdresser, beauty, car_parts, hardware, florist, gift, shoes,
// jewelry, mobile_phone, electronics, laundry, dry_cleaning,
// bicycle, pet, optician, variety_store, mall, department_store,
// convenience, butcher, seafood, wine, coffee, ticket, and the
// rest). Those are errands and commerce, not gathering places.
// Bookshops as gathering places v1 (`sq-bookshops-gathering-v1`):
// shop=books is the one exception — it is kept (see the set
// below), so bookshops show up as pins everywhere.
// Note: natural=peak is deliberately NOT in this set (the spec's
// keep list is beach, waterfall, water, spring), and tourism
// artwork/information are not kept either. amenity=deli is kept
// alongside shop=deli — same kind of place, tagged either way.
export const GATHERING_POI_TYPES = new Set([
  // Food & drink
  'amenity:cafe',
  'amenity:restaurant',
  'amenity:fast_food',
  'amenity:bar',
  'amenity:pub',
  'amenity:ice_cream',
  'amenity:food_court',
  // Culture & learning
  'tourism:museum',
  'tourism:gallery',
  'amenity:library',
  'amenity:theatre',
  'amenity:cinema',
  // Nature & outdoors
  'leisure:park',
  'leisure:garden',
  'leisure:nature_reserve',
  'leisure:dog_park',
  // Drop playgrounds v1 (`sq-drop-playgrounds-v1`): leisure=playground
  // was here — removed. Playgrounds are where children play, and
  // this app rewards being near a place to enter its room, so a
  // playground room would incentivise adults to hang around where
  // kids play. Playgrounds must never become pins/rooms. (Schools
  // were already excluded; see the dropped list in the header.)
  'leisure:swimming_pool',
  'leisure:marina',
  'leisure:fishing',
  'natural:beach',
  'natural:waterfall',
  'natural:water',
  'natural:spring',
  // Trails & viewpoints
  'tourism:viewpoint',
  'tourism:picnic_site',
  'tourism:camp_site',
  'tourism:wilderness_hut',
  'highway:trailhead',
  // Spiritual & historic
  'amenity:place_of_worship',
  'historic:monument',
  'historic:ruins',
  'historic:memorial',
  'historic:castle',
  // Fitness & sport
  'amenity:gym',
  'leisure:sports_centre',
  'leisure:stadium',
  'leisure:golf_course',
  'leisure:skate_park',
// Bookshops as gathering places v1 (`sq-bookshops-gathering-v1`):
// the user is building River Oaks Shopping Center as a template
// location and wants bookshops to be enterable rooms. Barnes &
// Noble sits at the preview center but never showed as a pin
// because shop=books was in the dropped retail list. It is now
// kept, alongside supermarket/deli/bakery — the only retail type
// added; clothes, music, art, and the rest stay dropped.
  // Practical (a few, where people linger)
  'amenity:marketplace',
  'amenity:deli',
  'shop:supermarket',
  'shop:deli',
  'shop:bakery',
  'shop:books',
]);

// OSM Cap + Filter v1 (`sq-osm-cap-filter-v1`): is this POI a
// gathering place? True when ANY of its raw OSM tags is a
// gathering tag:value. A POI with no tags (or no matching tag)
// is not a gathering place and is dropped.
export function isGatheringPoi(poi) {
  const tags = poi?.tags;
  if (!tags || typeof tags !== 'object') return false;
  for (const [tag, value] of Object.entries(tags)) {
    if (typeof value !== 'string') continue;
    if (GATHERING_POI_TYPES.has(`${tag}:${value}`)) return true;
  }
  return false;
}

// OSM Cap + Filter v1 (`sq-osm-cap-filter-v1`): keep only
// gathering places, sort nearest first by distance from
// (lat, lng), and keep the nearest `cap`. Pure and defensive:
// a non-array or empty input returns [], POIs without finite
// coordinates are skipped (they cannot be sorted or entered),
// and a cap of 0 returns []. The input array is not mutated —
// the sort runs on a copy.
export function filterAndCapPois(pois, lat, lng, { cap = OSM_POI_CAP } = {}) {
  if (!Array.isArray(pois) || pois.length === 0) return [];
  const limit = Math.max(0, Math.floor(Number(cap) || 0));
  const gathered = pois.filter((poi) => {
    if (!Number.isFinite(poi?.lat) || !Number.isFinite(poi?.lng)) return false;
    return isGatheringPoi(poi);
  });
  gathered.sort(
    (a, b) =>
      getDistanceMeters(lat, lng, a.lat, a.lng) -
      getDistanceMeters(lat, lng, b.lat, b.lng),
  );
  return gathered.slice(0, limit);
}
