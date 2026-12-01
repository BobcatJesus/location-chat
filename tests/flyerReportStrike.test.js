// flyerReportStrike.test.js — Flyer Report/Strike v1
// (`sq-flyer-report-strike-v1`).
//
// The gap: bulletin-board flyers had NO reporting at all —
// anyone could pin anything, and only a moderator taking it
// down stopped it. Notes already had report (3 flags =
// auto-hide) + moderator review + graduated strikes, so flyers
// mirror that model on the SHARED strike count the user chose:
// ONE strike count, and a mute stops the player from BOTH
// leaving notes AND pinning flyers.
//
// These tests cover the pure flyer flagging
// (src/village/noticeBoardState.js), the client system
// (src/village/NoticeBoardSystem.js: report, flagged-flyers
// review, restore/strike/remove round-trips, the muted pin
// gate), the shared wording (strikeState.js — the flyer kind),
// and the server wiring via source-content pins — socket.js
// boots a server on import and cannot run in vitest, same as
// the notes moderation / strikes / guest-block / global-flagged
// kits. The shared strike pool itself (one player_strikes
// table, one activeCount) is pinned by the fact that
// board_strike calls the SAME recordStrike funnel as
// note_strike, and recordStrike is the only caller of
// addStrike — there is no second pool to drift.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  FLYER_REPORT_STRIKE_MARKER,
  FLYER_FLAG_HIDE_THRESHOLD,
  createNoticeBoardState,
  pinFlyer,
  flagFlyer,
  restoreFlyer,
  removeFlyer,
  serializeNoticeBoardState,
  serializeNoticeBoardStateForStorage,
  serializeFlaggedFlyers,
  parseNoticeBoardState,
  collectFlaggedFlyersAllRooms,
  flyerTextSnippet,
  flaggedFlyerNoticeMessage,
  flaggedFlyersSummaryMessage,
} from '../src/village/noticeBoardState.js';
import { NoticeBoardSystem } from '../src/village/NoticeBoardSystem.js';
import {
  strikeNoticeMessage,
  mutedRefusalMessage,
  myStrikesLine,
} from '../src/village/strikeState.js';

const here = dirname(fileURLToPath(import.meta.url));
const socketSrc = readFileSync(join(here, '..', 'server', 'socket.js'), 'utf8');
const boardSystemSrc = readFileSync(join(here, '..', 'src', 'village', 'NoticeBoardSystem.js'), 'utf8');
const boardPanelSrc = readFileSync(join(here, '..', 'src', 'village', 'NoticeBoardPanel.jsx'), 'utf8');
const flaggedPanelSrc = readFileSync(join(here, '..', 'src', 'village', 'FlaggedNotesPanel.jsx'), 'utf8');
const inventoryPanelSrc = readFileSync(join(here, '..', 'src', 'village', 'InventoryPanel.jsx'), 'utf8');
const sceneSrc = readFileSync(join(here, '..', 'src', 'village', 'VillageScene.js'), 'utf8');
const canvasSrc = readFileSync(join(here, '..', 'src', 'village', 'VillageCanvas.jsx'), 'utf8');
const strikeStateSrc = readFileSync(join(here, '..', 'src', 'village', 'strikeState.js'), 'utf8');

const NOW = 1800000000000; // fixed "now" — in the future vs the real clock, so mutes hold
const DAY = 24 * 60 * 60 * 1000;
const TROLL = 'troll@example.com';
const ALICE = 'alice@example.com';
const BOB = 'bob@example.com';
const CAROL = 'carol@example.com';
const MOD = 'tfkelleher3@gmail.com';

// The handler body for one socket event, for source-content pins.
function handlerBody(src, event) {
  const start = src.indexOf(`socket.on('${event}'`);
  if (start === -1) return '';
  const next = src.indexOf(`socket.on('`, start + 10);
  return src.slice(start, next === -1 ? undefined : next);
}

const flyer = (over = {}) => ({
  id: over.id || `f-${Math.random().toString(36).slice(2, 8)}`,
  title: over.title || 'Guitar lessons',
  text: over.text || 'First lesson free!',
  addedBy: over.addedBy || ALICE,
  addedByName: over.addedByName || 'Alice',
  ...over,
});

function stateWithFlyer(over = {}) {
  const state = createNoticeBoardState();
  const res = pinFlyer(state, flyer({ id: 'f1', addedBy: TROLL, ...over }));
  expect(res.ok).toBe(true);
  return state;
}

function makeBoardScene({ emits = [], notices = [], userId = ALICE, profile, noteSystem } = {}) {
  const scene = {
    roomId: 'agora-houston',
    userId,
    socket: { connected: true, emit: (...args) => emits.push(args) },
    onSystemNotice: (msg) => notices.push(msg),
  };
  if (profile !== undefined) scene.profile = profile;
  if (noteSystem !== undefined) scene.noteSystem = noteSystem;
  return scene;
}

