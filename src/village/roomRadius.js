// roomRadius.js — ONE shared entry radius for every room.
// Entry Radius 200 Everywhere v1 (`sq-entry-radius-200-everywhere-v1`).
//
// The user asked (Dec 1) for the 200m entry radius to apply
// everywhere: every pin's circle is 200m and every room is
// enterable from 200m away — OSM pins, featured rooms, community
// rooms, and home rooms alike. There is exactly one source for
// 200; every other file imports this constant, never its own
// literal. Pure module (no imports, no browser/Node APIs) so it
// can be imported from the scene, the client components, and the
// server-side homeStorage import chain without a cycle.
export const ENTRY_RADIUS_METERS = 200;

// Resolve a room's stored radius to the radius the map and the
// entry gate actually use.
//
// A stored radius of 50 (the server column default) or 60 (the
// old client default) is the OLD default, not a radius anyone
// chose — there is no UI for picking a room radius, so a
// community room's stored radius is always a default. Map those
// to the entry radius so rooms created before this kit also
// become 200m. Any other stored radius is a real explicit choice
// and wins. Missing / non-numeric / non-positive → the entry
// radius (the room never had a radius at all).
export function resolveEntryRadius(radius) {
  const n = Number(radius);
  if (!Number.isFinite(n) || n <= 0) return ENTRY_RADIUS_METERS;
  if (n === 50 || n === 60) return ENTRY_RADIUS_METERS;
  return n;
}
