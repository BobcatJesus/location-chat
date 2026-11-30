// noteModAlerts.test.js — Notes Moderation Alerts v1
// (`sq-notes-mod-alerts-v1`).
//
// Two gaps in the moderation system, both fixed here:
//   (1) NOTIFY: when a player reported an offensive note, the
//       moderator got NO notification at all — the note_report
//       handler only answered the reporter, and the only safety
//       net was the automatic hide at 3 flags. Now the server
//       tells every moderator (in ANY room) on the 1st flag of a
//       note and again when it auto-hides at 3 flags — never on
//       the 2nd flag, or one note would mean three toasts. The
//       toast names the room, so a moderator elsewhere knows
//       where to go. No persistent badge/count on the Flagged
//       button in this kit — that needs a new polling endpoint
//       and is a follow-up.
//   (2) LOCATE: the flagged list never carried the note's
//       position, so a moderator could not find it on the floor.
//       serializeFlaggedNotes now includes x,y, and the review
//       panel shows a "📍 Find it" button on still-on-floor rows
//       (never on hidden rows — there is nothing on the floor to
//       find). Tapping it closes the panel, centers the camera
//       on the note, and pulses a ring there for ~5s.
//
// These tests cover the pure state (src/village/noteState.js)
// and the client system (src/village/NoteSystem.js). socket.js
// boots a server on import and cannot run in vitest; the handler
// wiring (note_report notify, the moderator-only gate) and the
// scene/panel wiring are verified by source-content pins, same
// as the join-race / moderation / strikes kits.

import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  NOTE_MOD_ALERTS_MARKER,
  NOTE_FLAG_HIDE_THRESHOLD,
  createNoteState,
  dropNote,
  flagNote,
  serializeFlaggedNotes,
  noteTextSnippet,
  flaggedNoticeMessage,
} from '../src/village/noteState.js';
import { NoteSystem } from '../src/village/NoteSystem.js';

const here = dirname(fileURLToPath(import.meta.url));
const socketSrc = readFileSync(join(here, '..', 'server', 'socket.js'), 'utf8');
const sceneSrc = readFileSync(join(here, '..', 'src', 'village', 'VillageScene.js'), 'utf8');
const panelSrc = readFileSync(join(here, '..', 'src', 'village', 'FlaggedNotesPanel.jsx'), 'utf8');
const canvasSrc = readFileSync(join(here, '..', 'src', 'village', 'VillageCanvas.jsx'), 'utf8');

const NOW = Date.now();
const WRITER = 'writer@example.com';
const ALICE = 'alice@example.com';
const BOB = 'bob@example.com';
const CAROL = 'carol@example.com';
const MOD = 'tfkelleher3@gmail.com';

function makeLocalStorageStub() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

beforeEach(() => {
  globalThis.localStorage = makeLocalStorageStub();
});

function stateWithNote(overrides = {}) {
  const state = createNoteState();
  const res = dropNote(state, {
    id: 'note-1', text: 'you are all terrible people', authorId: WRITER,
    x: 123, y: 456, createdAt: NOW,
    ...overrides,
  });
  expect(res.ok).toBe(true);
  return state;
}

function makeNoteScene({ emits = [], notices = [], locates = [], userId = ALICE } = {}) {
  return {
    roomId: 'agora-houston',
    userId,
    socket: { connected: true, emit: (...args) => emits.push(args) },
    player: { gx: 100, gy: 100 },
    onSystemNotice: (msg) => notices.push(msg),
    locateNoteOnFloor: (x, y) => locates.push([x, y]),
  };
}

// --- pure state: flagged serialization carries x,y ---------------------------

describe('serializeFlaggedNotes carries the note position', () => {
  it('includes x,y on a flagged entry', () => {
    const state = stateWithNote();
    flagNote(state, 'note-1', ALICE);
    const out = serializeFlaggedNotes(state, 'agora-houston');
    expect(out.notes).toHaveLength(1);
    expect(out.notes[0].x).toBe(123);
    expect(out.notes[0].y).toBe(456);
  });

  it('falls back to 0,0 when a note has no coordinates', () => {
    const state = createNoteState();
    state.notes = [{
      id: 'note-9', text: 'no coords', authorId: WRITER,
      flaggedBy: [ALICE], hidden: false, createdAt: NOW,
    }];
    const out = serializeFlaggedNotes(state, 'agora-houston');
    expect(out.notes).toHaveLength(1);
    expect(out.notes[0].x).toBe(0);
    expect(out.notes[0].y).toBe(0);
  });

  it('carries the marker', () => {
    expect(NOTE_MOD_ALERTS_MARKER).toBe('sq-notes-mod-alerts-v1');
  });
});

// --- pure state: snippet + server-owned message ------------------------------

