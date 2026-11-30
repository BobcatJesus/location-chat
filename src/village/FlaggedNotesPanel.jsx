// FlaggedNotesPanel.jsx — the moderator-only review list for
// pick-up notes (`sq-notes-moderation-v1`).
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

import React, { useEffect, useState } from 'react';

export default function FlaggedNotesPanel({ getState, onRefresh, onRestore, onDelete, onStrike, onClearStrikes, onLocate, roomName, roomId, onClose }) {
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
  // sq-notes-strikes-v1: the note id whose strike button is
  // armed — a strike is a real consequence, so the button asks
  // twice (first tap arms it, second tap strikes).
  const [confirmStrikeId, setConfirmStrikeId] = useState(null);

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
      return;
    }
    setNotice(res?.reason === 'not-allowed'
      ? 'Only a moderator can clear strikes.'
      : 'The strikes couldn’t be cleared — try again.');
    refresh();
  };

  const notes = state?.notes || [];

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
            🚩 Flagged notes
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
            ? `All rooms · ${notes.length} flagged · moderators only`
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

        {notes.length === 0 ? (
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
        )}

        {notice && (
          <div style={{ fontSize: 13, marginTop: 10, color: '#92400e' }}>{notice}</div>
        )}

        <div style={{ fontSize: 12, marginTop: 12, color: '#64748b' }}>
          Restore clears every flag and puts the note back on the
          floor — it can be flagged again from scratch. Take down
          removes it for good. Take down + strike does the same
          and records a strike against its author: strike 1 is a
          warning, strike 2 stops them leaving notes for 24
          hours, strike 3+ for 7 days. Strikes expire after 30
          days. Clear strikes forgives them all at once. Flagged
          notes still fade after 48 hours even if nobody reviews
          them.
        </div>
      </div>
    </div>
  );
}

const btnStyle = {
  background: '#1a4971', color: '#fff', border: 'none', borderRadius: 6,
  padding: '6px 12px', cursor: 'pointer', fontSize: 13,
};
