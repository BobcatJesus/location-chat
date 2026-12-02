import { isWithinRadius } from '../src/geo.js';
import { getDistanceMeters } from '../src/geo.js';
// Places Sync v1 (`sq-places-sync-v1`): replacing one owner's home
// rooms with the merged list from the server. homeStorage.js
// imports nothing from this file, so there is no cycle.
import { isHomeRoom, homeOwnerOf } from '../src/village/homeStorage.js';
// Entry Radius 200 Everywhere v1 (`sq-entry-radius-200-everywhere-v1`):
// the one shared entry radius — every featured room is 200m now.
import { ENTRY_RADIUS_METERS } from '../src/village/roomRadius.js';

// Pre-defined GPS-anchored locations — Entry Radius 200 Everywhere v1
// (`sq-entry-radius-200-everywhere-v1`): every featured room is 200m now.
export const ROOMS = [
  {
    id: 'starbucks-spring',
    name: 'Starbucks 43rd',
    lat: 29.8287,
    lng: -95.4304,
    radiusMeters: ENTRY_RADIUS_METERS,
    kind: 'gps',
    contributors: ['system']
  },
  {
    id: 'mcdonalds-practice',
    name: "McDonald's Practice",
    lat: 29.7608,
    lng: -95.3624,
    radiusMeters: ENTRY_RADIUS_METERS,
    amenity: 'fast_food',
    tags: {
      name: "McDonald's Practice",
      brand: "McDonald's",
      amenity: 'fast_food',
    },
    kind: 'gps',
    contributors: ['system']
  },
  {
    id: 'md-anderson-library',
    name: 'MD Anderson Library',
    lat: 29.7218,
    lng: -95.3420,
    radiusMeters: ENTRY_RADIUS_METERS,
    amenity: 'library',
    buildingLevels: 2,
    source: 'gps+osm',
    placeType: 'university-library',
    roomShape: [
      { lat: 29.7237, lon: -95.3441 },
      { lat: 29.7236, lon: -95.3405 },
      { lat: 29.7228, lon: -95.3401 },
      { lat: 29.7214, lon: -95.3404 },
      { lat: 29.7207, lon: -95.3417 },
      { lat: 29.7208, lon: -95.3438 },
      { lat: 29.7219, lon: -95.3447 },
      { lat: 29.7231, lon: -95.3448 },
    ],
    tags: {
      name: 'MD Anderson Library',
      amenity: 'library',
      building: 'library',
      brand: 'University of Houston',
      operator: 'University of Houston',
      'building:levels': '2',
      'addr:city': 'Houston',
      'addr:state': 'Texas',
      'addr:country': 'US',
      website: 'https://libraries.uh.edu/',
      wikipedia: 'MD Anderson Library',
      campus: 'University of Houston',
      'library:type': 'academic',
      'building:architecture': 'modern-quad',
      'source:geometry': 'gps+osm',
    },
    metadata: {
      campus: 'University of Houston',
      neighborhood: 'University District',
      city: 'Houston',
      state: 'TX',
      country: 'US',
      osmCategory: 'library',
      footprintConfidence: 'approximate',
      osmFootprintSource: 'gps+osm-building-footprint',
      parcelHint: 'UH central library cluster',
      architectureHint: 'central atrium with stack wings',
      circulationPattern: 'lobby -> service desk -> stacks -> reading lounge',
    },
    kind: 'gps',
    contributors: ['system']
  },
  {
    id: 'agora-houston',
    name: 'Agora',
    lat: 29.7429,
    lng: -95.4026,
    radiusMeters: ENTRY_RADIUS_METERS,
    buildingLevels: 2,
    tags: {
      name: 'Agora',
      'building:levels': '2',
    },
    kind: 'gps',
    contributors: ['system']
  },
  // Agora Practice Room v1 (`sq-practice-room-v1`): the
  // reference illustration as its own room — a sandbox for
  // perfecting the look without touching the live Agora. Same
  // GPS spot as the Agora, nudged ~11m north so its map pin
  // does not sit exactly on top of the Agora's pin.
  {
    id: 'agora-practice',
    name: 'Agora Practice',
    lat: 29.7430,
    lng: -95.4026,
    radiusMeters: ENTRY_RADIUS_METERS,
    buildingLevels: 2,
    tags: {
      name: 'Agora Practice',
      'building:levels': '2',
    },
    kind: 'gps',
    contributors: ['system']
  },
  {
    id: 'downtown-hub',
    name: 'Downtown Plaza',
    lat: 29.7604,
    lng: -95.3698,
    radiusMeters: ENTRY_RADIUS_METERS,
    kind: 'gps',
    contributors: ['system']
  },
  {
    id: 'forest-gate',
    name: 'Forest Gate',
    lat: 29.7630,
    lng: -95.3720,
    radiusMeters: ENTRY_RADIUS_METERS,
    amenity: 'park',
    kind: 'gps',
    contributors: ['system']
  },
  {
    id: 'hermann-park',
    name: 'Hermann Park',
    lat: 29.7213,
    lng: -95.3903,
    radiusMeters: ENTRY_RADIUS_METERS,
    amenity: 'park',
    tags: {
      name: 'Hermann Park',
      amenity: 'park',
      leisure: 'park',
      water: 'pond',
      'addr:city': 'Houston',
      'addr:state': 'Texas',
      'addr:country': 'US',
    },
    metadata: {
      city: 'Houston',
      state: 'TX',
      country: 'US',
      osmCategory: 'park',
      landmark: 'McGovern Lake',
    },
    kind: 'gps',
    contributors: ['system']
  },
  {
    id: 'shepherd-park',
    name: 'Shepherd Park',
    lat: 29.834235,
    lng: -95.417500,
    radiusMeters: ENTRY_RADIUS_METERS,
    amenity: 'park',
    roomShape: [
      { lat: 29.8335422, lon: -95.4186888 },
      { lat: 29.8335639, lon: -95.4163778 },
      { lat: 29.8349965, lon: -95.4163985 },
      { lat: 29.8349885, lon: -95.4182790 },
      { lat: 29.8348102, lon: -95.4182811 },
      { lat: 29.8346319, lon: -95.4183171 },
      { lat: 29.8343713, lon: -95.4184029 },
      { lat: 29.8340191, lon: -95.4185923 },
      { lat: 29.8337291, lon: -95.4186845 },
      { lat: 29.8335422, lon: -95.4186888 },
    ],
    kind: 'gps',
    contributors: ['system']
  },
  {
    id: 'asgard-games',
    name: 'Asgard Games',
    lat: 29.7365705,
    lng: -95.4109610,
    radiusMeters: ENTRY_RADIUS_METERS,
    amenity: 'games',
    tags: {
      name: 'Asgard Games',
      shop: 'games',
      'addr:housenumber': '3302',
      'addr:street': 'South Shepherd Drive',
      'addr:city': 'Houston',
      'addr:state': 'Texas',
      'addr:country': 'US',
    },
    kind: 'gps',
    contributors: ['system'],
  },
  {
    id: 'sunset-temple',
    name: 'Sunset Temple',
    lat: 29.7585,
    lng: -95.3670,
    radiusMeters: ENTRY_RADIUS_METERS,
    kind: 'gps',
    contributors: ['system']
  },
  {
    id: 'lolas-depot',
    name: "Lola's Depot",
    lat: 29.74831,
    lng: -95.39097,
    radiusMeters: ENTRY_RADIUS_METERS,
    amenity: 'bar',
    tags: {
      name: "Lola's Depot",
      amenity: 'bar',
      'addr:housenumber': '2327',
      'addr:street': 'Grant St',
      'addr:city': 'Houston',
      'addr:state': 'Texas',
      'addr:country': 'US',
    },
    metadata: {
      city: 'Houston',
      state: 'TX',
      country: 'US',
      neighborhood: 'Montrose',
    },
    kind: 'gps',
    contributors: ['system']
  }
];

