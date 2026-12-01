// boardGuestPinBlock.test.js — Notice Board Guest Pin Block v1
// (`sq-board-guest-pin-block-v1`).
//
// Guests can READ the bulletin board but cannot PIN a flyer to it.
// The exact words a guest is told are the user's own, parallel to
// the notes message ("you need an account before you can post
// notes"): "you need an account before you can pin a flyer".
//
// These tests cover the shared message constant
// (noticeBoardState.js), the client pin gate
// (NoticeBoardSystem.pinFlyer + onPinResult), the pocket panel
// showing the guest message instead of the pin button
// (InventoryPanel, rendered with react-dom/server — the same
// pattern as noteGuestBlock.test.js), and the server refusal
// (board_pin guest check first, board_pin_result with reason
// 'guest', no pin, no broadcast) via source-content pins —
// socket.js boots a server on import and cannot run in vitest.
// Reading stays open: get_board carries no guest gate. Making a
// flyer stays open to guests too — only PINNING is blocked.
// board_remove is untouched.

import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { GUEST_BOARD_MESSAGE } from '../src/village/noticeBoardState.js';
import { NoticeBoardSystem } from '../src/village/NoticeBoardSystem.js';
import InventoryPanel from '../src/village/InventoryPanel.jsx';

const here = dirname(fileURLToPath(import.meta.url));
const socketSrc = readFileSync(join(here, '..', 'server', 'socket.js'), 'utf8');
const panelSrc = readFileSync(join(here, '..', 'src', 'village', 'InventoryPanel.jsx'), 'utf8');
const BOARD_WORDS = 'you need an account before you can pin a flyer';
const ALICE = 'alice@example.com';

function makeBoardScene({ emits = [], notices = [], profile } = {}) {
  const scene = {
    roomId: 'agora-houston',
    socket: { connected: true, emit: (...args) => emits.push(args) },
    onSystemNotice: (msg) => notices.push(msg),
  };
  if (profile !== undefined) scene.profile = profile;
  return scene;
}

const GUEST_PROFILE = {
  mode: 'guest',
  profile: { email: 'guest_1234@side.quest', guestMode: true },
};
const ALICE_PROFILE = { profile: { email: ALICE } };

// The board_pin handler body, for source-content pins.
function handlerBody(src, event) {
  const start = src.indexOf(`socket.on('${event}'`);
  if (start === -1) return '';
  const next = src.indexOf(`socket.on('`, start + 10);
  return src.slice(start, next === -1 ? undefined : next);
}

describe('the shared guest message', () => {
  it('is the user\u2019s exact words', () => {
    expect(GUEST_BOARD_MESSAGE).toBe(BOARD_WORDS);
  });
});

describe('NoticeBoardSystem: guest pin gate', () => {
  it('a guest cannot pin — nothing is emitted, no pending pin, the notice is the exact words', () => {
    const emits = [];
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits, notices, profile: GUEST_PROFILE }));
    const res = board.pinFlyer('Guitar lessons', 'First lesson free!', 'flyer-1');
    expect(res).toEqual({ ok: false, reason: 'guest' });
    expect(emits).toEqual([]);
    expect(board._pendingPin).toBe(null);
    expect(notices.join(' ')).toContain(BOARD_WORDS);
  });

  it('a guest-mode profile with a fake email is a guest too', () => {
    const emits = [];
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({
      emits, notices,
      profile: { mode: 'guest', profile: { email: 'guest_9999@side.quest', guestMode: true } },
    }));
    const res = board.pinFlyer('Guitar lessons', 'First lesson free!', 'flyer-1');
    expect(res).toEqual({ ok: false, reason: 'guest' });
    expect(emits).toEqual([]);
  });

  it('a signed-in player can still pin — the emit leaves and the pending pin is set', () => {
    const emits = [];
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits, notices, profile: ALICE_PROFILE }));
    const res = board.pinFlyer('Guitar lessons', 'First lesson free!', 'flyer-1');
    expect(res.ok).toBe(true);
    expect(res.pending).toBe(true);
    expect(emits.length).toBe(1);
    expect(emits[0][0]).toBe('board_pin');
    expect(emits[0][1].title).toBe('Guitar lessons');
    expect(board._pendingPin).not.toBe(null);
    expect(board._pendingPin.itemId).toBe('flyer-1');
    expect(notices).toEqual([]);
  });
});

describe('NoticeBoardSystem: the server refusal answer', () => {
  it('a guest refusal clears the pending pin and shows the server message', () => {
    const emits = [];
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits, notices, profile: ALICE_PROFILE }));
    const res = board.pinFlyer('Guitar lessons', 'First lesson free!', 'flyer-1');
    expect(res.ok).toBe(true);
    const pendingId = board._pendingPin.id;
    board.onPinResult({ id: pendingId, ok: false, reason: 'guest', message: BOARD_WORDS });
    expect(board._pendingPin).toBe(null);
    expect(notices.join(' ')).toContain(BOARD_WORDS);
    // Nothing was emitted in answer — the refusal is display only.
    expect(emits.length).toBe(1);
  });

  it('a refusal for a different pin id is ignored', () => {
    const emits = [];
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits, notices, profile: ALICE_PROFILE }));
    board.pinFlyer('Guitar lessons', 'First lesson free!', 'flyer-1');
    board.onPinResult({ id: 'board-someone-else', ok: false, reason: 'guest', message: BOARD_WORDS });
    expect(board._pendingPin).not.toBe(null);
    expect(notices).toEqual([]);
  });

  it('an ok answer needs nothing — the board_state broadcast confirms the pin', () => {
    const emits = [];
    const notices = [];
    const board = new NoticeBoardSystem(makeBoardScene({ emits, notices, profile: ALICE_PROFILE }));
    board.pinFlyer('Guitar lessons', 'First lesson free!', 'flyer-1');
    board.onPinResult({ id: board._pendingPin.id, ok: true });
    expect(board._pendingPin).not.toBe(null);
    expect(notices).toEqual([]);
  });
});

