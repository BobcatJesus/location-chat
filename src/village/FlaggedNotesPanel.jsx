// FlaggedNotesPanel.jsx — the moderator-only review list for
// pick-up notes (`sq-notes-moderation-v1`) AND, since
// `sq-flyer-report-strike-v1`, for flagged notice-board flyers
// (Notes/Flyers tab, default Notes — the notes list is
// unchanged, and the flyers list mirrors it row for row).
//
// Opens from the menu's "🚩 Flagged" button (VillageCanvas,
// moderators only). It lists every note that has been flagged
// at least once, or is hidden — most-flagged first. "All rooms"
// is the default scope: every flagged note in every room this
// moderator can manage, each row labeled with its room, so he
// can review and act without traveling to the note's room
// (`sq-notes-global-flagged-v1`). "This room" is the old
// per-room list. Each row shows the note text, the room, the
// flag count, and the author id. The author id is shown to moderators ONLY:
// the whole panel is moderator-only, and the list comes from the
// server's moderator-gated note_flagged_list answer — the wire
// state never carries it, and a non-moderator can never open
// this panel or fetch the list.
//
// The Flyers tab (`sq-flyer-report-strike-v1`) is the same
// review for flagged/hidden flyers: title, text, room, flag
// count, author id. Flyers have no x,y (they live on the board),
// so there is no "📍 Find it" — but Restore, Take down, Take
// down + strike, and Clear strikes all work the same way, from
// any room, because the server's board gates are relaxed for
// moderators exactly like the notes gates. A flyer strike lands
// in the SAME shared pool as a note strike: strike 1 is a
// warning, strike 2 mutes notes AND flyer pinning for 24h,
// strike 3+ for 7 days.
//
// Each row has two actions, both re-checked by the server:
//   Restore — clears every flag and unhides the note, so it is
//     back on the floor and can be flagged again from scratch.
//   Take down — the same moderator-gated note_delete as the read
//     popup; the note is gone for good.
//   Take down + strike (`sq-notes-strikes-v1`) — the same take
//     down, AND a strike against the note's author. Graduated and
//     moderator-decided, never automatic: strike 1 is a warning,
//     strike 2 mutes note-writing for 24h, strike 3+ for 7 days.
//     The button asks twice (a strike is a real consequence), and
//     each row shows the author's ACTIVE strike count so the
//     moderator can see a repeat offender before deciding.
//   Clear strikes — forgive / undo: wipes every strike for that
//     author (and lifts any mute at once).
// The list re-requests itself every few seconds while open, so a
// row disappears at once after a restore or a delete, and a note
// someone else just flagged shows up without reopening.
//
// Props:
//   getState() — () => { notes, count, roomId, roomName, scope, currentRoomId }
//     (NoteSystem.getFlaggedState — scope-aware)
//   onRefresh(scope) — re-asks the server for the list in that scope
//     (NoteSystem.requestFlaggedList)
//   onRestore(noteId, roomId) — returns { ok, reason? }
//     (NoteSystem.restoreFlaggedNote; roomId is the NOTE's room —
//     in "All rooms" mode that may be a room the moderator is
//     not standing in, and the server allows it)
//   onDelete(noteId, roomId) — returns { ok, reason? }
//     (NoteSystem.deleteNote — same roomId rule)
//   onStrike(noteId, roomId) — returns { ok, reason? }
//     (NoteSystem.strikeNote; `sq-notes-strikes-v1` — same rule)
//   onClearStrikes(playerId) — returns { ok, reason? }
//     (NoteSystem.clearStrikes; `sq-notes-strikes-v1`)
//   onLocate(noteId) — center the camera on a still-on-floor
//     note and pulse a ring at its spot
//     (NoteSystem.locateFlaggedNote;
//     `sq-notes-mod-alerts-v1`). Only offered for notes still
//     on the floor in THIS room — a hidden note has nothing to
//     find, and an other-room note is not on this floor.
//   roomName — the room this list is for ("This room" mode)
//   roomId — the moderator's CURRENT room id (the "📍 Find it"
//     comparison: Find it only shows when the note is in this room)
//   onClose()
//   — Flyers tab (`sq-flyer-report-strike-v1`):
//   getFlyerState() — () => { flyers, count, roomId, roomName, scope, currentRoomId }
//     (NoticeBoardSystem.getFlaggedFlyersState — scope-aware)
//   onRefreshFlyers(scope) — re-asks the server for the flagged
//     flyers in that scope (NoticeBoardSystem.requestFlaggedFlyers)
//   onRestoreFlyer(flyerId, roomId) — returns { ok, reason? }
//     (NoticeBoardSystem.restoreFlaggedFlyer; roomId is the
//     FLYER's room — in "All rooms" mode that may be a room the
//     moderator is not standing in, and the server allows it)
//   onDeleteFlyer(flyerId, roomId) — returns { ok, reason? }
//     (NoticeBoardSystem.removeFlyer — same roomId rule)
//   onStrikeFlyer(flyerId, roomId) — returns { ok, reason? }
//     (NoticeBoardSystem.strikeFlyer; same rule — the flyer is
//     removed first, then the strike lands in the SHARED pool)
//   onClearStrikes is shared (same author ids, same pool)