describe('marker', () => {
  it('exports the flyer report/strike marker', () => {
    expect(FLYER_REPORT_STRIKE_MARKER).toBe('sq-flyer-report-strike-v1');
    expect(FLYER_FLAG_HIDE_THRESHOLD).toBe(3);
  });

  it('marks every file the kit touches', () => {
    for (const [name, src] of [
      ['server/socket.js', socketSrc],
      ['src/village/NoticeBoardSystem.js', boardSystemSrc],
      ['src/village/NoticeBoardPanel.jsx', boardPanelSrc],
      ['src/village/FlaggedNotesPanel.jsx', flaggedPanelSrc],
      ['src/village/InventoryPanel.jsx', inventoryPanelSrc],
      ['src/village/VillageScene.js', sceneSrc],
      ['src/village/VillageCanvas.jsx', canvasSrc],
      ['src/village/strikeState.js', strikeStateSrc],
    ]) {
      expect(src, name).toContain('sq-flyer-report-strike-v1');
    }
  });
});

// --- pure flyer flagging -----------------------------------------------------

describe('noticeBoardState: flyer flagging', () => {
  it('a new flyer starts unflagged and visible', () => {
    const state = stateWithFlyer();
    const f = state.flyers[0];
    expect(f.flaggedBy).toEqual([]);
    expect(f.hidden).toBe(false);
    expect(serializeNoticeBoardState(state).flyers).toHaveLength(1);
  });

  it('one flag per reporter — the same player flagging twice is refused', () => {
    const state = stateWithFlyer();
    const first = flagFlyer(state, 'f1', ALICE);
    expect(first.ok).toBe(true);
    expect(first.flagCount).toBe(1);
    expect(first.hidden).toBe(false);
    const again = flagFlyer(state, 'f1', ALICE);
    expect(again.ok).toBe(false);
    expect(again.reason).toBe('already-flagged');
    // The refusal carries no new count — the state still has
    // exactly one flag, from the first report.
    expect(state.flyers[0].flaggedBy).toHaveLength(1);
  });

  it('the author cannot flag their own flyer', () => {
    const state = stateWithFlyer();
    const res = flagFlyer(state, 'f1', TROLL);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('own-flyer');
    expect(state.flyers[0].flaggedBy).toEqual([]);
  });

  it('flagging a missing flyer fails cleanly', () => {
    const state = stateWithFlyer();
    expect(flagFlyer(state, 'nope', ALICE).reason).toBe('not-found');
  });

  it('the 2nd flag is silent (counted, not hidden) and the 3rd flag auto-hides', () => {
    const state = stateWithFlyer();
    expect(flagFlyer(state, 'f1', ALICE).flagCount).toBe(1);
    const second = flagFlyer(state, 'f1', BOB);
    expect(second.ok).toBe(true);
    expect(second.flagCount).toBe(2);
    expect(second.hidden).toBe(false);
    // Still on the board at 2 flags — only the 3rd hides it.
    expect(serializeNoticeBoardState(state).flyers).toHaveLength(1);
    const third = flagFlyer(state, 'f1', CAROL);
    expect(third.ok).toBe(true);
    expect(third.flagCount).toBe(3);
    expect(third.hidden).toBe(true);
    // Hidden flyers vanish from the board for regular players.
    expect(serializeNoticeBoardState(state).flyers).toHaveLength(0);
  });

  it('auto-hide does NOT strike — flagging touches no strike state at all', () => {
    // flagFlyer returns only flag counts; there is no strike
    // argument, no strike return, and no strike call in the
    // board module — a strike is a separate moderator action
    // (board_strike), never a side effect of flagging.
    const state = stateWithFlyer();
    flagFlyer(state, 'f1', ALICE);
    flagFlyer(state, 'f1', BOB);
    const third = flagFlyer(state, 'f1', CAROL);
    expect(third.hidden).toBe(true);
    expect(Object.keys(third).sort()).toEqual(['flagCount', 'flyer', 'hidden', 'ok']);
    const boardSrc = readFileSync(join(here, '..', 'src', 'village', 'noticeBoardState.js'), 'utf8');
    expect(boardSrc).not.toMatch(/addStrike\(|recordStrike\(/);
  });

  it('the wire state strips flaggedBy, and hidden flyers never reach the board', () => {
    const state = stateWithFlyer();
    flagFlyer(state, 'f1', ALICE);
    const wire = serializeNoticeBoardState(state);
    expect(wire.flyers[0].flaggedBy).toBeUndefined();
    expect(wire.flyers[0].hidden).toBeUndefined();
    flagFlyer(state, 'f1', BOB);
    flagFlyer(state, 'f1', CAROL);
    expect(serializeNoticeBoardState(state).flyers).toHaveLength(0);
  });

  it('flags survive a restart: the storage serialization keeps flaggedBy and hidden', () => {
    const state = stateWithFlyer();
    flagFlyer(state, 'f1', ALICE);
    const stored = serializeNoticeBoardStateForStorage(state);
    expect(stored.flyers[0].flaggedBy).toEqual([ALICE]);
    expect(stored.flyers[0].hidden).toBe(false);
    // And the storage form round-trips through parse — a restart
    // keeps the flag, so the moderator still sees it.
    const parsed = parseNoticeBoardState(stored);
    expect(parsed.flyers[0].flaggedBy).toEqual([ALICE]);
    expect(serializeFlaggedFlyers(parsed, 'agora-houston').count).toBe(1);
  });
});

describe('noticeBoardState: flagged-flyers review lists', () => {
  it('serializeFlaggedFlyers lists flagged and hidden flyers with room + count, no x/y', () => {
    const state = stateWithFlyer({ text: 'be mean' });
    pinFlyer(state, flyer({ id: 'f2', addedBy: BOB, text: 'nice flyer' }));
    flagFlyer(state, 'f1', ALICE);
    flagFlyer(state, 'f1', BOB);
    flagFlyer(state, 'f1', CAROL); // hidden at 3
    const listed = serializeFlaggedFlyers(state, 'agora-houston');
    expect(listed.count).toBe(1);
    // The room rides on the envelope for the per-room list (the
    // all-rooms list adds it per row — see
    // collectFlaggedFlyersAllRooms below).
    expect(listed.roomId).toBe('agora-houston');
    expect(listed.flyers).toHaveLength(1);
    const row = listed.flyers[0];
    expect(row.id).toBe('f1');
    expect(row.flagCount).toBe(3);
    expect(row.hidden).toBe(true);
    expect(row.addedBy).toBe(TROLL);
    expect(row.title).toBe('Guitar lessons');
    expect(row.text).toBe('be mean');
    expect(row.x).toBeUndefined();
    expect(row.y).toBeUndefined();
    // The unflagged flyer is not in the review list.
    expect(listed.flyers.map((f) => f.id)).not.toContain('f2');
  });

  it('serializeFlaggedFlyers is empty when nothing is flagged', () => {
    const state = stateWithFlyer();
    const listed = serializeFlaggedFlyers(state, 'agora-houston');
    expect(listed.count).toBe(0);
    expect(listed.flyers).toEqual([]);
  });

  it('a strike count rides on the row when the caller passes one', () => {
    const state = stateWithFlyer();
    flagFlyer(state, 'f1', ALICE);
    const listed = serializeFlaggedFlyers(state, 'agora-houston', { [TROLL]: 2 });
    expect(listed.flyers[0].strikeCount).toBe(2);
  });

  it('restoreFlyer clears every flag and unhides — flaggable again from scratch', () => {
    const state = stateWithFlyer();
    flagFlyer(state, 'f1', ALICE);
    flagFlyer(state, 'f1', BOB);
    flagFlyer(state, 'f1', CAROL);
    expect(state.flyers[0].hidden).toBe(true);
    const res = restoreFlyer(state, 'f1', MOD, true);
    expect(res.ok).toBe(true);
    expect(state.flyers[0].hidden).toBe(false);
    expect(state.flyers[0].flaggedBy).toEqual([]);
    expect(serializeNoticeBoardState(state).flyers).toHaveLength(1);
    // And it can be flagged again from scratch.
    expect(flagFlyer(state, 'f1', ALICE).flagCount).toBe(1);
  });

  it('restoreFlyer refuses a non-moderator and a missing flyer', () => {
    const state = stateWithFlyer();
    flagFlyer(state, 'f1', ALICE);
    expect(restoreFlyer(state, 'f1', BOB, false).reason).toBe('not-allowed');
    // The flyer owner cannot restore it either — restore is
    // moderator-only, exactly like notes (restoreNote).
    expect(restoreFlyer(state, 'f1', TROLL, false).reason).toBe('not-allowed');
    expect(restoreFlyer(state, 'nope', MOD, true).reason).toBe('not-found');
  });

  it('collectFlaggedFlyersAllRooms merges rooms, most-flagged first, then room name', () => {
    const a = stateWithFlyer();
    flagFlyer(a, 'f1', ALICE);
    const b = createNoticeBoardState();
    pinFlyer(b, flyer({ id: 'g1', addedBy: BOB }));
    flagFlyer(b, 'g1', ALICE);
    flagFlyer(b, 'g1', CAROL);
    const all = collectFlaggedFlyersAllRooms([
      { roomId: 'agora-houston', roomName: 'Agora', state: a },
      { roomId: 'lolas-depot', roomName: "Lola's Depot", state: b },
    ]);
    expect(all.map((f) => f.id)).toEqual(['g1', 'f1']);
    expect(all[0].roomName).toBe("Lola's Depot");
    expect(all[1].roomName).toBe('Agora');
  });
});

describe('noticeBoardState: moderator alert + summary wording', () => {
  it('flyerTextSnippet is the first 80 chars, newlines collapsed, with an ellipsis when cut', () => {
    expect(flyerTextSnippet('one\ntwo\nthree')).toBe('one two three');
    expect(flyerTextSnippet('x'.repeat(100))).toBe('x'.repeat(80) + '…');
    expect(flyerTextSnippet('x'.repeat(80))).toBe('x'.repeat(80));
    expect(flyerTextSnippet('')).toBe('');
  });

  it('the 1st-flag notice names the room and the snippet', () => {
    expect(flaggedFlyerNoticeMessage({ roomName: 'Agora', snippet: 'be mean', flagCount: 1, hidden: false }))
      .toBe('🚩 Flyer reported in Agora — “be mean” (1 flag)');
  });

  it('the auto-hide notice says hidden after 3 flags', () => {
    expect(flaggedFlyerNoticeMessage({ roomName: 'Agora', snippet: 'be mean', flagCount: 3, hidden: true }))
      .toBe('🚩 A flyer in Agora was hidden after 3 flags — “be mean”');
  });

  it('the login summary names one room with a singular flyer', () => {
    expect(flaggedFlyersSummaryMessage([{ roomId: 'agora-houston', roomName: 'Agora', count: 1 }]))
      .toBe('🚩 A flyer was reported at Agora (1 flyer) — open 🚩 Flagged there to review.');
  });

  it('the login summary names several rooms, most-flagged first', () => {
    expect(flaggedFlyersSummaryMessage([
      { roomId: 'lolas-depot', roomName: "Lola's Depot", count: 1 },
      { roomId: 'agora-houston', roomName: 'Agora', count: 2 },
    ])).toBe("🚩 Flyers reported at: Agora (2 flyers), Lola's Depot (1 flyer) — open 🚩 Flagged in that room to review.");
  });
});

// --- shared strike wording (flyer kind) --------------------------------------

describe('shared strike wording: the flyer kind names both', () => {
  it('a flyer strike-1 notice names the flyer and the shared mute', () => {
    const msg = strikeNoticeMessage({ strikeCount: 1, muted: false, mutedUntil: 0, kind: 'flyer' }, NOW);
    expect(msg).toMatch(/removed one of your flyers/);
    expect(msg).toMatch(/strike 1/);
    expect(msg).toMatch(/warning/i);
    expect(msg).toMatch(/leaving notes or pinning flyers/);
  });

  it('a flyer strike-2 notice names the shared mute (both notes and flyers)', () => {
    const msg = strikeNoticeMessage({ strikeCount: 2, muted: true, mutedUntil: NOW + DAY, kind: 'flyer' }, NOW);
    expect(msg).toMatch(/removed one of your flyers/);
    expect(msg).toMatch(/strike 2/);
    expect(msg).toMatch(/can.t leave notes or pin flyers for 24 hours/);
  });

  it('the flyer muted refusal leads with pinning and still names both', () => {
    const msg = mutedRefusalMessage(NOW + DAY, NOW, 'flyer');
    expect(msg).toMatch(/can't pin flyers or leave notes right now/);
    expect(msg).toMatch(/breaking the rules/);
  });

  it('the strike-count line is shared — the same line the notes form shows', () => {
    const line = myStrikesLine({ activeCount: 1, muted: false, mutedUntil: 0 }, NOW);
    expect(line).toMatch(/You have 1 strike/);
    expect(line).toMatch(/leaving notes or pinning flyers/);
  });
});

// --- client: report + review ---------------------------------------------------

describe('NoticeBoardSystem: report a flyer', () => {
  it('reports someone else’s flyer — board_report leaves, one flag per player', () => {
    const emits = [];
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits, notices }));
    board.applyState(serializeNoticeBoardState(stateWithFlyer()));
    const res = board.reportFlyer('f1');
    expect(res).toEqual({ ok: true, pending: true });
    expect(emits).toEqual([['board_report', { roomId: 'agora-houston', flyerId: 'f1' }]]);
    expect(notices).toEqual([]);
  });

  it('cannot report your own flyer — nothing is emitted', () => {
    const emits = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits, userId: TROLL }));
    board.applyState(serializeNoticeBoardState(stateWithFlyer()));
    expect(board.reportFlyer('f1')).toEqual({ ok: false, reason: 'own-flyer' });
    expect(emits).toEqual([]);
  });

  it('the answer marks the flyer reported and says a moderator will look', () => {
    const emits = [];
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits, notices }));
    board.applyState(serializeNoticeBoardState(stateWithFlyer()));
    board.reportFlyer('f1');
    board.onReportResult({ flyerId: 'f1', ok: true, hidden: false, flagCount: 1 });
    expect(board.getState().flyers[0].reported).toBe(true);
    expect(notices.join(' ')).toMatch(/Reported — a moderator will take a look/);
    // A second report from the same profile is refused client-side.
    expect(board.reportFlyer('f1')).toEqual({ ok: false, reason: 'already-flagged' });
    expect(emits).toHaveLength(1);
  });

  it('an auto-hide answer says the flyer hid until a moderator looks', () => {
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({ notices }));
    board.applyState(serializeNoticeBoardState(stateWithFlyer()));
    board.reportFlyer('f1');
    board.onReportResult({ flyerId: 'f1', ok: true, hidden: true, flagCount: 3 });
    expect(notices.join(' ')).toMatch(/enough flags hid this flyer/);
  });

  it('a refused report says why (own flyer / already flagged / already gone)', () => {
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({ notices }));
    board.onReportResult({ flyerId: 'f1', ok: false, reason: 'already-flagged' });
    expect(notices.join(' ')).toMatch(/already reported this flyer/);
    board.onReportResult({ flyerId: 'f1', ok: false, reason: 'not-found' });
    expect(notices.join(' ')).toMatch(/already gone/);
  });
});

