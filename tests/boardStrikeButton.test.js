// boardStrikeButton.test.js — Board Strike Button v1
// (`sq-board-strike-button-v1`).
//
// A moderator can take a flyer down from the notice board, but
// until this kit there was NO option to strike a flyer there —
// the strike button ("Take down + strike") lived ONLY in the
// Flagged panel's Flyers tab. Same gap the notes had, fixed for
// notes by `sq-notes-strikes-v1.1` which added the strike button
// to the note read popup. This kit mirrors that fix for flyers:
// the board (NoticeBoardPanel.jsx) gains a "Take down + strike"
// button, moderators only, never your own flyer, two-tap confirm
// exactly like NotePanel's runStrike.
//
// These tests render the panel with react-dom/server (the same
// pattern as mailboxV11.test.js and noteGuestBlock.test.js —
// this repo has no jsdom/testing-library, vitest runs in node,
// so there is no DOM to click in). Static markup proves the
// gating: which rows show the strike button and which do not,
// and that Report / Take down are untouched. Two things static
// markup CANNOT reach, verified by code read instead:
//   - the reader view: it opens only on a click, so the first
//     render never shows it — but it calls the same runStrike
//     with the same `isModerator && not-mine` gate as the list
//     row, so the list-row tests pin the gate for both;
//   - the two-tap arming ("Strike them?" on first tap, onStrike
//     on the second): the state machine is a verbatim mirror of
//     NotePanel's runStrike (`sq-notes-strikes-v1.1`), same
//     confirm id, same notice words, same disarm-then-call.
// The server gate (board_strike refuses non-moderators and
// own-flyer) is unchanged by this kit — socket.js boots a server
// on import and cannot run in vitest.

import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import NoticeBoardPanel, { BOARD_STRIKE_BUTTON_MARKER } from '../src/village/NoticeBoardPanel.jsx';

const MOD = 'tfkelleher3@gmail.com';
const ALICE = 'alice@example.com';
const BOB = 'bob@example.com';

function flyer(overrides = {}) {
  return {
    id: 'flyer-1',
    title: 'Yard sale Saturday',
    text: 'Everything must go.',
    addedBy: ALICE,
    addedByName: 'Alice',
    reported: false,
    createdAt: 1000,
    ...overrides,
  };
}

function renderBoard({ flyers, myUserId, isModerator, onStrike } = {}) {
  const list = flyers || [flyer()];
  const state = {
    flyers: list,
    count: list.length,
    max: 10,
    myUserId: myUserId || MOD,
    roomId: 'agora-houston',
  };
  const props = {
    getState: () => state,
    onRemove: () => ({ ok: true }),
    onReport: () => ({ ok: true }),
    isModerator: Boolean(isModerator),
    onClose: () => {},
  };
  if (onStrike !== undefined) props.onStrike = onStrike;
  return renderToStaticMarkup(React.createElement(NoticeBoardPanel, props));
}

function countOccurrences(html, needle) {
  return html.split(needle).length - 1;
}

describe('Board Strike Button v1', () => {
  it('the marker is the kit marker', () => {
    expect(BOARD_STRIKE_BUTTON_MARKER).toBe('sq-board-strike-button-v1');
  });

  it('a moderator sees "Take down + strike" on someone else\u2019s flyer', () => {
    const html = renderBoard({ flyers: [flyer({ addedBy: ALICE })], myUserId: MOD, isModerator: true });
    expect(html).toContain('Take down + strike');
    // Plain Take down is still there too — the strike is an extra
    // button, not a replacement.
    expect(countOccurrences(html, 'Take down')).toBe(2);
  });

  it('a non-moderator sees NO strike button on someone else\u2019s flyer', () => {
    const html = renderBoard({ flyers: [flyer({ addedBy: ALICE })], myUserId: BOB, isModerator: false });
    expect(html).not.toContain('Take down + strike');
    expect(html).not.toContain('Take down');
    // Report is untouched for non-owners.
    expect(html).toContain('🚩 Report');
  });

  it('a moderator sees NO strike button on their OWN flyer', () => {
    // Even a moderator cannot strike their own flyer — the server
    // refuses own-flyer, so the button must not offer what the
    // server refuses.
    const html = renderBoard({ flyers: [flyer({ addedBy: MOD })], myUserId: MOD, isModerator: true });
    expect(html).not.toContain('Take down + strike');
    expect(html).toContain('Take down');
  });

  it('the author (not a moderator) sees Take down but NO strike button', () => {
    const html = renderBoard({ flyers: [flyer({ addedBy: BOB })], myUserId: BOB, isModerator: false });
    expect(html).toContain('Take down');
    expect(html).not.toContain('Take down + strike');
    expect(html).not.toContain('🚩 Report');
  });

  it('with two flyers, only the other person\u2019s row gets a strike button', () => {
    const html = renderBoard({
      flyers: [
        flyer({ id: 'flyer-1', addedBy: ALICE, createdAt: 2000 }),
        flyer({ id: 'flyer-2', title: 'My flyer', addedBy: MOD, createdAt: 1000 }),
      ],
      myUserId: MOD,
      isModerator: true,
    });
    expect(countOccurrences(html, 'Take down + strike')).toBe(1);
    // Both rows keep their plain Take down.
    expect(countOccurrences(html, 'Take down')).toBe(3);
  });

  it('the strike button renders even when onStrike is not passed (panel guards the call)', () => {
    const html = renderBoard({
      flyers: [flyer({ addedBy: ALICE })], myUserId: MOD, isModerator: true, onStrike: undefined,
    });
    expect(html).toContain('Take down + strike');
  });

  it('a reported flyer still shows the strike button for a moderator', () => {
    // Reporting and striking are independent — a flyer someone
    // already flagged can still be struck from the board.
    const html = renderBoard({
      flyers: [flyer({ addedBy: ALICE, reported: true })], myUserId: MOD, isModerator: true,
    });
    expect(html).toContain('Take down + strike');
    expect(html).toContain('🚩 Reported ✓');
  });
});