// User-created rooms — private by default, persisted in localStorage per owner
export const USER_CREATED_ROOMS = [];

const STORAGE_KEY = 'sidequest_user_rooms';

export function loadUserRooms(ownerId) {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    // Load rooms owned by this user, invited rooms, and globally visible public rooms.
    const mine = all.filter((r) => r.ownerId === ownerId || r.invitedIds?.includes(ownerId) || r.isPublic === true);
    mine.forEach(r => { if (!USER_CREATED_ROOMS.find(x => x.id === r.id)) USER_CREATED_ROOMS.push(r); });
  } catch {}
}

// Entry Radius 200 Everywhere v1 (`sq-entry-radius-200-everywhere-v1`): new user rooms default to 200m.
export function createUserRoom({ id, name, lat, lng, radiusMeters = ENTRY_RADIUS_METERS, contributor, ownerId, isPublic = false, kind = 'user-created' }) {
  // Id-keyed dedupe: a fast double-tap on a create button must not
  // register the same room twice. Normal rooms get a fresh
  // `user-<timestamp>` id each time, so this only bites for
  // deterministic ids — the home room (`home-<owner>`), where a
  // second create is refused by the UI and this is the backstop.
  const existing = USER_CREATED_ROOMS.find((r) => r.id === id);
  if (existing) return existing;
  const room = {
    id,
    name,
    lat,
    lng,
    radiusMeters,
    kind,
    contributors: contributor ? [contributor] : ['anonymous'],
    ownerId: ownerId || 'unknown',
    invitedIds: [],
    isPublic: Boolean(isPublic),
  };
  USER_CREATED_ROOMS.push(room);
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    all.push(room);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {}
  return room;
}

