// River Oaks Preview v1 (`sq-river-oaks-preview-v1`): a map
// preview of River Oaks Shopping Center, for testing the OSM
// cap/filter in a dense spot from anywhere.
//
// The user is stuck at home and the Chrome DevTools Sensors
// geolocation override does not work for this app (the
// enableHighAccuracy watchPosition keeps reporting the real
// location), so the landing page gets a "River Oaks Shopping
// Center" shortcut that centers the map there and loads that
// area's OSM pins — the same fetchNearbyPOIs path, so the cap
// (nearest 10 gathering places) applies exactly as it would
// on site.
//
// TEMPORARY testing arrangement — revisit before launch:
// while the preview is active, the GPS entry gate is off for
// River Oaks shops. The entry check uses the preview center
// (Barnes & Noble) as the effective location instead of the
// real GPS location, so a River Oaks OSM pin can be entered
// from home. The real GPS location is never changed and the
// geolocation hook is untouched; clearing the preview puts the
// normal GPS gate back. The bypass is scoped to the preview
// only — River Oaks is NOT in OPEN_ACCESS_ROOM_IDS, and the
// server still only GPS-checks rooms in its static list (OSM
// rooms are client-gated only), so nothing else opens up.
//
// Center: the Barnes & Noble at River Oaks Shopping Center,
// 2030 W. Gray St, Houston, TX 77019 (Barnes & Noble store
// locator). NOT the generic 1973 W Gray St shopping-center
// address — the user picked the bookstore as the landmark.

import { getDistanceMeters } from '../geo.js';

// River Oaks Preview v1 (`sq-river-oaks-preview-v1`): the
// Barnes & Noble at River Oaks Shopping Center. A named
// constant, never magic numbers inline.
export const RIVER_OAKS_CENTER = Object.freeze({
  lat: 29.753367,
  lng: -95.409801,
  name: 'River Oaks Shopping Center',
});

export const RIVER_OAKS_PREVIEW_LABEL = 'River Oaks Shopping Center';

// Barnes & Noble Landing v1 (`sq-barnes-noble-landing-v1`): the
// Barnes & Noble at River Oaks Shopping Center, 2030 W. Gray St,
// Houston, TX 77019 — the ONE element the live /api/nearby-places
// endpoint returns for it (fetched 2026-11-30, radius 1000m):
// node 2180297848, shop=books, name 'Barnes & Noble'. There is
// no second element (no way or relation with that name), so
// there is no ambiguity about which one the pin is.
//
// The room id MUST match the pin's id ('osm-' + the OSM id, the
// same construction fetchNearbyPOIs uses in MapView.jsx) or a
// player entering via the landing button and a player entering
// via the pin land in two different rooms. The coordinates are
// the node's exact coords — a few metres from RIVER_OAKS_CENTER
// (the store-locator address coords), which is the preview
// center, not the shop itself.
export const BARNES_AND_NOBLE_OSM_ID = 2180297848;
export const BARNES_AND_NOBLE_ROOM_ID = `osm-${BARNES_AND_NOBLE_OSM_ID}`;
export const BARNES_AND_NOBLE_POI = Object.freeze({
  id: BARNES_AND_NOBLE_ROOM_ID,
  name: 'Barnes & Noble',
  lat: 29.7533356,
  lng: -95.4098522,
  // Must match POI_RADIUS in MapView.jsx (200m since the
  // cap-5/radius-200 kit): the same radius the pin carries, so
  // the entry gate treats a button entry exactly like a pin tap.
  radiusMeters: 200,
  kind: 'osm',
  amenity: 'books',
  emoji: '📚',
  color: '#6366f1',
  tags: Object.freeze({ shop: 'books', name: 'Barnes & Noble' }),
});

// River Oaks Preview v1 (`sq-river-oaks-preview-v1`): is a
// preview active? The center must have finite coords; anything
// else (null, undefined, an empty object) means "no preview".
export function isPreviewActive(previewCenter) {
  return Boolean(
    previewCenter
    && Number.isFinite(previewCenter.lat)
    && Number.isFinite(previewCenter.lng),
  );
}

// River Oaks Preview v1 (`sq-river-oaks-preview-v1`): the
// location entry checks and pin-range visuals measure from.
// While a preview is active, that is the preview center —
// the real GPS location is ignored for entry, but it is NOT
// overwritten (the hook keeps reporting home). No preview:
// the real GPS location, or null when there is none.
export function resolveEffectiveLocation({ location, previewCenter } = {}) {
  if (isPreviewActive(previewCenter)) {
    return { latitude: previewCenter.lat, longitude: previewCenter.lng };
  }
  if (
    location
    && Number.isFinite(location.latitude)
    && Number.isFinite(location.longitude)
  ) {
    return { latitude: location.latitude, longitude: location.longitude };
  }
  return null;
}

// River Oaks Preview v1 (`sq-river-oaks-preview-v1`): the
// entry decision for one room, given the effective location.
// Returns { allowed, distance, needsLocation } — distance is
// in metres (rounded), needsLocation is true when there is no
// effective location at all. A non-positive radius or a target
// without coords is never enterable.
export function entryDistanceCheck(effectiveLocation, targetLat, targetLng, radiusMeters) {
  if (
    !effectiveLocation
    || !Number.isFinite(effectiveLocation.latitude)
    || !Number.isFinite(effectiveLocation.longitude)
  ) {
    return { allowed: false, distance: null, needsLocation: true };
  }
  if (
    !Number.isFinite(targetLat)
    || !Number.isFinite(targetLng)
    || !(radiusMeters > 0)
  ) {
    return { allowed: false, distance: null, needsLocation: false };
  }
  const distance = getDistanceMeters(
    effectiveLocation.latitude,
    effectiveLocation.longitude,
    targetLat,
    targetLng,
  );
  return { allowed: distance <= radiusMeters, distance: Math.round(distance), needsLocation: false };
}