describe('NoticeBoardSystem: flagged-flyers review (moderator)', () => {
  it('asks for all rooms by default — the moderator reviews from anywhere', () => {
    const emits = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits }));
    expect(board.requestFlaggedFlyers()).toEqual({ ok: true, pending: true });
    expect(emits).toEqual([['board_flagged_list_all', {}]]);
    expect(board.getFlaggedFlyersState().scope).toBe('all');
  });

  it('asks for this room only when the scope says so', () => {
    const emits = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits }));
    board.requestFlaggedFlyers('room');
    expect(emits).toEqual([['board_flagged_list', { roomId: 'agora-houston' }]]);
    expect(board.getFlaggedFlyersState().scope).toBe('room');
  });

  it('the all-rooms answer lands in the review state with room names', () => {
    const board = new NoticeBoardSystem(makeBoardScene({}));
    board.onFlaggedFlyersListAllResult({
      ok: true,
      flyers: [{ id: 'f1', title: 'T', text: 'be mean', roomId: 'lolas-depot', roomName: "Lola's Depot", flagCount: 2, hidden: false, addedBy: TROLL, strikeCount: 0 }],
      count: 1, now: NOW,
    });
    const s = board.getFlaggedFlyersState();
    expect(s.count).toBe(1);
    expect(s.flyers[0].roomName).toBe("Lola's Depot");
    expect(s.flyers[0].flagCount).toBe(2);
  });

  it('a refused list answer clears the list (never a stale one)', () => {
    const board = new NoticeBoardSystem(makeBoardScene({}));
    board.onFlaggedFlyersListAllResult({ ok: true, flyers: [{ id: 'f1' }], count: 1 });
    expect(board.getFlaggedFlyersState().count).toBe(1);
    board.onFlaggedFlyersListAllResult({ ok: false, reason: 'not-allowed' });
    expect(board.getFlaggedFlyersState().count).toBe(0);
  });

  it('restore emits board_restore with the FLYER’s room, and the answer re-requests the list', () => {
    const emits = [];
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits, notices }));
    expect(board.restoreFlaggedFlyer('f1', 'lolas-depot')).toEqual({ ok: true, pending: true });
    expect(emits).toEqual([['board_restore', { roomId: 'lolas-depot', flyerId: 'f1' }]]);
    board.onRestoreFlyerResult({ flyerId: 'f1', ok: true });
    expect(notices.join(' ')).toMatch(/back on the board/);
    expect(emits.some((e) => e[0] === 'board_flagged_list_all')).toBe(true);
  });

  it('strike emits board_strike with the FLYER’s room, and the answer names the shared mute', () => {
    const emits = [];
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits, notices }));
    expect(board.strikeFlyer('f1', 'lolas-depot')).toEqual({ ok: true, pending: true });
    expect(emits).toEqual([['board_strike', { roomId: 'lolas-depot', flyerId: 'f1' }]]);
    board.onStrikeFlyerResult({ flyerId: 'f1', ok: true, strikeCount: 2, muted: true, mutedUntil: NOW + DAY });
    expect(notices.join(' ')).toMatch(/strike 2/);
    expect(notices.join(' ')).toMatch(/can’t leave notes or pin flyers for 24 hours/);
    expect(emits.some((e) => e[0] === 'board_flagged_list_all')).toBe(true);
  });

  it('a refused strike says why (not a moderator / own flyer / already gone)', () => {
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({ notices }));
    board.onStrikeFlyerResult({ flyerId: 'f1', ok: false, reason: 'not-allowed' });
    expect(notices.join(' ')).toMatch(/Only a moderator can strike a flyer/);
    board.onStrikeFlyerResult({ flyerId: 'f1', ok: false, reason: 'own-flyer' });
    expect(notices.join(' ')).toMatch(/can’t strike your own flyer/);
  });

  it('take-down from another room emits board_remove with the FLYER’s room', () => {
    const emits = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits }));
    board.applyState(serializeNoticeBoardState(stateWithFlyer()));
    // Same-room take-down still works (the board panel path).
    expect(board.removeFlyer('f1')).toEqual({ ok: true, pending: true });
    expect(emits[0]).toEqual(['board_remove', { roomId: 'agora-houston', flyerId: 'f1' }]);
    // Cross-room take-down (the global review panel path).
    emits.length = 0;
    expect(board.removeFlyer('f1', 'lolas-depot')).toEqual({ ok: true, pending: true });
    expect(emits).toEqual([['board_remove', { roomId: 'lolas-depot', flyerId: 'f1' }]]);
  });

  it('a cross-room take-down answer re-requests the flagged list (no broadcast here)', () => {
    const emits = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits }));
    board.removeFlyer('f1', 'lolas-depot');
    board.onRemoveResult({ flyerId: 'f1', ok: true });
    expect(emits.some((e) => e[0] === 'board_flagged_list_all')).toBe(true);
  });

  it('the flagged-flyer moderator notice shows the server’s exact words', () => {
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({ notices }));
    board.onFlaggedFlyerNotice({ message: '🚩 Flyer reported in Agora — “be mean” (1 flag)' });
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatch(/Flyer reported in Agora/);
    // No message, no notice — the server owns the wording.
    board.onFlaggedFlyerNotice({});
    expect(notices).toHaveLength(1);
  });
});

