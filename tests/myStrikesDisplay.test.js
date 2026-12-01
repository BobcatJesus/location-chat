// myStrikesDisplay.test.js — My Strikes Display v1
// (`sq-my-strikes-display-v1`).
//
// The write form shows the player's OWN active strike count,
// from the same get_my_note_status answer the mute comes from —
// so a warning stays visible after the strike toast fades, and a
// player struck while offline sees it here too. Client-only:
// no new request or endpoint, no server change.
//
// The panel cannot render in vitest (React + scene), so these
// are source-content pins on InventoryPanel.jsx, plus the pure
// helper tests in tests/strikeState.test.js. The helper carries
// the wording; the panel only calls it with noteStatus.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const panelSrc = fs.readFileSync(
  path.join(here, '../src/village/InventoryPanel.jsx'),
  'utf8',
);
const strikeSrc = fs.readFileSync(
  path.join(here, '../src/village/strikeState.js'),
  'utf8',
);

describe('my strikes display wiring', () => {
  it('the panel imports myStrikesLine from strikeState.js', () => {
    expect(panelSrc).toMatch(/myStrikesLine/);
    expect(panelSrc).toMatch(/from '\.\/strikeState\.js'/);
    expect(strikeSrc).toMatch(/export function myStrikesLine/);
  });

  it('the panel calls the helper with the polled noteStatus', () => {
    // activeCount + muted + mutedUntil, the exact shape
    // getMyNoteStatus() returns (NoteSystem.js).
    expect(panelSrc).toMatch(/myStrikesLine\(\s*\{[^}]*activeCount: noteStatus\?\.activeCount[^}]*muted[^}]*mutedUntil: noteStatus\?\.mutedUntil/s);
  });

  it('the warning line renders only when there is a strike to show', () => {
    // The not-muted branch renders the helper text
    // conditionally, above the paper/cost line.
    expect(panelSrc).toMatch(/myStrikesLineText \?/);
  });

  it('the muted branch renders the helper text, not a hardcoded muted string', () => {
    // The muted div's content is the helper result (which
    // carries the count + the wait); the old hardcoded
    // "You can't leave notes right now" line no longer lives
    // in the panel's muted branch.
    const mutedBranch = panelSrc.split('{noteMuted ?')[1] || '';
    expect(mutedBranch).toMatch(/\{myStrikesLineText\}/);
    expect(mutedBranch.split(') : (')[0]).not.toMatch(/You can.t leave notes right now/);
  });

  it('the strike line lives inside the write form, never alongside the guest message', () => {
    // The guest branch replaces the whole form with
    // GUEST_NOTE_MESSAGE; the strike line is rendered only
    // in the showNoteForm form branch below it.
    const guestIdx = panelSrc.indexOf('GUEST_NOTE_MESSAGE');
    const helperIdx = panelSrc.indexOf('myStrikesLineText');
    expect(guestIdx).toBeGreaterThan(-1);
    expect(helperIdx).toBeGreaterThan(guestIdx);
    // The guest div itself carries only the guest message.
    const guestDiv = panelSrc.slice(guestIdx, guestIdx + 400);
    expect(guestDiv).not.toMatch(/myStrikesLine/);
  });

  it('the form is still disabled while muted', () => {
    expect(panelSrc).toMatch(/disabled=\{noteMuted\}/);
  });

  it('no new request or endpoint: the panel adds no socket emit', () => {
    expect(panelSrc).not.toMatch(/socket\.emit/);
    expect(panelSrc).not.toMatch(/get_my_note_status/);
  });

  it('the 500ms status poll is unchanged', () => {
    expect(panelSrc).toMatch(/setInterval\(\(\) => \{[\s\S]*?getNoteStatus\(\)[\s\S]*?\}, 500\)/);
  });
});