describe('noteTextSnippet + flaggedNoticeMessage', () => {
  it('leaves a short note untouched', () => {
    expect(noteTextSnippet('you are all terrible people')).toBe('you are all terrible people');
  });

  it('truncates a long note to 80 chars plus an ellipsis', () => {
    const long = 'x'.repeat(81);
    const snip = noteTextSnippet(long);
    expect(snip).toBe('x'.repeat(80) + '…');
    expect(snip.length).toBe(81);
  });

  it('leaves exactly 80 chars alone', () => {
    expect(noteTextSnippet('x'.repeat(80))).toBe('x'.repeat(80));
  });

  it('collapses newlines so the toast stays one line', () => {
    expect(noteTextSnippet('line one\nline two')).toBe('line one line two');
  });

  it('first flag: the exact message the server sends', () => {
    expect(flaggedNoticeMessage({
      roomName: 'Agora', snippet: 'you are all terrible people',
      flagCount: 1, hidden: false,
    })).toBe('🚩 Note reported in Agora — “you are all terrible people” (1 flag)');
  });

  it('auto-hide: the exact message the server sends', () => {
    expect(flaggedNoticeMessage({
      roomName: 'Agora', snippet: 'you are all terrible people',
      flagCount: 3, hidden: true,
    })).toBe('🚩 A note in Agora was hidden after 3 flags — “you are all terrible people”');
  });

  it('the hide threshold is still 3', () => {
    expect(NOTE_FLAG_HIDE_THRESHOLD).toBe(3);
  });
});

// --- client: the notice reaches the moderator --------------------------------

describe('NoteSystem.onFlaggedNotice', () => {
  it('shows the server message as a system notice', () => {
    const notices = [];
    const notes = new NoteSystem(makeNoteScene({ notices }));
    notes.onFlaggedNotice({
      roomId: 'agora-houston', roomName: 'Agora', noteId: 'note-1',
      flagCount: 1, hidden: false,
      message: '🚩 Note reported in Agora — “you are all terrible people” (1 flag)',
    });
    expect(notices).toEqual([
      '🚩 Note reported in Agora — “you are all terrible people” (1 flag)',
    ]);
  });

  it('shows nothing when the payload has no message', () => {
    const notices = [];
    const notes = new NoteSystem(makeNoteScene({ notices }));
    notes.onFlaggedNotice({ roomId: 'agora-houston', flagCount: 1 });
    expect(notices).toEqual([]);
  });
});

// --- client: locate ------------------------------------------------------------

describe('NoteSystem.locateFlaggedNote', () => {
  function notesWithFlagged() {
    const locates = [];
    const notes = new NoteSystem(makeNoteScene({ locates }));
    notes.onFlaggedListResult({
      ok: true, roomId: 'agora-houston', now: NOW,
      notes: [
        {
          id: 'note-1', text: 'you are all terrible people',
          authorId: WRITER, flagCount: 1, hidden: false,
          strikeCount: 0, x: 123, y: 456, createdAt: NOW, expiresAt: NOW + 100000,
        },
        {
          id: 'note-2', text: 'hidden one',
          authorId: WRITER, flagCount: 3, hidden: true,
          strikeCount: 0, x: 700, y: 800, createdAt: NOW, expiresAt: NOW + 100000,
        },
      ],
    });
    return { notes, locates };
  }

  it('centers on the note and returns ok for a still-on-floor note', () => {
    const { notes, locates } = notesWithFlagged();
    expect(notes.locateFlaggedNote('note-1')).toEqual({ ok: true });
    expect(locates).toEqual([[123, 456]]);
  });

  it('refuses a hidden note and never centers on it', () => {
    const { notes, locates } = notesWithFlagged();
    expect(notes.locateFlaggedNote('note-2')).toEqual({ ok: false, reason: 'hidden' });
    expect(locates).toEqual([]);
  });

  it('refuses an unknown note id', () => {
    const { notes, locates } = notesWithFlagged();
    expect(notes.locateFlaggedNote('note-nope')).toEqual({ ok: false, reason: 'not-found' });
    expect(locates).toEqual([]);
  });
});

// --- server wiring (source-content pins; socket.js boots on import) ----------

function noteReportBody() {
  const start = socketSrc.indexOf("socket.on('note_report'");
  expect(start).toBeGreaterThan(-1);
  return socketSrc.slice(start, start + 4000);
}

