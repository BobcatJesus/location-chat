// notesGlobalFlagged.test.js — Notes Global Flagged Review v1
// (`sq-notes-global-flagged-v1`).
//
// The gap: a moderator should not have to travel to the room a
// note is in — the review panel must show the note wherever the
// moderator is, and he must be able to act on it from there.
// Three blockers, all verified in code:
//   (1) The Flagged panel is per-room only (`note_flagged_list`
//       with roomId).
//   (2) The server's `note_delete`, `note_restore`, and
//       `note_strike` handlers all return early unless the user
//       is IN that room (`rooms[roomId][socket.id]`), so even if
//       the panel showed a note from another room the server
//       would silently refuse the take-down / restore / strike.
//   (3) The client always sends `this.scene.roomId` (the
//       CURRENT room), never the note's room.
// This kit adds a moderator-only all-rooms list
// (`note_flagged_list_all`), relaxes the room-membership gate
// FOR MODERATORS ONLY in the three action handlers, threads the
// note's roomId through the client, and gives the panel an
// "All rooms" (default) / "This room" scope toggle.
//
// These tests cover the pure all-rooms collector
// (src/village/noteState.js). socket.js boots a server on
// import and cannot run in vitest; the all-rooms handler, the
// relaxed gates, and the permission filter are verified by
// source-content pins, same as the join-race / moderation /
// strikes / mod-alerts / login-summary kits.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  NOTE_GLOBAL_FLAGGED_MARKER,
  collectFlaggedNotesAllRooms,
  createNoteState,
} from '../src/village/noteState.js';

const here = dirname(fileURLToPath(import.meta.url));
const socketSrc = readFileSync(join(here, '..', 'server', 'socket.js'), 'utf8');
const noteStateSrc = readFileSync(join(here, '..', 'src', 'village', 'noteState.js'), 'utf8');
const noteSystemSrc = readFileSync(join(here, '..', 'src', 'village', 'NoteSystem.js'), 'utf8');
const sceneSrc = readFileSync(join(here, '..', 'src', 'village', 'VillageScene.js'), 'utf8');
const panelSrc = readFileSync(join(here, '..', 'src', 'village', 'FlaggedNotesPanel.jsx'), 'utf8');
const canvasSrc = readFileSync(join(here, '..', 'src', 'village', 'VillageCanvas.jsx'), 'utf8');

function roomState(notes) {
  const s = createNoteState();
  s.notes = notes.map((n) => ({
    id: String(n.id),
    text: String(n.text || ''),
    authorId: String(n.authorId || ''),
    x: Number(n.x) || 0,
    y: Number(n.y) || 0,
    createdAt: Number(n.createdAt) || 0,
    flaggedBy: Array.isArray(n.flaggedBy) ? [...n.flaggedBy] : [],
    hidden: Boolean(n.hidden),
  }));
  return s;
}

describe('marker', () => {
  it('exports the global-flagged marker', () => {
    expect(NOTE_GLOBAL_FLAGGED_MARKER).toBe('sq-notes-global-flagged-v1');
  });

  it('marks server/socket.js', () => {
    expect(socketSrc).toContain('sq-notes-global-flagged-v1');
  });

  it('marks src/village/NoteSystem.js', () => {
    expect(noteSystemSrc).toContain('sq-notes-global-flagged-v1');
  });

  it('marks src/village/FlaggedNotesPanel.jsx', () => {
    expect(panelSrc).toContain('sq-notes-global-flagged-v1');
  });
});

