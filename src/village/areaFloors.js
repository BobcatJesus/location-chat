// areaFloors.js — Agora & Lola's new areas v1 (`sq-agora-lola-areas-v1`).
//
// The Agora gains an upstairs and an outdoor patio; Lola's Depot
// gains an outdoor beer garden. All three are extra FLOORS on the
// rooms' existing layouts (the bookstore pattern: floors switch by
// walking onto a stairs/escalator/door zone with a toFloor, see
// RoomLayout.checkEscalator + VillageScene._switchFloor), not new
// rooms and not new systems.
//
//   Agora:  floor 0 ground (unchanged), floor 1 upstairs (reading
//           nook + more seating), floor 2 patio (outdoor).
//   Lola's: floor 0 ground (unchanged), floor 1 beer garden (outdoor).
//
// Two rules the new floors live by:
//   1. GROUND-FLOOR-ONLY CONTENT. The Agora's ground-floor systems
//      (shared puzzle, trim-the-tree, Christmas lights, Santa hat,
//      Santa's present, hidden key) draw world objects from the
//      CURRENT floor's zones/bounds, so without a gate they would
//      leak onto the patio and upstairs (a puzzle table in the
//      middle of the patio, a second tree upstairs). Their `enabled`
//      getters now also require the ground floor (isGroundFloor) —
//      every draw path in those systems (refresh, the 1s update
//      respawn check, and applyState's _drawAll) already funnels
//      through `enabled`, so one gate covers all three. The cat
//      was deliberately NOT gated by this kit — she wandered out
//      to the patio and upstairs with the player — but Agora Cat
//      Ground Floor v1 (`sq-agora-cat-ground-floor-v1`) gates her
//      too: CafeCat.enabled now requires the ground floor, so she
//      stays in the cafe and never appears on the patio or
//      upstairs (her pets/asleep state survives the trip — refresh
//      clears only her entities, not her state).
//   2. OUTDOOR FLOORS. A patio/beer-garden floor carries
//      `outdoor: true` in its layout definition. The room itself
//      stays an indoor room (isOutdoorLocation is room-level), so
//      the day/night grade and the park handling do not change;
//      only the snowfall gate is floor-aware (snowfall.js reads
//      isOutdoorFloor on every floor switch via refresh()).
//
// Pure logic, no Phaser and no Node APIs, so it is testable in
// vitest and importable from anywhere.

export const AGORA_LOLA_AREAS_MARKER = 'sq-agora-lola-areas-v1';

// Floor indices, in layout order (layout.floors array order).
export const AGORA_FLOOR = {
  GROUND: 0,
  UPSTAIRS: 1,
  PATIO: 2,
};
export const LOLAS_FLOOR = {
  GROUND: 0,
  BEER_GARDEN: 1,
};

/** Is this floor of this layout an outdoor floor (patio / beer
 *  garden)? A floor is outdoor when its layout definition carries
 *  `outdoor: true`. Anything else (including a missing floor) is
 *  indoor. */
export function isOutdoorFloor(layout, floorIndex) {
  const floors = layout?.floors;
  if (!Array.isArray(floors)) return false;
  const floor = floors[floorIndex];
  return floor?.outdoor === true;
}

/** Is this floor index the ground floor (index 0)? The scene's
 *  currentFloor is undefined before the scene sets it, and the
 *  ground floor is the default — so undefined counts as ground. */
export function isGroundFloor(floorIndex) {
  return (floorIndex ?? 0) === 0;
}

/** Is this scene on its ground floor? The ground-floor gate for
 *  the Agora systems (see the module header): the scene's
 *  currentFloor is 0 on the ground floor, 1+ upstairs/outside. */
export function isSceneOnGroundFloor(scene) {
  return isGroundFloor(scene?.currentFloor);
}