describe('server: note_report notifies moderators', () => {
  it('emits note_flagged_notice to moderators after a successful flag', () => {
    const body = noteReportBody();
    expect(body).toContain("notifyModeratorsForRoom(roomId, 'note_flagged_notice'");
    // After the flag succeeded — the notify sits after the res.ok
    // refusal path, next to the reporter's own result.
    const refusal = body.indexOf("if (!res.ok)");
    const notify = body.indexOf("notifyModeratorsForRoom(roomId, 'note_flagged_notice'");
    expect(refusal).toBeGreaterThan(-1);
    expect(notify).toBeGreaterThan(refusal);
  });

  it('notifies on the 1st flag and on the auto-hide threshold — not the 2nd', () => {
    const body = noteReportBody();
    expect(body).toContain('res.flagCount === 1');
    expect(body).toContain('NOTE_FLAG_HIDE_THRESHOLD');
    // The gate is an either/or on 1 or the threshold — a bare
    // "every flag notifies" would read differently.
    expect(body).toMatch(/res\.flagCount === 1 \|\| res\.flagCount === NOTE_FLAG_HIDE_THRESHOLD/);
  });

  it('the notice payload carries room, note, count, hidden, and the message', () => {
    const body = noteReportBody();
    const notify = body.indexOf("notifyModeratorsForRoom(roomId, 'note_flagged_notice'");
    const payload = body.slice(notify, notify + 1200);
    expect(payload).toContain('roomName');
    expect(payload).toContain('noteId');
    expect(payload).toContain('flagCount');
    expect(payload).toContain('hidden');
    expect(payload).toContain('message: flaggedNoticeMessage');
  });

  it('the room name comes from the room list, falling back to the room id', () => {
    expect(socketSrc).toContain('function roomDisplayName(roomId)');
    const fn = socketSrc.slice(socketSrc.indexOf('function roomDisplayName(roomId)'));
    expect(fn.slice(0, 400)).toContain('getAllRooms()');
  });
});

describe('server: notifyModeratorsForRoom only tells moderators', () => {
  function helperBody() {
    const start = socketSrc.indexOf('function notifyModeratorsForRoom(');
    expect(start).toBeGreaterThan(-1);
    return socketSrc.slice(start, start + 1200);
  }

  it('checks the global moderator list or the room permission', () => {
    const body = helperBody();
    expect(body).toContain('isGlobalModerator(');
    expect(body).toContain('getVenuePermissions(roomId');
    expect(body).toContain('.canManage');
  });

  it('never tells a guest', () => {
    const body = helperBody();
    expect(body).toContain('@side.quest');
  });

  it('emits only to matching sockets, like notifyPlayer', () => {
    const body = helperBody();
    expect(body).toContain('socketUserMap');
    expect(body).toContain('io.to(sid).emit(event, payload)');
  });
});

// --- client wiring (source-content pins) --------------------------------------

describe('client: the notice listener and the locate action', () => {
  it('VillageScene listens for note_flagged_notice next to the strike notice', () => {
    expect(sceneSrc).toContain("socket.on('note_flagged_notice'");
    const strike = sceneSrc.indexOf("socket.on('note_strike_notice'");
    const flagged = sceneSrc.indexOf("socket.on('note_flagged_notice'");
    expect(strike).toBeGreaterThan(-1);
    expect(flagged).toBeGreaterThan(-1);
    expect(Math.abs(flagged - strike)).toBeLessThan(500);
  });

  it('the listener routes the payload to NoteSystem.onFlaggedNotice', () => {
    const at = sceneSrc.indexOf("socket.on('note_flagged_notice'");
    const block = sceneSrc.slice(at, at + 300);
    expect(block).toContain('onFlaggedNotice(payload)');
  });

  it('locateNoteOnFloor centers the camera and pulses a ring', () => {
    expect(sceneSrc).toContain('locateNoteOnFloor(x, y)');
    const at = sceneSrc.indexOf('locateNoteOnFloor(x, y)');
    const block = sceneSrc.slice(at, at + 1500);
    expect(block).toContain('centerOn(x, y)');
    expect(block).toContain('add.circle');
    expect(block).toContain('tweens.add');
  });

  it('the Flagged panel shows "📍 Find it" only on still-on-floor rows', () => {
    expect(panelSrc).toContain('📍 Find it');
    // The button lives inside a !note.hidden guard — hidden rows
    // never render it. Anchor on the guard, then find the button
    // after it (the comment above the guard also mentions the
    // label, so a bare indexOf would land on the comment).
    const guard = panelSrc.indexOf('{!note.hidden && (');
    expect(guard).toBeGreaterThan(-1);
    const button = panelSrc.indexOf('📍 Find it', guard);
    expect(button).toBeGreaterThan(guard);
    // The guard's closing comes after the button text.
    const guardClose = panelSrc.indexOf(')}', button);
    expect(guardClose).toBeGreaterThan(button);
    expect(panelSrc).toContain('onLocate?.(note.id)');
  });

  it('VillageCanvas wires onLocate to NoteSystem.locateFlaggedNote', () => {
    expect(canvasSrc).toContain('onLocate={(noteId)');
    expect(canvasSrc).toContain('noteSystem?.locateFlaggedNote?.(noteId)');
  });

  it('the return-home marker is still carried forward in VillageCanvas', () => {
    expect(canvasSrc).toContain('sq-return-home-v1');
  });
});