describe('NoticeBoardSystem: the shared mute gate on pin', () => {
  it('a muted player cannot pin — nothing is emitted, no pending pin, the notice names both', () => {
    const emits = [];
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({
      emits, notices,
      noteSystem: { getMyNoteStatus: () => ({ muted: true, mutedUntil: Date.now() + DAY, activeCount: 2 }) },
    }));
    const res = board.pinFlyer('Guitar lessons', 'First lesson free!', 'flyer-1');
    expect(res).toEqual({ ok: false, reason: 'muted' });
    expect(emits).toEqual([]);
    expect(board._pendingPin).toBe(null);
    expect(notices.join(' ')).toMatch(/can't pin flyers or leave notes right now/);
    expect(notices.join(' ')).toMatch(/leave notes/);
  });

  it('an unmuted player with strikes still pins — the gate is the mute, not the count', () => {
    const emits = [];
    const board = new NoticeBoardSystem(makeBoardScene({
      emits,
      noteSystem: { getMyNoteStatus: () => ({ muted: false, mutedUntil: 0, activeCount: 1 }) },
    }));
    const res = board.pinFlyer('Guitar lessons', 'First lesson free!', 'flyer-1');
    expect(res.ok).toBe(true);
    expect(emits[0][0]).toBe('board_pin');
  });

  it('a server muted refusal clears the pending pin and shows the shared words', () => {
    const emits = [];
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits, notices }));
    board.pinFlyer('Guitar lessons', 'First lesson free!', 'flyer-1');
    expect(board._pendingPin).not.toBe(null);
    const pendingId = board._pendingPin.id;
    board.onPinResult({ id: pendingId, ok: false, reason: 'muted' });
    expect(board._pendingPin).toBe(null);
    // No message in the payload → the shared muted words, with the
    // real wait when the server sent one.
    expect(notices.join(' ')).toMatch(/can't pin flyers or leave notes right now/);
    // The flyer was never pinned and never left the pocket — the
    // pending pin is cleared, nothing was consumed.
    expect(emits).toHaveLength(1);
  });
});