describe('collectFlaggedNotesAllRooms — pure', () => {
  it('merges rooms and stamps roomId + roomName on every entry', () => {
    const out = collectFlaggedNotesAllRooms([
      {
        roomId: 'agora-houston',
        roomName: 'Agora',
        state: roomState([{ id: 'n1', text: 'bad', authorId: 'a@x.com', flaggedBy: ['p1'], createdAt: 100 }]),
      },
      {
        roomId: 'lolas-depot',
        roomName: "Lola's Depot",
        state: roomState([{ id: 'n2', text: 'worse', authorId: 'b@x.com', flaggedBy: ['p1', 'p2'], createdAt: 50 }]),
      },
    ]);
    expect(out).toHaveLength(2);
    expect(out.find((n) => n.id === 'n1')).toMatchObject({ roomId: 'agora-houston', roomName: 'Agora' });
    expect(out.find((n) => n.id === 'n2')).toMatchObject({ roomId: 'lolas-depot', roomName: "Lola's Depot" });
  });

  it('sorts most-flagged first, then earliest createdAt', () => {
    const out = collectFlaggedNotesAllRooms([
      {
        roomId: 'r1', roomName: 'R1',
        state: roomState([
          { id: 'low', text: 'l', authorId: 'a', flaggedBy: ['p1'], createdAt: 10 },
          { id: 'high', text: 'h', authorId: 'a', flaggedBy: ['p1', 'p2', 'p3'], createdAt: 99 },
        ]),
      },
      {
        roomId: 'r2', roomName: 'R2',
        state: roomState([{ id: 'mid', text: 'm', authorId: 'a', flaggedBy: ['p1', 'p2'], createdAt: 5 }]),
      },
    ]);
    expect(out.map((n) => n.id)).toEqual(['high', 'mid', 'low']);
  });

  it('drops unflagged notes but keeps hidden ones (hidden with 0 flags counts)', () => {
    const out = collectFlaggedNotesAllRooms([
      {
        roomId: 'r1', roomName: 'R1',
        state: roomState([
          { id: 'clean', text: 'ok', authorId: 'a', flaggedBy: [], hidden: false, createdAt: 1 },
          { id: 'hid', text: 'was bad', authorId: 'a', flaggedBy: [], hidden: true, createdAt: 2 },
        ]),
      },
    ]);
    expect(out.map((n) => n.id)).toEqual(['hid']);
  });

  it('keeps x, y and the author strike count on each entry', () => {
    const out = collectFlaggedNotesAllRooms(
      [
        {
          roomId: 'r1', roomName: 'R1',
          state: roomState([{ id: 'n1', text: 'bad', authorId: 'a@x.com', x: 300, y: 640, flaggedBy: ['p1'], createdAt: 1 }]),
        },
      ],
      { 'a@x.com': 2 },
    );
    expect(out[0]).toMatchObject({ x: 300, y: 640, strikeCount: 2, flagCount: 1 });
  });

  it('returns [] for rooms with no flagged notes', () => {
    expect(collectFlaggedNotesAllRooms([
      { roomId: 'r1', roomName: 'R1', state: roomState([{ id: 'n1', text: 'ok', authorId: 'a', flaggedBy: [] }]) },
    ])).toEqual([]);
    expect(collectFlaggedNotesAllRooms([])).toEqual([]);
  });
});

describe('server — all-rooms flagged list (source pins)', () => {
  it('adds a note_flagged_list_all handler', () => {
    expect(socketSrc).toContain("socket.on('note_flagged_list_all'");
  });

  it('refuses non-moderators and guests with not-allowed', () => {
    expect(socketSrc).toContain('note_flagged_list_all_result');
    const block = socketSrc.slice(socketSrc.indexOf("socket.on('note_flagged_list_all'"));
    expect(block).toContain("reason: 'not-allowed'");
    expect(block).toContain("userId === 'guest'");
    expect(block).toContain("endsWith('@side.quest')");
  });

  it('gates on being a moderator of anything (global or any manageable room)', () => {
    const block = socketSrc.slice(socketSrc.indexOf("socket.on('note_flagged_list_all'"));
    expect(block).toContain('isGlobalModerator(userId)');
    expect(block).toContain('getAllRooms().some((r) => getVenuePermissions(r.id, userId).canManage)');
  });

  it('queries room_notes_state and parses rows with parseNoteState', () => {
    const block = socketSrc.slice(socketSrc.indexOf("socket.on('note_flagged_list_all'"));
    expect(block).toContain('SELECT room_id, data FROM room_notes_state');
    expect(block).toContain('parseNoteState(row.data)');
  });

  it('filters the list to rooms this moderator can manage', () => {
    const block = socketSrc.slice(socketSrc.indexOf("socket.on('note_flagged_list_all'"));
    expect(block).toContain('getVenuePermissions(roomId, userId).canManage');
  });

  it('carries strike counts from the same path as the per-room list', () => {
    const block = socketSrc.slice(socketSrc.indexOf("socket.on('note_flagged_list_all'"));
    expect(block).toContain('ensureStrikesLoaded(authorId)');
    expect(block).toContain('noteMuteFor(authorId).activeCount');
  });

  it('emits the all-rooms result with the collected notes', () => {
    const block = socketSrc.slice(socketSrc.indexOf("socket.on('note_flagged_list_all'"));
    expect(block).toContain("socket.emit('note_flagged_list_all_result'");
    expect(block).toContain('collectFlaggedNotesAllRooms');
  });
});

