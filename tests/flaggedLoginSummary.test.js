// flaggedLoginSummary.test.js — Flagged Notes Login Summary v1
// (`sq-flagged-login-summary-v1`).
//
// The gap: the live moderator toast (`sq-notes-mod-alerts-v1`)
// only fires in the moment a report happens, and only to
// moderators online at that moment. A moderator who logs in
// AFTER a report never hears about it, and the Flagged panel is
// per-room only — a note reported at Lola's Depot is invisible
// to a moderator standing in the Agora, and nothing tells him
// to go look there.
//
// This kit sends a ONE-TIME-PER-SESSION summary on the
// moderator's first join_room of the socket session, naming
// every room he can manage that has flagged notes, with the
// count per room. It reuses the existing `note_flagged_notice`
// event and client path (VillageScene listener ->
// NoteSystem.onFlaggedNotice -> _setNoteNotice), so the client
// needs no change. The counts come from ONE direct query over
// the room_notes_state table — notes are loaded lazily per
// room, so nothing force-loads every room into memory.
//
// These tests cover the pure message helpers
// (src/village/noteState.js). socket.js boots a server on
// import and cannot run in vitest; the join_room wiring, the
// once-per-session gate, the per-room permission filter, and
// the DB query are verified by source-content pins, same as
// the join-race / moderation / strikes / mod-alerts kits.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  NOTE_FLAGGED_LOGIN_SUMMARY_MARKER,
  flaggedSummaryMessage,
  sortFlaggedSummaryRooms,
} from '../src/village/noteState.js';

const here = dirname(fileURLToPath(import.meta.url));
const socketSrc = readFileSync(join(here, '..', 'server', 'socket.js'), 'utf8');
const sceneSrc = readFileSync(join(here, '..', 'src', 'village', 'VillageScene.js'), 'utf8');
const noteSystemSrc = readFileSync(join(here, '..', 'src', 'village', 'NoteSystem.js'), 'utf8');

describe('marker', () => {
  it('exports the login-summary marker', () => {
    expect(NOTE_FLAGGED_LOGIN_SUMMARY_MARKER).toBe('sq-flagged-login-summary-v1');
  });

  it('marks server/socket.js', () => {
    expect(socketSrc).toContain('sq-flagged-login-summary-v1');
  });
});

describe('flaggedSummaryMessage — one room', () => {
  it('names the room with a singular note', () => {
    expect(
      flaggedSummaryMessage([{ roomId: 'agora-houston', roomName: 'Agora', count: 1 }])
    ).toBe('🚩 A note was reported at Agora (1 note) — open 🚩 Flagged there to review.');
  });

  it('names the room with a plural count', () => {
    expect(
      flaggedSummaryMessage([{ roomId: 'agora-houston', roomName: 'Agora', count: 3 }])
    ).toBe('🚩 A note was reported at Agora (3 notes) — open 🚩 Flagged there to review.');
  });

  it('falls back to the room id when there is no display name', () => {
    expect(
      flaggedSummaryMessage([{ roomId: 'osm-2180297848', roomName: '', count: 2 }])
    ).toBe(
      '🚩 A note was reported at osm-2180297848 (2 notes) — open 🚩 Flagged there to review.'
    );
  });
});

describe('flaggedSummaryMessage — several rooms', () => {
  it('names every room with its count', () => {
    expect(
      flaggedSummaryMessage([
        { roomId: 'agora-houston', roomName: 'Agora', count: 2 },
        { roomId: 'lolas-depot', roomName: "Lola's Depot", count: 1 },
      ])
    ).toBe(
      "🚩 Notes reported at: Agora (2 notes), Lola's Depot (1 note) — open 🚩 Flagged in that room to review."
    );
  });

  it('orders most-flagged first, then by room name', () => {
    expect(
      flaggedSummaryMessage([
        { roomId: 'lolas-depot', roomName: "Lola's Depot", count: 1 },
        { roomId: 'agora-houston', roomName: 'Agora', count: 3 },
        { roomId: 'shepherd-park', roomName: 'Shepherd Park', count: 3 },
      ])
    ).toBe(
      "🚩 Notes reported at: Agora (3 notes), Shepherd Park (3 notes), Lola's Depot (1 note) — open 🚩 Flagged in that room to review."
    );
  });

  it('drops zero-count and nameless entries', () => {
    expect(
      flaggedSummaryMessage([
        { roomId: 'agora-houston', roomName: 'Agora', count: 0 },
        { roomId: '', roomName: '', count: 5 },
        { roomId: 'lolas-depot', roomName: "Lola's Depot", count: 1 },
      ])
    ).toBe(
      "🚩 A note was reported at Lola's Depot (1 note) — open 🚩 Flagged there to review."
    );
  });
});

describe('flaggedSummaryMessage — nothing to report', () => {
  it('returns an empty string for no rooms', () => {
    expect(flaggedSummaryMessage([])).toBe('');
    expect(flaggedSummaryMessage()).toBe('');
    expect(flaggedSummaryMessage(null)).toBe('');
  });

  it('returns an empty string when every entry is zero-count', () => {
    expect(
      flaggedSummaryMessage([{ roomId: 'agora-houston', roomName: 'Agora', count: 0 }])
    ).toBe('');
  });
});