// --- server wiring (source pins — socket.js boots a server on import) ---------

describe('server: board_report (source pins)', () => {
  it('the handler exists and broadcasts the updated board', () => {
    const body = handlerBody(socketSrc, 'board_report');
    expect(body).not.toBe('');
    expect(body).toContain('flagFlyer');
    expect(body).toContain("io.to(roomId).emit('board_state'");
  });

  it('guests CAN report flyers — no guest check in the handler (unlike pinning)', () => {
    const body = handlerBody(socketSrc, 'board_report');
    expect(body).not.toContain('GUEST_BOARD_MESSAGE');
    expect(body).not.toContain("reason: 'guest'");
    expect(body).not.toContain('isGuestProfile');
  });

  it('the moderator notice fires on the 1st flag and on auto-hide only, as its own event', () => {
    const body = handlerBody(socketSrc, 'board_report');
    expect(body).toContain("'board_flagged_notice'");
    expect(body).toMatch(/flagCount === 1/);
    expect(body).toContain('FLYER_FLAG_HIDE_THRESHOLD');
    expect(body).toContain('flaggedFlyerNoticeMessage');
    // Its own event — the handler never EMITS a note notice
    // (the string appears once in a comment explaining exactly
    // that, which is not an emit).
    expect(body).not.toContain("emit('note_flagged_notice'");
    expect(body).not.toContain('notifyModeratorsForRoom(roomId, \'note_flagged_notice\'');
  });

  it('auto-hide does NOT strike — the report handler never records a strike', () => {
    const body = handlerBody(socketSrc, 'board_report');
    expect(body).not.toContain('recordStrike');
    expect(body).not.toContain('addStrike');
  });
});