// Find one user room by id — in-memory first, then the persisted
// store (so the answer is right even before loadUserRooms runs).
// Used by the Create Home flow: a home is a user room with id
// `home-<owner>`, so this is the "does this player have a home?"
// check. Returns the room or null.
export function findUserRoomById(roomId) {
  if (!roomId) return null;
  const inMemory = USER_CREATED_ROOMS.find((r) => r.id === roomId);
  if (inMemory) return inMemory;
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return all.find((r) => r.id === roomId) || null;
  } catch {
    return null;
  }
}

export function deleteUserRoom(roomId, ownerId) {
  if (!roomId) return false;
  let removed = false;

  for (let i = USER_CREATED_ROOMS.length - 1; i >= 0; i -= 1) {
    const room = USER_CREATED_ROOMS[i];
    const ownerMatches = !ownerId || room.ownerId === ownerId;
    if (room.id === roomId && ownerMatches) {
      USER_CREATED_ROOMS.splice(i, 1);
      removed = true;
    }
  }

  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    const next = all.filter((room) => {
      if (room.id !== roomId) return true;
      if (!ownerId) return false;
      return room.ownerId !== ownerId;
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {}

  return removed;
}

// Accept a room shared via invite link and add it to this user's visible rooms
export function acceptRoomInvite(room, ownerId) {
  if (USER_CREATED_ROOMS.find(r => r.id === room.id)) return;
  USER_CREATED_ROOMS.push(room);
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!all.find(r => r.id === room.id)) {
      all.push({ ...room, invitedIds: [ownerId] });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    }
  } catch {}
}

// Places Sync v1 (`sq-places-sync-v1`): replace ONE owner's home
// rooms in the in-memory list and in localStorage with a new list
// (the merged list from the server, or the merged list the client
// computed). Other rooms — community creations, invited rooms,
// other owners' rooms — are untouched. The merged list is the sync
// truth for this owner's places: it is what the map pins, the
// create-option count, and the mailbox resolution all read.
export function replaceOwnerHomeRooms(ownerKey, rooms) {
  const key = typeof ownerKey === 'string' ? ownerKey : '';
  const next = (Array.isArray(rooms) ? rooms : []).filter((r) => r && r.id);
  // Keep the local record's extra fields (contributors, invitedIds,
  // isPublic) when an id matches — the merged records are stripped
  // wire shapes, and the incoming values win for the sync fields
  // (name, coords, radius, kind, owner).
  const localById = new Map();
  for (const room of USER_CREATED_ROOMS) {
    if (room && isHomeRoom(room.id) && homeOwnerOf(room.id) === key) {
      localById.set(room.id, room);
    }
  }
  const enriched = next.map((room) => ({ ...(localById.get(room.id) || {}), ...room }));
  for (let i = USER_CREATED_ROOMS.length - 1; i >= 0; i -= 1) {
    const room = USER_CREATED_ROOMS[i];
    if (room && isHomeRoom(room.id) && homeOwnerOf(room.id) === key) {
      USER_CREATED_ROOMS.splice(i, 1);
    }
  }
  enriched.forEach((room) => {
    if (!USER_CREATED_ROOMS.find((r) => r.id === room.id)) USER_CREATED_ROOMS.push(room);
  });
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    const kept = all.filter((room) => !(room && isHomeRoom(room.id) && homeOwnerOf(room.id) === key));
    kept.push(...enriched);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
  } catch {}
  return enriched;
}

export function getAllRooms() {
  return [...ROOMS, ...USER_CREATED_ROOMS];
}

/**
 * Matches user coordinates to the first eligible location room.
 */
export function getRoomForCoordinates(userLat, userLng) {
  return getAllRooms().find((room) => isWithinRadius(userLat, userLng, room.lat, room.lng, room.radiusMeters)) || null;
}



/**
 * Finds the room matching the user's GPS coordinates
 */
export function findRoomByLocation(userLat, userLng) {
  const allRooms = getAllRooms();

  for (const room of allRooms) {
    const distance = getDistanceMeters(userLat, userLng, room.lat, room.lng);

    if (distance <= room.radiusMeters) {
      return { room, distance: Math.round(distance) };
    }
  }

  return null;
}


