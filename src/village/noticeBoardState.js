// noticeBoardState.js — shared notice-board rules for EVERY room
// (Notice Board v1, `sq-notice-board-v1`; boards in every location,
// `sq-notice-board-everywhere-v1`).
//
// Pure logic, no Phaser and no Node APIs, so BOTH sides import it:
//   - server/socket.js (canonical room state, validates every pin
//     and removal)
//   - src/village/NoticeBoardSystem.js (local state + instant feedback)
//
// The board hangs by the room's entrance — Agora's south wall west
// of the door (see layouts/agora.js), Lola's south wall, the Library
// ground floor, a post by the park entry, or a synthetic spot near
// the entrance in any other room (see noticeBoardPlacement.js).
// A flyer pinned here is visible to EVERYONE in the room, unlike a
// only its owner sees. Pinning is free; making the flyer still costs
// 5 coins (inventory v1 rule, unchanged), and pinning removes the
// flyer from your pocket (it frees the slot).
//
// FLYER REPORT/STRIKE v1 (`sq-flyer-report-strike-v1`): flyers
// get the same report/strike model notes have, on the SHARED
// strike pool (server/strikePersist.js, player_strikes — one
// strike count, one mute that stops the player from BOTH leaving
// notes AND pinning flyers). Report + auto-hide at 3 flags, a
// moderator-only flagged list, and a moderator-decided strike —
// never automatic. Auto-hide hides a flyer but does NOT strike
// its author. Guests CAN report flyers (like notes) but cannot
// pin them (guest pin block, unchanged).
//
// NUMBERS THE USER DID NOT DECIDE (picked here, documented):
//   - NOTICE_BOARD_MAX_FLYERS = 10: when the 11th flyer is pinned,
//     the OLDEST one falls off the board (it is gone, not returned).
//   - Taking down your OWN flyer returns it to your pocket if there
//     is room; if your pocket is full, it is discarded.
//   - A moderator can take down ANY flyer (reuse of the existing
//     moderator check); a moderator removal discards the flyer —
//     it does NOT go back to its owner's pocket.
//   - State is persisted to Postgres per room (Notice Board
//     Persistence v1, `sq-notice-board-persist-v1`): a Railway
//     restart restores the pinned flyers instead of wiping the
//     board clean. Without a DB the boards stay in-memory only.
//   - FLYER_FLAG_HIDE_THRESHOLD = 3 flags from 3 different
//     players (same builder default as notes) — a flyer hides
//     itself at 3 flags and waits for moderator review.

import { sortFlaggedSummaryRooms } from './noteState.js';

export const NOTICE_BOARD_MARKER = 'sq-notice-board-v1';
// Boards in every location (not just Agora) — marker for the
// everywhere landing check.
export const NOTICE_BOARD_EVERYWHERE_MARKER = 'sq-notice-board-everywhere-v1';
// Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`) — marker
// for the flyer moderation landing check.
export const FLYER_REPORT_STRIKE_MARKER = 'sq-flyer-report-strike-v1';
// Notice Board Guest Pin Block v1 (`sq-board-guest-pin-block-v1`):
// guests can READ the board but cannot pin a flyer to it. The exact
// words a guest is told are the user's own, parallel to the notes
// message ("you need an account before you can post notes"). The
// server sends these words in the board_pin_result refusal, so the
// client never hardcodes its own copy.
export const GUEST_BOARD_MESSAGE = 'you need an account before you can pin a flyer';
export const NOTICE_BOARD_MAX_FLYERS = 10;
// Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): 3 flags
// from 3 different players auto-hides a flyer — same threshold
// as notes.
export const FLYER_FLAG_HIDE_THRESHOLD = 3;
// Flyers are the inventory v1 flyers: same limits.
export const NOTICE_BOARD_TITLE_MAX = 60;
export const NOTICE_BOARD_TEXT_MAX = 200;

/** A pinned flyer: { id, title, text, addedBy, addedByName, createdAt,
 *   flaggedBy, hidden }.
 * `addedBy` is the pinner's user id (their email, same as the puzzle's
 * contributors list) — it is what "your own flyer" means. Unlike
 * notes, flyers are NOT anonymous: the board shows who pinned each
 * one ("Pinned by {name}"), so addedByName rides the wire.
 * `flaggedBy` (sq-flyer-report-strike-v1) is the list of player ids
 * who reported this flyer — one flag per player, the author never
 * included. `hidden` is true once the flyer reached
 * FLYER_FLAG_HIDE_THRESHOLD flags: it leaves the board and cannot
 * be read by non-moderators until a moderator restores it. Both
 * live in the storage serialization and in the moderator-only
 * flagged list; the wire state carries neither. */