describe('server: flagged-flyers review + take-down (source pins)', () => {
  it('board_flagged_list_all: global sees all rooms, venue owner only theirs, others refused', () => {
    const body = handlerBody(socketSrc, 'board_flagged_list_all');
    expect(body).not.toBe('');
    expect(body).toContain("reason: 'not-allowed'");
    expect(body).toContain('isGlobalModerator');
    expect(body).toContain('canManage');
    expect(body).toContain('notice_board_state');
    expect(body).toContain('collectFlaggedFlyersAllRooms');
  });

  it('board_remove: the moderator-anywhere gate (a moderator acts from any room he manages)', () => {
    const body = handlerBody(socketSrc, 'board_remove');
    expect(body).toContain('getVenuePermissions(roomId, userId).canManage');
    expect(body).toContain('board_remove_result');
  });

  it('board_restore exists and broadcasts the board with the flyer back', () => {
    const body = handlerBody(socketSrc, 'board_restore');
    expect(body).not.toBe('');
    expect(body).toContain('restoreFlyer');
    expect(body).toContain("io.to(roomId).emit('board_state'");
    expect(body).toContain('board_restore_result');
  });
});

describe('server: board_strike uses the SAME shared pool as notes (source pins)', () => {
  it('board_strike calls the same recordStrike funnel as note_strike — one pool, one activeCount', () => {
    const strikeBody = handlerBody(socketSrc, 'board_strike');
    const noteStrikeBody = handlerBody(socketSrc, 'note_strike');
    expect(strikeBody).not.toBe('');
    expect(strikeBody).toContain('recordStrike({ playerId: targetId, noteId: flyerId, struckBy: userId })');
    expect(noteStrikeBody).toContain('recordStrike({ playerId: targetId, noteId, struckBy: userId })');
    // recordStrike is the ONLY funnel into addStrike, and it is
    // called exactly twice: note_strike and board_strike.
    expect(socketSrc.match(/await recordStrike\(/g)).toHaveLength(2);
    expect(socketSrc).toMatch(/async function recordStrike[\s\S]*?await addStrike\(pool, strike\)/);
    expect(socketSrc).not.toMatch(/addStrike\(pool, \{[^}]*flyer/);
  });

  it('the flyer is removed FIRST, so a strike never lands on a flyer still up', () => {
    const body = handlerBody(socketSrc, 'board_strike');
    expect(body.indexOf('removeFlyer(room.state, flyerId')).toBeLessThan(body.indexOf('recordStrike('));
  });

  it('the struck player gets the shared strike notice, flyer kind, with the real count', () => {
    const body = handlerBody(socketSrc, 'board_strike');
    expect(body).toContain("notifyPlayer(targetId, 'note_strike_notice'");
    expect(body).toContain("kind: 'flyer'");
    expect(body).toContain('strikeCount: mute.activeCount');
  });

  it('note_strike passes the count explicitly now (the "always strike 1" bug is fixed)', () => {
    const body = handlerBody(socketSrc, 'note_strike');
    expect(body).toContain('strikeCount: mute.activeCount');
    expect(body).not.toMatch(/strikeNoticeMessage\(mute\)/);
  });
});

describe('server: board_pin mute gate (source pins)', () => {
  it('the mute is checked FIRST, before the guest check and before pinning', () => {
    const body = handlerBody(socketSrc, 'board_pin');
    expect(body).toContain("reason: 'muted'");
    expect(body).toContain('ensureStrikesLoaded');
    expect(body).toContain('noteMuteFor');
    const muteIdx = body.indexOf('noteMuteFor');
    const guestIdx = body.indexOf('GUEST_BOARD_MESSAGE');
    expect(muteIdx).toBeGreaterThan(-1);
    expect(guestIdx).toBeGreaterThan(-1);
    expect(muteIdx).toBeLessThan(guestIdx);
  });

  it('a muted refusal carries the shared message and pins nothing', () => {
    const body = handlerBody(socketSrc, 'board_pin');
    expect(body).toContain('board_pin_result');
    expect(body).toContain('mutedRefusalMessage');
    // The refusal returns before pinFlyer is ever called.
    expect(body.indexOf("reason: 'muted'")).toBeLessThan(body.indexOf('pinFlyer('));
  });

  it('the guest pin block is untouched — guests still cannot pin', () => {
    const body = handlerBody(socketSrc, 'board_pin');
    expect(body).toContain("reason: 'guest'");
    expect(body).toContain('GUEST_BOARD_MESSAGE');
  });
});

describe('server: login summary names flagged flyers too (source pins)', () => {
  it('sendFlaggedNotesSummary also queries notice_board_state and emits the flyer summary', () => {
    const start = socketSrc.indexOf('async function sendFlaggedNotesSummary');
    expect(start).toBeGreaterThan(-1);
    const fn = socketSrc.slice(start, socketSrc.indexOf('\n}\n', start));
    expect(fn).toContain('SELECT room_id, data FROM notice_board_state');
    expect(fn).toContain('parseNoticeBoardState');
    expect(fn).toContain('flaggedFlyersSummaryMessage');
    // A room with BOTH is named twice — one emit per content
    // type, so nothing hides inside a combined line.
    expect(fn.match(/socket\.emit\('note_flagged_notice'/g)).toHaveLength(2);
  });
});

// --- client wiring: panels, scene, canvas --------------------------------------

describe('client wiring: the review lives in the Flagged panel, from any room', () => {
  it('the Flagged panel has a Notes/Flyers tab, default Notes', () => {
    expect(flaggedPanelSrc).toContain("useState('notes')");
    expect(flaggedPanelSrc).toContain("setTab('flyers')");
    expect(flaggedPanelSrc).toContain("setTab('notes')");
    expect(flaggedPanelSrc).toContain('Flagged flyers');
    expect(flaggedPanelSrc).toContain('getFlyerState');
    expect(flaggedPanelSrc).toContain('onRefreshFlyers');
    expect(flaggedPanelSrc).toContain('onRestoreFlyer');
    expect(flaggedPanelSrc).toContain('onDeleteFlyer');
    expect(flaggedPanelSrc).toContain('onStrikeFlyer');
    // The flyer strike button asks twice, same as notes — and
    // with its own arm id, so it can never arm a note's button.
    expect(flaggedPanelSrc).toContain('confirmFlyerStrikeId');
    // Flyers have no x,y, so there is no "Find it" for them —
    // the only Find-it button in the panel belongs to notes.
    expect(flaggedPanelSrc.match(/onLocate\?\.\(note\.id\)/g)).toHaveLength(1);
  });

  it('the board panel has a Report button that turns into "Reported ✓"', () => {
    expect(boardPanelSrc).toContain('onReport');
    expect(boardPanelSrc).toContain('🚩 Report');
    expect(boardPanelSrc).toContain('🚩 Reported ✓');
    expect(boardPanelSrc).toContain('reported');
  });

  it('VillageCanvas wires the board report and the flyer review props', () => {
    expect(canvasSrc).toContain('onReport={(flyerId)');
    expect(canvasSrc).toContain('noticeBoardSystem?.reportFlyer');
    expect(canvasSrc).toContain('getFlyerState');
    expect(canvasSrc).toContain('onRefreshFlyers');
    expect(canvasSrc).toContain('onRestoreFlyer');
    expect(canvasSrc).toContain('onDeleteFlyer');
    expect(canvasSrc).toContain('onStrikeFlyer');
    expect(canvasSrc).toContain('noticeBoardSystem?.removeFlyer?.(flyerId, flyerRoomId)');
  });

  it('VillageScene listens for every board moderation event', () => {
    for (const event of [
      'board_report_result',
      'board_flagged_list_result',
      'board_flagged_list_all_result',
      'board_restore_result',
      'board_strike_result',
      'board_remove_result',
      'board_flagged_notice',
    ]) {
      expect(sceneSrc, event).toContain(`socket.on('${event}'`);
    }
    expect(sceneSrc).toContain('noticeBoardSystem?.onReportResult');
    expect(sceneSrc).toContain('noticeBoardSystem?.onFlaggedFlyersListAllResult');
    expect(sceneSrc).toContain('noticeBoardSystem?.onStrikeFlyerResult');
    expect(sceneSrc).toContain('noticeBoardSystem?.onFlaggedFlyerNotice');
  });
});

describe('client wiring: the pocket shows the shared mute on the flyer pin row', () => {
  it('the note-status poll also runs while the pocket holds a flyer (no second poll)', () => {
    expect(inventoryPanelSrc).toContain('hasFlyer');
    expect(inventoryPanelSrc).toMatch(/if \(!showNoteForm && !hasFlyer\) return undefined/);
    expect(inventoryPanelSrc).toMatch(/\[showNoteForm, hasFlyer, getNoteStatus, onRequestNoteStatus\]/);
    // Still one request, one poll — no new endpoint, no new emit.
    expect(inventoryPanelSrc.match(/onRequestNoteStatus\?\.?\(\)/g)).toHaveLength(1);
  });

  it('the flyer pin row shows the shared strike line when muted, and no pin button', () => {
    // The flyer block (between the flyer type check and the
    // decoration row) renders the shared line when muted.
    const start = inventoryPanelSrc.indexOf("item.type === 'flyer'");
    const end = inventoryPanelSrc.indexOf("item.type === 'decoration'", start);
    const flyerBlock = inventoryPanelSrc.slice(start, end);
    expect(flyerBlock).toContain('noteMuted ? (');
    expect(flyerBlock).toContain('{myStrikesLineText}');
    // And the same shared line when struck but not muted.
    expect(flyerBlock.match(/\{myStrikesLineText\}/g)).toHaveLength(2);
  });

  it('a muted pin refusal gets the shared message, not the short fallback', () => {
    expect(inventoryPanelSrc).toContain("res?.reason === 'muted'");
    expect(inventoryPanelSrc).toContain('mutedRefusalMessage(noteStatus?.mutedUntil');
  });
});