describe('sortFlaggedSummaryRooms', () => {
  it('sorts by count descending, then room name ascending, without mutating', () => {
    const input = [
      { roomId: 'b', roomName: 'Beta', count: 1 },
      { roomId: 'a', roomName: 'Alpha', count: 3 },
      { roomId: 'c', roomName: 'Gamma', count: 3 },
    ];
    const sorted = sortFlaggedSummaryRooms(input);
    expect(sorted.map((r) => r.roomName)).toEqual(['Alpha', 'Gamma', 'Beta']);
    // The input is untouched — the sorter returns a copy.
    expect(input.map((r) => r.roomName)).toEqual(['Beta', 'Alpha', 'Gamma']);
  });
});

describe('join_room wiring (source-content pins)', () => {
  it('calls the summary at the end of join_room, fire-and-forget', () => {
    // After broadcastRoomCounts() — the last step of the join —
    // the summary runs WITHOUT being awaited, so a slow DB query
    // can never delay the room_state / player_joined flow.
    expect(socketSrc).toMatch(
      /broadcastRoomCounts\(\);\s*\n\s*\/\/[^\n]*sq-flagged-login-summary-v1[^\n]*\n\s*sendFlaggedNotesSummary\(socket, [^)]+\)\.catch\(\(\) => \{\}\)/
    );
  });

  it('the helper gates once per socket session', () => {
    // The flag is checked first and set synchronously, before
    // the first await — two rapid join_rooms cannot both fire.
    expect(socketSrc).toContain('if (!socket || socket._flaggedSummarySent) return;');
    expect(socketSrc).toContain('socket._flaggedSummarySent = true;');
  });

  it('skips guests and skips silently with no pool', () => {
    expect(socketSrc).toMatch(
      /sendFlaggedNotesSummary[\s\S]*?id === 'guest' \|\| id\.endsWith\('@side\.quest'\)/
    );
    expect(socketSrc).toMatch(/sendFlaggedNotesSummary[\s\S]*?if \(!pool\) return;/);
  });

  it('counts flagged notes with ONE query over room_notes_state', () => {
    expect(socketSrc).toContain('SELECT room_id, data FROM room_notes_state');
    // The stored row is parsed with the same repairer the loader
    // uses, so expired notes never count.
    expect(socketSrc).toMatch(/sendFlaggedNotesSummary[\s\S]*?parseNoteState\(row\.data\)/);
    // A note counts when it has at least one flag or is hidden —
    // the same predicate serializeFlaggedNotes uses.
    expect(socketSrc).toMatch(
      /sendFlaggedNotesSummary[\s\S]*?noteFlagCount\(n\) > 0 \|\| n\.hidden/
    );
  });

  it('filters by what the joining user can manage', () => {
    // A global moderator sees every room; a venue-only moderator
    // sees only rooms where getVenuePermissions says canManage.
    // The helper skips a room when NEITHER holds, so a regular
    // player or guest matches nothing and gets no summary.
    expect(socketSrc).toMatch(
      /sendFlaggedNotesSummary[\s\S]*?!isGlobalModerator\(id\) && !getVenuePermissions\(roomId, id\)\.canManage/
    );
  });

  it('sends nothing when no manageable room has flagged notes', () => {
    // Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`):
    // the summary now ALSO names flagged flyers, so the notes
    // emit is conditional (only when a room has flagged notes)
    // and the function returns early only when there are no
    // flagged flyers either — sending nothing at all when
    // neither content type has anything to report.
    expect(socketSrc).toMatch(
      /sendFlaggedNotesSummary[\s\S]*?if \(counts\.length > 0\) \{/
    );
    expect(socketSrc).toMatch(
      /sendFlaggedNotesSummary[\s\S]*?if \(flyerCounts\.length === 0\) return;/
    );
  });

  it('reuses the existing note_flagged_notice event with rooms + message', () => {
    expect(socketSrc).toMatch(
      /sendFlaggedNotesSummary[\s\S]*?socket\.emit\('note_flagged_notice', \{\s*\n\s*rooms: [^,]+,\s*\n\s*message: flaggedSummaryMessage\(/
    );
    // Room names come from the existing display-name helper.
    expect(socketSrc).toMatch(
      /sendFlaggedNotesSummary[\s\S]*?roomDisplayName\(roomId\)/
    );
  });

  it('does not touch the live note_report toast', () => {
    // The live toast still fires only on the 1st flag and the
    // auto-hide threshold — this kit adds a login summary, it
    // does not change the live path.
    expect(socketSrc).toContain(
      'if (res.note && (res.flagCount === 1 || res.flagCount === NOTE_FLAG_HIDE_THRESHOLD))'
    );
  });
});

describe('client reuse (no new client event)', () => {
  it('VillageScene already routes note_flagged_notice to onFlaggedNotice', () => {
    expect(sceneSrc).toContain("socket.on('note_flagged_notice'");
    expect(sceneSrc).toContain('this.noteSystem?.onFlaggedNotice(payload);');
  });

  it('onFlaggedNotice displays only the server-owned message', () => {
    // The extra `rooms` array in the summary payload is ignored
    // by the client — it displays payload.message and nothing else.
    expect(noteSystemSrc).toMatch(
      /onFlaggedNotice\(payload = \{\}\) \{\s*\n\s*const msg = String\(payload\.message \|\| ''\);/
    );
  });
});