import React, { useEffect, useState } from 'react';

export default function FlaggedNotesPanel({ getState, onRefresh, onRestore, onDelete, onStrike, onClearStrikes, onLocate, roomName, roomId, onClose, getFlyerState, onRefreshFlyers, onRestoreFlyer, onDeleteFlyer, onStrikeFlyer }) {
  const [state, setState] = useState(() => {
    try { return getState ? getState() : null; } catch { return null; }
  });
  const [notice, setNotice] = useState('');
  // Notes Global Flagged Review v1
  // (`sq-notes-global-flagged-v1`): which list the panel shows.
  // "All rooms" is the DEFAULT — the moderator reviews wherever
  // he is, without traveling to the note's room. "This room" is
  // the old per-room list.
  const [scope, setScope] = useState('all');
  // Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): which
  // content type the panel shows. Notes is the DEFAULT — the
  // notes list is unchanged, and the flyers list mirrors it.
  const [tab, setTab] = useState('notes');
  // The flagged-flyers list, polled the same way as the notes
  // list (only when the Flyers tab is open — the notes list is
  // the default and the flyers list is fetched on demand).
  const [flyerState, setFlyerState] = useState(() => {
    try { return getFlyerState ? getFlyerState() : null; } catch { return null; }
  });
  // sq-notes-strikes-v1: the note id whose strike button is
  // armed — a strike is a real consequence, so the button asks
  // twice (first tap arms it, second tap strikes).
  const [confirmStrikeId, setConfirmStrikeId] = useState(null);
  // Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): the
  // same two-tap arm, for flyers — a separate id, because a
  // flyer id and a note id live in different namespaces and
  // must never arm each other's button.
  const [confirmFlyerStrikeId, setConfirmFlyerStrikeId] = useState(null);

  useEffect(() => {
    try { onRefresh?.(scope); } catch {}
    const poll = setInterval(() => {
      try {
        const next = getState ? getState() : null;
        if (next) setState(next);
      } catch {}
    }, 500);
    // Re-ask the server every few seconds while open, so a row
    // disappears at once after a restore or a delete, and a note
    // someone else just flagged shows up without reopening.
    // The refetch asks for the CURRENT scope, not always the
    // per-room list (`sq-notes-global-flagged-v1`).
    const refetch = setInterval(() => {
      try { onRefresh?.(scope); } catch {}
    }, 3000);
    return () => { clearInterval(poll); clearInterval(refetch); };
  }, [getState, onRefresh, scope]);

  const refresh = () => {
    try {
      const next = getState ? getState() : null;
      if (next) setState(next);
    } catch {}
  };

  // Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): the
  // same poll + refetch rhythm as the notes list, but only while
  // the Flyers tab is open — the notes list is the default and
  // the flyers list is fetched on demand, so a moderator who
  // never opens the tab never asks the server for it. The
  // refetch asks for the CURRENT scope, same as notes.
  useEffect(() => {
    if (tab !== 'flyers') return undefined;
    try { onRefreshFlyers?.(scope); } catch {}
    const poll = setInterval(() => {
      try {
        const next = getFlyerState ? getFlyerState() : null;
        if (next) setFlyerState(next);
      } catch {}
    }, 500);
    const refetch = setInterval(() => {
      try { onRefreshFlyers?.(scope); } catch {}
    }, 3000);
    return () => { clearInterval(poll); clearInterval(refetch); };
  }, [getFlyerState, onRefreshFlyers, scope, tab]);

  const refreshFlyers = () => {
    try {
      const next = getFlyerState ? getFlyerState() : null;
      if (next) setFlyerState(next);
    } catch {}
  };

  const runRestore = (noteId, noteRoomId) => {
    let res = { ok: false, reason: 'error' };
    try { res = onRestore ? onRestore(noteId, noteRoomId) : res; } catch { res = { ok: false, reason: 'error' }; }
    if (res && res.ok) {
      setNotice('Restoring it — it will be back on the floor.');
      refresh();
      return;
    }
    setNotice(res?.reason === 'not-allowed'
      ? 'Only a moderator can restore a note.'
      : 'That note is already gone.');
    refresh();
  };

  const runDelete = (noteId, noteRoomId) => {
    let res = { ok: false, reason: 'error' };
    try { res = onDelete ? onDelete(noteId, noteRoomId) : res; } catch { res = { ok: false, reason: 'error' }; }
    if (res && res.ok) {
      setNotice('Taking it down…');
      refresh();
      return;
    }
    setNotice('That note is already gone.');
    refresh();
  };

  // Notes Strike System v1 (`sq-notes-strikes-v1`): take the
  // note down AND strike its author. Two taps — the first arms
  // the button ("Strike them?"), the second strikes. A strike is
  // a real consequence: strike 1 is a warning, strike 2 mutes
  // note-writing for 24h, strike 3+ for 7 days. The server
  // removes the note first, so a strike can never land on a note
  // that is already gone, and refuses striking yourself.
  const runStrike = (noteId, strikeRoomId) => {
    if (confirmStrikeId !== noteId) {
      setConfirmStrikeId(noteId);
      setNotice('Tap again to strike — this takes the note down and records a strike against its author.');
      return;
    }
    setConfirmStrikeId(null);
    let res = { ok: false, reason: 'error' };
    try { res = onStrike ? onStrike(noteId, strikeRoomId) : res; } catch { res = { ok: false, reason: 'error' }; }
    if (res && res.ok) {
      setNotice('Taking it down and recording the strike…');
      refresh();
      return;
    }
    setNotice(res?.reason === 'not-allowed'
      ? 'Only a moderator can strike a note.'
      : res?.reason === 'own-note'
        ? 'You can’t strike your own note.'
        : 'That note is already gone.');
    refresh();
  };

  // Notes Strike System v1 (`sq-notes-strikes-v1`): forgive /
  // undo — wipe every strike for this author (and lift any mute
  // at once). One tap: a clear is a clean slate, not a
  // punishment, so it does not ask twice.
  const runClearStrikes = (authorId) => {
    let res = { ok: false, reason: 'error' };
    try { res = onClearStrikes ? onClearStrikes(authorId) : res; } catch { res = { ok: false, reason: 'error' }; }
    if (res && res.ok) {
      setNotice('Clearing their strikes…');
      refresh();
      refreshFlyers();
      return;
    }
    setNotice(res?.reason === 'not-allowed'
      ? 'Only a moderator can clear strikes.'
      : 'The strikes couldn’t be cleared — try again.');
    refresh();
    refreshFlyers();
  };

  // Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): the
  // same three actions, for a flagged flyer. Restore clears
  // every flag and unhides the flyer, so it is back on the board
  // and can be flagged again from scratch. Take down removes it
  // for good. Take down + strike does the same and records a
  // strike against its author in the SHARED pool — strike 1 is
  // a warning, strike 2 mutes notes AND flyer pinning for 24h,
  // strike 3+ for 7 days. The strike button asks twice, same as
  // notes. Flyers have no x,y (they live on the board), so there
  // is no "📍 Find it" for flyers.
  const runRestoreFlyer = (flyerId, flyerRoomId) => {
    let res = { ok: false, reason: 'error' };
    try { res = onRestoreFlyer ? onRestoreFlyer(flyerId, flyerRoomId) : res; } catch { res = { ok: false, reason: 'error' }; }
    if (res && res.ok) {
      setNotice('Restoring it — it will be back on the board.');
      refreshFlyers();
      return;
    }
    setNotice(res?.reason === 'not-allowed'
      ? 'Only a moderator can restore a flyer.'
      : 'That flyer is already gone.');
    refreshFlyers();
  };

  const runDeleteFlyer = (flyerId, flyerRoomId) => {
    let res = { ok: false, reason: 'error' };
    try { res = onDeleteFlyer ? onDeleteFlyer(flyerId, flyerRoomId) : res; } catch { res = { ok: false, reason: 'error' }; }
    if (res && res.ok) {
      setNotice('Taking it down…');
      refreshFlyers();
      return;
    }
    setNotice('That flyer is already gone.');
    refreshFlyers();
  };

  const runStrikeFlyer = (flyerId, flyerRoomId) => {
    if (confirmFlyerStrikeId !== flyerId) {
      setConfirmFlyerStrikeId(flyerId);
      setNotice('Tap again to strike — this takes the flyer down and records a strike against its author.');
      return;
    }
    setConfirmFlyerStrikeId(null);
    let res = { ok: false, reason: 'error' };
    try { res = onStrikeFlyer ? onStrikeFlyer(flyerId, flyerRoomId) : res; } catch { res = { ok: false, reason: 'error' }; }
    if (res && res.ok) {
      setNotice('Taking it down and recording the strike…');
      refreshFlyers();
      return;
    }
    setNotice(res?.reason === 'not-allowed'
      ? 'Only a moderator can strike a flyer.'
      : res?.reason === 'own-flyer'
        ? 'You can’t strike your own flyer.'
        : 'That flyer is already gone.');
    refreshFlyers();
  };

  const notes = state?.notes || [];
  const flyers = flyerState?.flyers || [];

  return (
    <div
      style={{
        position: 'absolute', inset: 0, zIndex: 1100,
        background: 'rgba(15,23,42,0.72)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 12,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#fff7e6', color: '#1a4971', borderRadius: 12,
          padding: 16, width: 'min(480px, calc(100vw - 24px))',
          maxHeight: 'calc(100vh - 48px)', overflowY: 'auto',
          boxShadow: '0 4px 24px rgba(0,0,0,0.4)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 'bold', fontSize: 18 }}>
            {tab === 'flyers' ? '🚩 Flagged flyers' : '🚩 Flagged notes'}
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent', border: '1px solid #1a4971', borderRadius: 6,
              color: '#1a4971', cursor: 'pointer', fontSize: 14, padding: '4px 10px',
            }}
          >
            Close ✕
          </button>
        </div>
        <div style={{ fontSize: 12.5, color: '#3d6a8a', marginTop: 4 }}>
          {scope === 'all'
            ? `All rooms · ${tab === 'flyers' ? flyers.length : notes.length} flagged · moderators only`
            : `${roomName ? `Room: ${roomName}` : 'This room'} · moderators only`}
        </div>
        {/* Notes Global Flagged Review v1
            (`sq-notes-global-flagged-v1`): scope toggle — "All
            rooms" is the default, so the moderator reviews
            wherever he is, without traveling to the note's room.
            "This room" is the old per-room list. */}
        <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
          <button
            onClick={() => setScope('all')}
            style={{
              ...btnStyle,
              background: scope === 'all' ? '#1a4971' : 'transparent',
              color: scope === 'all' ? '#fff' : '#1a4971',
              border: '1px solid #1a4971',
            }}
          >
            All rooms
          </button>
          <button
            onClick={() => setScope('room')}
            style={{
              ...btnStyle,
              background: scope === 'room' ? '#1a4971' : 'transparent',
              color: scope === 'room' ? '#fff' : '#1a4971',
              border: '1px solid #1a4971',
            }}
          >
            This room
          </button>
        </div>
        {/* Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`):
            Notes/Flyers tab — Notes is the DEFAULT, the notes
            list is unchanged. The Flyers tab is the same review
            for flagged/hidden flyers, same scope toggle above. */}
        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <button
            onClick={() => setTab('notes')}
            style={{
              ...btnStyle,
              background: tab === 'notes' ? '#1a4971' : 'transparent',
              color: tab === 'notes' ? '#fff' : '#1a4971',
              border: '1px solid #1a4971',
            }}
          >
            Notes
          </button>
          <button
            onClick={() => setTab('flyers')}
            style={{
              ...btnStyle,
              background: tab === 'flyers' ? '#1a4971' : 'transparent',
              color: tab === 'flyers' ? '#fff' : '#1a4971',
              border: '1px solid #1a4971',
            }}
          >
            Flyers
          </button>
        </div>

        {tab === 'notes' ? (
        notes.length === 0 ? (
          <div style={{ fontSize: 13, color: '#3d6a8a', marginTop: 12 }}>
            {scope === 'all'
              ? 'No flagged notes anywhere — nothing to review.'
              : 'No flagged notes in this room — nothing to review.'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
            {notes.map((note) => (
              <div
                key={note.id}
                style={{
                  padding: 12, borderRadius: 8, background: '#fffdf5',
                  border: '1px solid #e2b46c',
                }}
              >
                <div style={{
                  fontSize: 14, lineHeight: 1.5, color: '#3d2c14',
                  whiteSpace: 'pre-line',
                }}>
                  {note.text}
                </div>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>
                  {/* Notes Global Flagged Review v1
                      (`sq-notes-global-flagged-v1`): in All rooms
                      mode the row says where the note is — the
                      room name IS the location, and the moderator
                      acts from this panel, no travel needed. */}
                  {scope === 'all' && (note.roomName || note.roomId) && (
                    <>📍 {note.roomName || note.roomId} · </>
                  )}
                  🚩 {note.flagCount} {note.flagCount === 1 ? 'flag' : 'flags'}
                  {note.hidden ? ' · hidden from the floor' : ' · still on the floor'}
                  {' · by: '}{note.authorId || '(unknown)'}
                  {/* sq-notes-strikes-v1: the author's ACTIVE
                      strike count (moderators only) — a repeat
                      offender shows up here before you decide. */}
                  {Number(note.strikeCount) > 0 && (
                    <> · ⚠️ {note.strikeCount} active {note.strikeCount === 1 ? 'strike' : 'strikes'}</>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                  <button onClick={() => runRestore(note.id, note.roomId)} style={btnStyle}>
                    Restore
                  </button>
                  <button
                    onClick={() => runDelete(note.id, note.roomId)}
                    style={{ ...btnStyle, background: 'transparent', color: '#92400e', border: '1px solid #92400e' }}
                  >
                    Take down
                  </button>
                  <button
                    onClick={() => runStrike(note.id, note.roomId)}
                    style={{
                      ...btnStyle,
                      background: confirmStrikeId === note.id ? '#92400e' : 'transparent',
                      color: confirmStrikeId === note.id ? '#fff' : '#92400e',
                      border: '1px solid #92400e',
                    }}
                  >
                    {confirmStrikeId === note.id ? 'Strike them?' : 'Take down + strike'}
                  </button>
                  {/* Notes Moderation Alerts v1
                      (`sq-notes-mod-alerts-v1`): "📍 Find it" —
                      only for notes still on the floor. A hidden
                      note has nothing on the floor to find, so
                      hidden rows never render this. Tapping it
                      closes this panel and centers the camera on
                      the note with a pulsing ring, so the moderator
                      can see it even when it was far off-screen.
                      Notes Global Flagged Review v1
                      (`sq-notes-global-flagged-v1`): Find it also
                      needs the note to be in THIS room — an
                      other-room row has nothing to find in the
                      room the moderator is standing in. In the
                      per-room list a note carries no roomId, so
                      the room check passes there by construction. */}
                  {!note.hidden && (!note.roomId || note.roomId === roomId) && (
                    <button
                      onClick={() => { try { onLocate?.(note.id); } catch {} onClose?.(); }}
                      style={{ ...btnStyle, background: 'transparent', color: '#1a4971', border: '1px solid #1a4971' }}
                    >
                      📍 Find it
                    </button>
                  )}
                  {Number(note.strikeCount) > 0 && note.authorId && (
                    <button
                      onClick={() => runClearStrikes(note.authorId)}
                      style={{ ...btnStyle, background: 'transparent', color: '#1a4971', border: '1px solid #1a4971' }}
                    >
                      Clear strikes
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
        ) : (
          flyers.length === 0 ? (
            <div style={{ fontSize: 13, color: '#3d6a8a', marginTop: 12 }}>
              {scope === 'all'
                ? 'No flagged flyers anywhere — nothing to review.'
                : 'No flagged flyers in this room — nothing to review.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
              {flyers.map((flyer) => (
                <div
                  key={flyer.id}
                  style={{
                    padding: 12, borderRadius: 8, background: '#fffdf5',
                    border: '1px solid #e2b46c',
                  }}
                >
                  <div style={{ fontWeight: 'bold', fontSize: 14, color: '#3d2c14' }}>
                    📄 {flyer.title}
                  </div>
                  <div style={{
                    fontSize: 14, lineHeight: 1.5, color: '#3d2c14',
                    whiteSpace: 'pre-line', marginTop: 4,
                  }}>
                    {flyer.text}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>
                    {scope === 'all' && (flyer.roomName || flyer.roomId) && (
                      <>📍 {flyer.roomName || flyer.roomId} · </>
                    )}
                    🚩 {flyer.flagCount} {flyer.flagCount === 1 ? 'flag' : 'flags'}
                    {flyer.hidden ? ' · hidden from the board' : ' · still on the board'}
                    {' · by: '}{flyer.addedBy || '(unknown)'}
                    {Number(flyer.strikeCount) > 0 && (
                      <> · ⚠️ {flyer.strikeCount} active {flyer.strikeCount === 1 ? 'strike' : 'strikes'}</>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                    <button onClick={() => runRestoreFlyer(flyer.id, flyer.roomId)} style={btnStyle}>
                      Restore
                    </button>
                    <button
                      onClick={() => runDeleteFlyer(flyer.id, flyer.roomId)}
                      style={{ ...btnStyle, background: 'transparent', color: '#92400e', border: '1px solid #92400e' }}
                    >
                      Take down
                    </button>
                    <button
                      onClick={() => runStrikeFlyer(flyer.id, flyer.roomId)}
                      style={{
                        ...btnStyle,
                        background: confirmFlyerStrikeId === flyer.id ? '#92400e' : 'transparent',
                        color: confirmFlyerStrikeId === flyer.id ? '#fff' : '#92400e',
                        border: '1px solid #92400e',
                      }}
                    >
                      {confirmFlyerStrikeId === flyer.id ? 'Strike them?' : 'Take down + strike'}
                    </button>
                    {Number(flyer.strikeCount) > 0 && flyer.addedBy && (
                      <button
                        onClick={() => runClearStrikes(flyer.addedBy)}
                        style={{ ...btnStyle, background: 'transparent', color: '#1a4971', border: '1px solid #1a4971' }}
                      >
                        Clear strikes
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {notice && (
          <div style={{ fontSize: 13, marginTop: 10, color: '#92400e' }}>{notice}</div>
        )}

        <div style={{ fontSize: 12, marginTop: 12, color: '#64748b' }}>
          {tab === 'notes' ? (
            <>
              Restore clears every flag and puts the note back on the
              floor — it can be flagged again from scratch. Take down
              removes it for good. Take down + strike does the same
              and records a strike against its author: strike 1 is a
              warning, strike 2 stops them leaving notes for 24
              hours, strike 3+ for 7 days. Strikes expire after 30
              days. Clear strikes forgives them all at once. Flagged
              notes still fade after 48 hours even if nobody reviews
              them.
            </>
          ) : (
            <>
              {/* Flyer Report/Strike v1
                  (`sq-flyer-report-strike-v1`): the flyers
                  footer — same actions, same shared strikes.
                  A flyer strike mutes the author from BOTH
                  leaving notes AND pinning flyers, because the
                  strike pool is shared. Flyers have no spot on
                  the floor, so there is no "📍 Find it" here. */}
              Restore clears every flag and puts the flyer back on
              the board — it can be flagged again from scratch.
              Take down removes it for good. Take down + strike does
              the same and records a strike against its author:
              strike 1 is a warning, strike 2 stops them leaving
              notes and pinning flyers for 24 hours, strike 3+ for
              7 days. Strikes expire after 30 days. Clear strikes
              forgives them all at once.
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const btnStyle = {
  background: '#1a4971', color: '#fff', border: 'none', borderRadius: 6,
  padding: '6px 12px', cursor: 'pointer', fontSize: 13,
};
