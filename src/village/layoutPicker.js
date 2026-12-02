import { bookstore } from './layouts/bookstore.js';
import { library } from './layouts/library.js';
import { asgardGames } from './layouts/asgardGames.js';
import { bar } from './layouts/bar.js';
import { agora } from './layouts/agora.js';
import { agoraPractice } from './layouts/agoraPractice.js';
import { buildAutoLayout } from './AutoLayout.js';

const NAME_KEYWORDS = [
  { words: ['barnes', 'noble', 'bookstore', 'booksellers'], layout: bookstore },
  { words: ['library', 'academic library', 'university library', 'public library'], layout: library },
];

const TAG_MAP = {
  books: bookstore,
  library: library,
  bar: bar,
  pub: bar,
};

function hasStructuredIndoorSource(roomData = null) {
  if (!roomData || typeof roomData !== 'object') return false;
  if (roomData.indoorLayout && typeof roomData.indoorLayout === 'object') return true;
  if (roomData.floorplan && typeof roomData.floorplan === 'object') return true;
  if (roomData.floorPlan && typeof roomData.floorPlan === 'object') return true;
  if (Array.isArray(roomData.indoorFloors) && roomData.indoorFloors.length) return true;
  if (Array.isArray(roomData.levels) && roomData.levels.length) return true;
  if (Array.isArray(roomData.elements) && roomData.elements.length) return true;
  if (Array.isArray(roomData.floors) && roomData.floors.length) return true;
  return false;
}

export function pickLayout(roomId = '', roomName = '', amenityTag = '', shopTag = '', roomShape = null, roomData = null) {
  const lower = (roomName + ' ' + roomId).toLowerCase();
  // Agora Practice Room v1 (`sq-practice-room-v1`): checked
  // BEFORE the 'agora' catch-all below — 'agora-practice'
  // contains 'agora', so without this the practice room would
  // get the live Agora layout.
  if (lower.includes('agora-practice')) return agoraPractice;
  if (lower.includes('asgard-games') || lower.includes('asgard games')) return asgardGames;
  if (lower.includes('lolas-depot') || lower.includes("lola's depot")) return bar;
  // Agora: the furnished big-space layout (layouts/agora.js), not the
  // auto-generated two-level scaffold. See VillageCanvas forceAgoraLayout.
  if (lower.includes('agora-houston') || lower.includes('agora')) return agora;
  const isLibrary = amenityTag === 'library' || lower.includes('library');
  if (isLibrary) return library;

  if (hasStructuredIndoorSource(roomData)) {
    return buildAutoLayout(roomId, roomName, amenityTag, shopTag, roomShape, roomData);
  }
  if (amenityTag && TAG_MAP[amenityTag]) return TAG_MAP[amenityTag];
  for (const { words, layout } of NAME_KEYWORDS) {
    if (words.some(w => lower.includes(w))) return layout;
  }
  // Auto-generate themed layout from OSM tags — no user input needed
  return buildAutoLayout(roomId, roomName, amenityTag, shopTag, roomShape, roomData);
}