export function createNoticeBoardState() {
  return {
    flyers: [], // oldest first; pinning past the cap drops flyers[0]
  };
}

/** Clean a flyer payload the way the server accepts it. Returns the
 * cleaned flyer or null when it has no usable title or text. */
export function cleanFlyer(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const title = String(r.title || '').trim().slice(0, NOTICE_BOARD_TITLE_MAX);
  const text = String(r.text || '').trim().slice(0, NOTICE_BOARD_TEXT_MAX);
  if (!title || !text) return null;
  return {
    id: String(r.id || '').trim()
      || `board-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    text,
    addedBy: String(r.addedBy || ''),
    addedByName: String(r.addedByName || 'Someone').slice(0, 80) || 'Someone',
    createdAt: Number(r.createdAt) || Date.now(),
    // sq-flyer-report-strike-v1: flags and hidden survive a restart
    // through the storage serialization — a restart must never
    // un-hide a flagged flyer. flaggedBy is deduped here, so a
    // stored row can never carry the same player twice.
    flaggedBy: Array.isArray(r.flaggedBy)
      ? [...new Set(r.flaggedBy.map((v) => String(v)).filter(Boolean))]
      : [],
    hidden: Boolean(r.hidden),
  };
}

/**
 * Pin a flyer to the board. Returns { ok, flyer?, dropped?, reason? }.
 * Fails on an empty/duplicate flyer. When the board is full (10),
 * the OLDEST flyer falls off — `dropped` carries it, so the caller
 * can say so. The dropped flyer is gone, not returned to anyone.
 */
export function pinFlyer(state, raw) {
  const flyer = cleanFlyer(raw);
  if (!flyer) return { ok: false, reason: 'empty-flyer' };
  const list = state.flyers || (state.flyers = []);
  if (list.some((f) => f.id === flyer.id)) return { ok: false, reason: 'duplicate' };
  let dropped = null;
  if (list.length >= NOTICE_BOARD_MAX_FLYERS) {
    dropped = list.shift();
  }
  list.push(flyer);
  return { ok: true, flyer, dropped };
}

/** May this user take this flyer down? Own flyers, or any flyer for
 * a moderator. The server re-checks this — never trust the client. */
export function canRemoveFlyer(flyer, userId, isModerator) {
  if (!flyer) return false;
  if (isModerator) return true;
  return Boolean(userId) && String(flyer.addedBy) === String(userId);
}

/**
 * Take a flyer down. Returns { ok, flyer?, reason? } — reason is
 * 'not-found' or 'not-allowed'. The caller decides what happens to
 * the flyer afterwards: back to the owner's pocket if they took it
 * down themselves and have room, discarded otherwise (a moderator
 * removal always discards it).
 */
export function removeFlyer(state, flyerId, userId, isModerator) {
  const list = state.flyers || (state.flyers = []);
  const idx = list.findIndex((f) => f.id === String(flyerId));
  if (idx < 0) return { ok: false, reason: 'not-found' };
  const flyer = list[idx];
  if (!canRemoveFlyer(flyer, userId, isModerator)) return { ok: false, reason: 'not-allowed' };
  list.splice(idx, 1);
  return { ok: true, flyer };
}

// ---- flyer moderation (`sq-flyer-report-strike-v1`) -----------------------

/** How many different players have flagged this flyer. */
export function flyerFlagCount(flyer) {
  return Array.isArray(flyer?.flaggedBy) ? flyer.flaggedBy.length : 0;
}

/**
 * Report a flyer. Returns { ok, flyer?, flagCount?, hidden?, reason? }.
 * Reasons: 'not-found', 'own-flyer' (the author cannot report
 * their own flyer — reporting yourself would be a way to hide
 * your own flyer on demand), 'already-flagged' (one flag per
 * player). On success the player's id joins flaggedBy; when the
 * count reaches FLYER_FLAG_HIDE_THRESHOLD the flyer hides itself.
 * A flyer that is already hidden can still be flagged (more
 * evidence for the moderator) — hidden stays true. Guests CAN
 * report (like notes): the server never blocks reporting by
 * guest, only pinning.
 */
export function flagFlyer(state, flyerId, userId) {
  const list = state.flyers || (state.flyers = []);
  const flyer = list.find((f) => f.id === String(flyerId));
  if (!flyer) return { ok: false, reason: 'not-found' };
  const uid = String(userId || '');
  if (!uid) return { ok: false, reason: 'not-allowed' };
  if (String(flyer.addedBy) === uid) return { ok: false, reason: 'own-flyer' };
  if (!Array.isArray(flyer.flaggedBy)) flyer.flaggedBy = [];
  if (flyer.flaggedBy.some((v) => String(v) === uid)) {
    return { ok: false, reason: 'already-flagged' };
  }
  flyer.flaggedBy.push(uid);
  if (flyerFlagCount(flyer) >= FLYER_FLAG_HIDE_THRESHOLD) flyer.hidden = true;
  return { ok: true, flyer, flagCount: flyerFlagCount(flyer), hidden: Boolean(flyer.hidden) };
}

/**
 * Restore a flagged/hidden flyer (moderator only). Clears every
 * flag and unhides it, so it is back on the board and can be
 * flagged again from scratch. Returns { ok, flyer?, reason? } —
 * reason is 'not-found' or 'not-allowed'. Idempotent: restoring
 * a flyer with nothing to clear still succeeds.
 */
export function restoreFlyer(state, flyerId, userId, isModerator) {
  if (!isModerator) return { ok: false, reason: 'not-allowed' };
  const list = state.flyers || (state.flyers = []);
  const flyer = list.find((f) => f.id === String(flyerId));
  if (!flyer) return { ok: false, reason: 'not-found' };
  flyer.flaggedBy = [];
  flyer.hidden = false;
  return { ok: true, flyer };
}

/** Plain JSON copy safe to send over the socket.
 * sq-flyer-report-strike-v1: a HIDDEN flyer is left out entirely —
 * it is not on the board and cannot be read by non-moderators —
 * and flaggedBy never goes over the wire either. `count` is the
 * visible count, matching the list. */
export function serializeNoticeBoardState(state) {
  const s = state || createNoticeBoardState();
  const visible = (s.flyers || []).filter((f) => !f.hidden);
  return {
    flyers: visible.map((f) => ({
      id: String(f.id),
      title: String(f.title || ''),
      text: String(f.text || ''),
      addedBy: String(f.addedBy || ''),
      addedByName: String(f.addedByName || 'Someone'),
      createdAt: Number(f.createdAt) || 0,
    })),
    count: visible.length,
    max: NOTICE_BOARD_MAX_FLYERS,
  };
}

/** Storage serialization: the same flyers WITH addedBy, flaggedBy
 * and hidden, so a restart restores who may take each flyer down
 * and which flyers are flagged/hidden. Only the persist layer
 * uses this — it never goes over the socket.
 * sq-flyer-report-strike-v1: flaggedBy and hidden are stored too —
 * a restart must never un-hide a flagged flyer or forget who
 * already flagged it. */
export function serializeNoticeBoardStateForStorage(state) {
  const s = state || createNoticeBoardState();
  return {
    flyers: (s.flyers || []).map((f) => ({
      id: String(f.id),
      title: String(f.title || ''),
      text: String(f.text || ''),
      addedBy: String(f.addedBy || ''),
      addedByName: String(f.addedByName || 'Someone'),
      createdAt: Number(f.createdAt) || 0,
      flaggedBy: Array.isArray(f.flaggedBy) ? [...f.flaggedBy] : [],
      hidden: Boolean(f.hidden),
    })),
    count: (s.flyers || []).length,
    max: NOTICE_BOARD_MAX_FLYERS,
  };
}

/** Moderator-only review list (sq-flyer-report-strike-v1): every
 * flyer that has been flagged at least once, or is hidden. This
 * is the ONE place the author id is ever sent in a flagged list
 * — the response goes only to a moderator (the server gates the
 * request), never to the room. Sorted most-flagged first, then
 * oldest first, so the worst flyer is on top.
 * `strikeCountsByAuthor` is an optional map authorId -> ACTIVE
 * strike count (the server fills it from the shared strikes
 * store). Each entry carries `strikeCount` so the moderator can
 * see a repeat offender before deciding whether this flyer
 * earns another strike. */
export function serializeFlaggedFlyers(state, roomId, strikeCountsByAuthor = {}) {
  const s = state || createNoticeBoardState();
  const counts = strikeCountsByAuthor && typeof strikeCountsByAuthor === 'object'
    ? strikeCountsByAuthor
    : {};
  const flagged = (s.flyers || [])
    .filter((f) => flyerFlagCount(f) > 0 || f.hidden)
    .map((f) => ({
      id: String(f.id),
      title: String(f.title || ''),
      text: String(f.text || ''),
      addedBy: String(f.addedBy || ''),
      addedByName: String(f.addedByName || 'Someone'),
      flagCount: flyerFlagCount(f),
      hidden: Boolean(f.hidden),
      strikeCount: Number(counts[String(f.addedBy || '')]) || 0,
      createdAt: Number(f.createdAt) || 0,
    }))
    .sort((a, b) => (b.flagCount - a.flagCount) || (a.createdAt - b.createdAt));
  return { roomId: String(roomId || ''), flyers: flagged, count: flagged.length };
}

// Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): merge the
// per-room flagged lists into ONE all-rooms list for the moderator
// review panel, so he can see and act on a flyer from ANY room
// without traveling to it. Each entry is the usual flagged shape
// (id, title, text, addedBy, addedByName, flagCount, hidden,
// strikeCount, createdAt) PLUS the room it came from. Sorted the
// same way as the per-room list: most-flagged first, then earliest
// createdAt. `rooms` is [{ roomId, roomName, state }] — the caller
// (server) has already filtered to rooms this moderator can
// manage, so every entry is one he may act on.
export function collectFlaggedFlyersAllRooms(rooms, strikeCountsByAuthor = {}) {
  const out = [];
  for (const entry of rooms || []) {
    const roomId = String(entry?.roomId || '');
    const roomName = String(entry?.roomName || roomId || '');
    const listed = serializeFlaggedFlyers(entry?.state, roomId, strikeCountsByAuthor).flyers || [];
    for (const flyer of listed) {
      out.push({ ...flyer, roomId, roomName });
    }
  }
  out.sort((a, b) => (b.flagCount - a.flagCount) || (a.createdAt - b.createdAt));
  return out;
}

/** Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): the
 * server-owned wording for the moderator notice. The server
 * builds the full message string and sends it in the
 * `board_flagged_notice` payload — the client never hardcodes
 * its own copy (same pattern as flaggedNoticeMessage for notes).
 * The notice fires on the 1st flag of a flyer and again when it
 * auto-hides at the threshold — never on the 2nd flag, or one
 * flyer would mean three toasts. */

/** Shorten flyer text for the toast: first 80 chars, with an
 * ellipsis when longer. Newlines collapse to spaces so the
 * toast stays one line. */
export function flyerTextSnippet(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  return t.length > 80 ? `${t.slice(0, 80)}…` : t;
}

/** The exact moderator message. `hidden` picks the auto-hide
 * wording; otherwise it is a first-flag report with the count. */
export function flaggedFlyerNoticeMessage({ roomName, snippet, flagCount, hidden } = {}) {
  const room = String(roomName || '');
  const snip = String(snippet || '');
  if (hidden) {
    return `🚩 A flyer in ${room} was hidden after ${FLYER_FLAG_HIDE_THRESHOLD} flags — “${snip}”`;
  }
  const count = Number(flagCount) || 1;
  return `🚩 Flyer reported in ${room} — “${snip}” (${count} flag${count === 1 ? '' : 's'})`;
}

/** Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`):
 * the exact one-time login summary message for flagged flyers,
 * naming every room with flagged flyers and its count. One room:
 * "A flyer was reported at {room} ({n} flyer[s]) — open 🚩
 * Flagged there to review." Several rooms: "Flyers reported at:
 * {room} ({n}), {room} ({n}) — open 🚩 Flagged in that room to
 * review." Entries with no name or a zero count are dropped; an
 * empty list returns '' (the server sends nothing at all then).
 * Ordering is the same as the notes summary — most-flagged
 * first, then room name ascending. */
export function flaggedFlyersSummaryMessage(rooms = []) {
  const list = sortFlaggedSummaryRooms(rooms).filter(
    (r) => r.roomName && r.count > 0
  );
  if (list.length === 0) return '';
  const part = (r) => `${r.roomName} (${r.count} ${r.count === 1 ? 'flyer' : 'flyers'})`;
  if (list.length === 1) {
    return `🚩 A flyer was reported at ${part(list[0])} — open 🚩 Flagged there to review.`;
  }
  return `🚩 Flyers reported at: ${list.map(part).join(', ')} — open 🚩 Flagged in that room to review.`;
}

/** Validate an incoming state object (never trust the wire). */
export function parseNoticeBoardState(raw) {
  const s = createNoticeBoardState();
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.flyers)) return s;
  for (const entry of raw.flyers.slice(0, NOTICE_BOARD_MAX_FLYERS)) {
    const flyer = cleanFlyer(entry);
    if (!flyer) continue;
    if (s.flyers.some((f) => f.id === flyer.id)) continue;
    s.flyers.push(flyer);
  }
  return s;
}