describe('InventoryPanel: guest sees the message, not the pin button', () => {
  function panelState(overrides = {}) {
    return {
      items: [{
        id: 'flyer-1', type: 'flyer', emoji: '📄',
        title: 'Guitar lessons', label: 'Flyer', text: 'First lesson free!',
      }],
      count: 1, capacity: 3, hasBag: false, coins: 0, full: false,
      mailboxCode: 'ABCDE', mailboxRoomId: 'shepherd-park', mailboxRoomName: 'Shepherd Park',
      mailUnread: 0, isMailboxRoom: false, hasMailboxKey: true,
      decorNotice: '', decorNoticeSeq: 0, hatNotice: '', hatNoticeSeq: 0,
      mailNotice: '', mailNoticeSeq: 0,
      roomId: 'agora-houston', atHome: false, canDispose: false,
      canHatCat: false, canFeedDucks: false, canFeedCat: false,
      flyerCost: 5,
      ...overrides,
    };
  }

  function renderPanel(state, props = {}) {
    return renderToStaticMarkup(
      React.createElement(InventoryPanel, {
        getState: () => state,
        getBadges: () => [],
        getNoteStatus: () => null,
        onRequestNoteStatus: () => ({}),
        onClose: () => {},
        onPinFlyer: () => ({ ok: true, pending: true }),
        ...props,
      }),
    );
  }

  it('a guest sees the exact message and no pin button — but can still make a flyer', () => {
    const html = renderPanel(panelState(), { isGuest: true });
    expect(html).toContain(BOARD_WORDS);
    expect(html).not.toContain('Pin to board');
    // Making a flyer is NOT blocked — only pinning is.
    expect(html).toContain('Make a flyer');
  });

  it('a signed-in player still sees the pin button, not the guest message', () => {
    const html = renderPanel(panelState(), { isGuest: false });
    expect(html).toContain('Pin to board');
    expect(html).not.toContain(BOARD_WORDS);
  });

  it('the prop defaults to signed-in when omitted', () => {
    const html = renderPanel(panelState());
    expect(html).toContain('Pin to board');
    expect(html).not.toContain(BOARD_WORDS);
  });

  it('the pin refusal reason has the guest words as a fallback', () => {
    // Belt-and-braces: if the pin action ever returns a guest
    // refusal (e.g. the panel gate bypassed), the panel notice
    // shows the user's own words, not a generic error.
    expect(panelSrc).toContain("'guest': GUEST_BOARD_MESSAGE");
  });
});

describe('server: board_pin guest refusal (source pins)', () => {
  const body = handlerBody(socketSrc, 'board_pin');

  it('the handler exists and checks the guest flag', () => {
    expect(body).toContain(`socket.on('board_pin'`);
    expect(body).toContain('socketIsGuest[socket.id]');
  });

  it('the guest check runs FIRST, before the rate limit and before pinning', () => {
    const guestAt = body.indexOf('socketIsGuest[socket.id]');
    const rateAt = body.indexOf('checkRateLimit(userId)');
    const pinAt = body.indexOf('pinFlyer(room.state');
    expect(guestAt).toBeGreaterThan(-1);
    expect(rateAt).toBeGreaterThan(-1);
    expect(pinAt).toBeGreaterThan(-1);
    expect(guestAt).toBeLessThan(rateAt);
    expect(guestAt).toBeLessThan(pinAt);
  });

  it('the refusal answers the requester only, with reason guest and the exact words', () => {
    expect(body).toContain(`socket.emit('board_pin_result'`);
    expect(body).toContain(`reason: 'guest'`);
    expect(body).toContain('message: GUEST_BOARD_MESSAGE');
    // The refusal returns before the pin — no flyer lands and no
    // board_state broadcast goes out for a guest pin.
    const refuseAt = body.indexOf(`socket.emit('board_pin_result'`);
    const broadcastAt = body.indexOf(`io.to(roomId).emit('board_state'`);
    expect(refuseAt).toBeGreaterThan(-1);
    expect(broadcastAt).toBeGreaterThan(-1);
    expect(refuseAt).toBeLessThan(broadcastAt);
  });

  it('the server imports the shared message (never hardcodes its own copy)', () => {
    expect(socketSrc).toContain('GUEST_BOARD_MESSAGE');
    expect(socketSrc).toMatch(/from '\.\.\/src\/village\/noticeBoardState\.js'/);
  });

  it('the client listens for the refusal answer', () => {
    const sceneSrc = readFileSync(join(here, '..', 'src', 'village', 'VillageScene.js'), 'utf8');
    expect(sceneSrc).toContain(`socket.on('board_pin_result'`);
    expect(sceneSrc).toContain('onPinResult');
  });
});

describe('server: reading stays open to guests (source pins)', () => {
  it('get_board carries no guest gate — a guest can still open and read the board', () => {
    const body = handlerBody(socketSrc, 'get_board');
    expect(body).toContain(`socket.on('get_board'`);
    expect(body).not.toContain('socketIsGuest');
    expect(body).not.toContain('GUEST_BOARD_MESSAGE');
  });

  it('board_remove is untouched — no guest check was added there', () => {
    const body = handlerBody(socketSrc, 'board_remove');
    expect(body).toContain(`socket.on('board_remove'`);
    expect(body).not.toContain('socketIsGuest');
    expect(body).not.toContain('board_pin_result');
  });
});