describe('server — moderator-anywhere action gates (source pins)', () => {
  const relaxedGate =
    "if (!getVenuePermissions(roomId, userId).canManage && (!rooms[roomId] || !rooms[roomId][socket.id])) return;";

  it('relaxes the room-membership gate for moderators in note_delete, note_restore, and note_strike', () => {
    // Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`):
    // board_remove, board_restore, and board_strike use the
    // SAME moderator-anywhere gate, so the pattern now appears
    // 6 times in socket.js — 3 notes handlers + 3 flyer
    // handlers. The gate itself is unchanged.
    const hits = socketSrc.split(relaxedGate).length - 1;
    expect(hits).toBe(6);
  });

  it('still requires non-moderators to be in the room (the gate above is the only early return)', () => {
    for (const ev of ['note_delete', 'note_restore', 'note_strike']) {
      const start = socketSrc.indexOf(`socket.on('${ev}'`);
      const block = socketSrc.slice(start, socketSrc.indexOf('socket.on(', start + 10));
      expect(block).toContain(relaxedGate);
      // No bare room-membership early return survives in these handlers.
      expect(block).not.toContain('if (!rooms[roomId] || !rooms[roomId][socket.id]) return;\n    const userId');
    }
  });

  it('keeps the per-room note_flagged_list handler unchanged (still room-gated)', () => {
    const start = socketSrc.indexOf("socket.on('note_flagged_list'");
    const block = socketSrc.slice(start, socketSrc.indexOf('socket.on(', start + 10));
    expect(block).toContain('if (!rooms[roomId] || !rooms[roomId][socket.id]) return;');
  });

  it('keeps the author-or-moderator checks in removeNote / restoreNote (noteState.js)', () => {
    expect(noteStateSrc).toContain('canRemoveNote(note, userId, isModerator)');
    expect(noteStateSrc).toContain('if (!isModerator) return { ok: false, reason: \'not-allowed\' };');
  });
});

describe('client — NoteSystem threads the note room (source pins)', () => {
  it('requestFlaggedList takes a scope and emits note_flagged_list_all for "all"', () => {
    expect(noteSystemSrc).toContain('requestFlaggedList(scope)');
    expect(noteSystemSrc).toContain("socket.emit('note_flagged_list_all'");
  });

  it('stores the all-rooms answer in onFlaggedListAllResult', () => {
    expect(noteSystemSrc).toContain('onFlaggedListAllResult(payload');
    expect(noteSystemSrc).toContain('this._flaggedListAll = ');
  });

  it('getFlaggedState is scope-aware and defaults to "all"', () => {
    expect(noteSystemSrc).toContain("this._flaggedScope = 'all'");
    expect(noteSystemSrc).toContain("scope: 'all'");
    expect(noteSystemSrc).toContain("scope: 'room'");
  });

  it('deleteNote, restoreFlaggedNote, and strikeNote accept an optional roomId', () => {
    expect(noteSystemSrc).toContain('deleteNote(noteId, roomId');
    expect(noteSystemSrc).toContain('restoreFlaggedNote(noteId, roomId');
    expect(noteSystemSrc).toContain('strikeNote(noteId, roomId');
  });

  it('deleteNote skips the floor lookup when a roomId is given (cross-room)', () => {
    const start = noteSystemSrc.indexOf('deleteNote(noteId, roomId');
    const block = noteSystemSrc.slice(start, noteSystemSrc.indexOf('onDeleteResult', start));
    expect(block).toContain('if (!roomId)');
  });

  it('onDeleteResult re-requests the current scope on ok (cross-room rows must vanish)', () => {
    const start = noteSystemSrc.indexOf('onDeleteResult(payload');
    const block = noteSystemSrc.slice(start, noteSystemSrc.indexOf('onReportResult', start));
    expect(block).toContain('this.requestFlaggedList()');
  });

  it('locateFlaggedNote searches the all-rooms list too', () => {
    const start = noteSystemSrc.indexOf('locateFlaggedNote(noteId)');
    const block = noteSystemSrc.slice(start, noteSystemSrc.indexOf('openNote(', start));
    expect(block).toContain('this._flaggedListAll');
  });
});

describe('client — VillageScene routes the all-rooms answer (source pin)', () => {
  it('listens for note_flagged_list_all_result and routes to onFlaggedListAllResult', () => {
    expect(sceneSrc).toContain("socket.on('note_flagged_list_all_result'");
    const start = sceneSrc.indexOf("socket.on('note_flagged_list_all_result'");
    const block = sceneSrc.slice(start, start + 200);
    expect(block).toContain('onFlaggedListAllResult(payload)');
  });
});

describe('client — FlaggedNotesPanel scope toggle (source pins)', () => {
  it('defaults to the "All rooms" scope', () => {
    expect(panelSrc).toContain("useState('all')");
  });

  it('renders an All rooms / This room toggle', () => {
    expect(panelSrc).toContain('All rooms');
    expect(panelSrc).toContain('This room');
  });

  it('shows the room name on each row in All rooms mode', () => {
    expect(panelSrc).toContain('note.roomName');
  });

  it('passes the note roomId through Restore / Take down / Take down + strike', () => {
    expect(panelSrc).toContain('runRestore(note.id, note.roomId)');
    expect(panelSrc).toContain('runDelete(note.id, note.roomId)');
    expect(panelSrc).toContain('runStrike(note.id, note.roomId)');
  });

  it('shows Find it only for a same-room, still-on-floor note', () => {
    // The guard must compare the note's room to the moderator's
    // current room — an other-room row never gets Find it.
    expect(panelSrc).toContain('note.roomId === roomId');
    expect(panelSrc).toContain('!note.hidden');
  });

  it('re-requests the current scope while open', () => {
    expect(panelSrc).toContain('onRefresh?.(scope)');
  });
});

describe('client — VillageCanvas wires the scope and roomId through (source pins)', () => {
  it('passes the scope into requestFlaggedList on refresh', () => {
    expect(canvasSrc).toContain('requestFlaggedList?.(scope)');
  });

  it('passes the note roomId through onRestore / onDelete / onStrike', () => {
    expect(canvasSrc).toContain('restoreFlaggedNote?.(noteId, roomId)');
    expect(canvasSrc).toContain('deleteNote?.(noteId, roomId)');
    expect(canvasSrc).toContain('strikeNote?.(noteId, roomId)');
  });

  it('passes the current roomId to the panel for the Find-it comparison', () => {
    const start = canvasSrc.indexOf('<FlaggedNotesPanel');
    const block = canvasSrc.slice(start, start + 1200);
    expect(block).toContain('roomId={roomId}');
  });

  it('leaves the read-popup (NotePanel) wiring on the same-room path (no roomId)', () => {
    const start = canvasSrc.indexOf('<NotePanel');
    const block = canvasSrc.slice(start, start + 900);
    expect(block).toContain('deleteNote?.(noteId)');
    expect(block).toContain('strikeNote?.(noteId)');
    expect(block).not.toContain('deleteNote?.(noteId, roomId)');
  });
});
