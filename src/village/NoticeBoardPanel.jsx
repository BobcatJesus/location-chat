// NoticeBoardPanel.jsx — the notice board popup (one board per room)
// (Notice Board v1, `sq-notice-board-v1`).
//
// Opens from the board itself: walk up and press E, or click the
// board (NoticeBoardSystem). Same feel as the puzzle board zoom
// (PuzzleBoard.jsx) and the inventory popup (InventoryPanel.jsx): a
// DOM overlay that obscures the location for a moment; closing it
// returns to the room. Polls getState() while open (same 500ms
// rhythm as the inventory panel), so pins from other players show
// up live.
//
// Props:
//   getState() — () => { flyers, count, max, myUserId, roomId }
//     (NoticeBoardSystem.getState)
//   onRemove(flyerId) — returns { ok, reason? }
//     (NoticeBoardSystem.removeFlyer)
//   onReport(flyerId) — returns { ok, reason? } (`sq-flyer-report-strike-v1`)
//     (NoticeBoardSystem.reportFlyer) — flags a flyer for a
//     moderator. One flag per player, never your own flyer.
//   onStrike(flyerId) — returns { ok, reason? }
//     (Board Strike Button v1, `sq-board-strike-button-v1`)
//     (NoticeBoardSystem.strikeFlyer) — takes the flyer down AND
//     records a strike against its author, in the SHARED pool.
//     Moderators only, never your own flyer. The board is always
//     the current room, so no roomId is passed.
//   isModerator — whether this player is a moderator (VillageCanvas
//     prop); moderators can take down any flyer, everyone else only
//     their own. The server re-validates either way.
//   onClose()

import React, { useEffect, useState } from 'react';

// Board Strike Button v1 — the kit marker, exported so tests can
// pin it (same pattern as NOTE_GUEST_BLOCK_MARKER in noteState.js).
export const BOARD_STRIKE_BUTTON_MARKER = 'sq-board-strike-button-v1';

const REASON_TEXT = {
  'not-found': 'That flyer is no longer on the board.',
  'not-allowed': 'You can only take down your own flyers.',
  offline: 'You seem to be offline — try again when you’re connected.',
  'not-available': 'There is no notice board in this room.',
  error: 'Something went wrong — try again.',
};

const REPORT_REASON_TEXT = {
  'own-flyer': 'You can’t report your own flyer.',
  'already-flagged': 'You already reported this flyer.',
  'not-found': 'That flyer is no longer on the board.',
  offline: 'You seem to be offline — try again when you’re connected.',
  'not-available': 'There is no notice board in this room.',
  error: 'Something went wrong — try again.',
};

// Board Strike Button v1 (`sq-board-strike-button-v1`): strike
// refusal words, mirroring STRIKE_REASON_TEXT in NotePanel.jsx
// (`sq-notes-strikes-v1.1`) — the server re-checks every one of
// these, so these are only the client-side answers before
// anything is emitted.
const STRIKE_REASON_TEXT = {
  'not-found': 'That flyer is already gone.',
  'not-allowed': 'Only a moderator can strike a flyer.',
  'own-flyer': 'You can’t strike your own flyer.',
  'rate-limited': 'Slow down a moment — try again shortly.',
  offline: 'You seem to be offline — try again when you’re connected.',
  'not-available': 'There is no notice board in this room.',
  'not-joined': 'You’re not in the room yet — try again in a moment.',
  error: 'Something went wrong — try again.',
};

export default function NoticeBoardPanel({ getState, onRemove, onReport, onStrike, isModerator, onClose }) {
  const [state, setState] = useState(() => {
    try { return getState ? getState() : null; } catch { return null; }
  });
  const [notice, setNotice] = useState('');
  const [reader, setReader] = useState(null); // flyer being read, or null
  // Board Strike Button v1 (`sq-board-strike-button-v1`): the flyer
  // id whose strike button is armed — a strike is a real
  // consequence, so the button asks twice (first tap arms it,
  // second tap strikes). An id, not a boolean, because the list
  // has many flyers (same shape as the flagged panel).
  const [confirmStrikeFlyerId, setConfirmStrikeFlyerId] = useState(null);

  useEffect(() => {
    const t = setInterval(() => {
      try {
        const next = getState ? getState() : null;
        if (next) setState(next);
      } catch {}
    }, 500);
    return () => clearInterval(t);
  }, [getState]);

  const refresh = () => {
    try {
      const next = getState ? getState() : null;
      if (next) setState(next);
    } catch {}
  };

  if (!state) return null;
  // Newest first — the freshest flyer is the one you notice.
  const flyers = [...(state.flyers || [])].sort(
    (a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0),
  );

  const runRemove = (flyer) => {
    let res = { ok: false, reason: 'error' };
    try { res = onRemove ? onRemove(flyer.id) : res; } catch { res = { ok: false, reason: 'error' }; }
    if (res && res.ok) {
      setNotice('Taking it down…');
      setReader(null);
      refresh();
      return;
    }
    setNotice(REASON_TEXT[res?.reason] || REASON_TEXT.error);
    refresh();
  };

  // Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): flag a
  // flyer for a moderator. One flag per player, never your own
  // flyer — the Report button is hidden for your own flyers and
  // turns into a "Reported ✓" label once you have reported one
  // (the `reported` flag comes from NoticeBoardSystem.getState,
  // which polls every 500ms, so the label appears as soon as the
  // server answers). Guests can report flyers too — like notes,
  // only pinning is blocked for guests, never reporting.
  const runReport = (flyer) => {
    let res = { ok: false, reason: 'error' };
    try { res = onReport ? onReport(flyer.id) : res; } catch { res = { ok: false, reason: 'error' }; }
    if (res && res.ok) {
      setNotice('Reported — a moderator will take a look.');
      refresh();
      return;
    }
    setNotice(REPORT_REASON_TEXT[res?.reason] || REPORT_REASON_TEXT.error);
    refresh();
  };

  // Board Strike Button v1 (`sq-board-strike-button-v1`): take this
  // flyer down AND strike its author — moderators only, from the
  // board itself, so a bad flyer you are reading can be struck
  // without hunting for it in the flagged list (and a flyer nobody
  // flagged yet is strikable at all). Same two-tap confirm as the
  // note read popup (`sq-notes-strikes-v1.1`): first tap arms it,
  // second tap strikes. The server removes the flyer first, so a
  // strike can never land on an already-gone flyer, and refuses
  // your own flyer.
  const runStrike = (flyer) => {
    if (!flyer) return;
    if (confirmStrikeFlyerId !== flyer.id) {
      setConfirmStrikeFlyerId(flyer.id);
      setNotice('Tap again to strike — this takes the flyer down and records a strike against its author.');
      return;
    }
    setConfirmStrikeFlyerId(null);
    let res = { ok: false, reason: 'error' };
    try { res = onStrike ? onStrike(flyer.id) : res; } catch { res = { ok: false, reason: 'error' }; }
    if (res && res.ok) {
      setNotice('Taking it down and recording the strike…');
      setReader(null);
      refresh();
      return;
    }
    setNotice(STRIKE_REASON_TEXT[res?.reason] || STRIKE_REASON_TEXT.error);
    refresh();
  };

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
          padding: 16, width: 'min(420px, calc(100vw - 24px))',
          maxHeight: 'calc(100vh - 48px)', overflowY: 'auto',
          boxShadow: '0 4px 24px rgba(0,0,0,0.4)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 'bold', fontSize: 18 }}>
            📌 Notice Board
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
        <div style={{ fontSize: 13, marginTop: 4, color: '#3d6a8a' }}>
          {state.count}/{state.max} flyers pinned · everyone in this room can read these
        </div>

        {reader ? (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontWeight: 'bold', fontSize: 15 }}>
              📄 {reader.title}
            </div>
            <div style={{ fontSize: 12.5, color: '#3d6a8a', marginTop: 2 }}>
              Pinned by {reader.addedByName || 'Someone'}
            </div>
            <div style={{
              marginTop: 8, padding: 12, borderRadius: 8, background: '#fffdf5',
              border: '1px solid #e2b46c', fontSize: 14, lineHeight: 1.5,
              whiteSpace: 'pre-line', color: '#3d2c14',
            }}>
              {reader.text}
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
              <button
                onClick={() => setReader(null)}
                style={btnStyle}
              >
                ← Back to the board
              </button>
              {(String(reader.addedBy) === String(state.myUserId) || isModerator) && (
                <button
                  onClick={() => runRemove(reader)}
                  style={{ ...btnStyle, background: 'transparent', color: '#92400e', border: '1px solid #92400e' }}
                >
                  Take down
                </button>
              )}
              {/* Board Strike Button v1 (`sq-board-strike-button-v1`):
                  strike from the board itself — moderators only,
                  never your own flyer (the server refuses that
                  anyway). Two taps: first arms it ("Strike them?"),
                  second strikes. */}
              {isModerator && String(reader.addedBy) !== String(state.myUserId) && (
                <button
                  onClick={() => runStrike(reader)}
                  style={{
                    ...btnStyle,
                    background: confirmStrikeFlyerId === reader.id ? '#92400e' : 'transparent',
                    color: confirmStrikeFlyerId === reader.id ? '#fff' : '#92400e',
                    border: '1px solid #92400e',
                  }}
                >
                  {confirmStrikeFlyerId === reader.id ? 'Strike them?' : 'Take down + strike'}
                </button>
              )}
              {/* Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`):
                  flag a flyer for a moderator — not your own, and
                  once you have reported it the button becomes a
                  "Reported ✓" label. */}
              {String(reader.addedBy) !== String(state.myUserId) && (
                reader.reported ? (
                  <span style={{ fontSize: 13, color: '#64748b', alignSelf: 'center' }}>🚩 Reported ✓</span>
                ) : (
                  <button
                    onClick={() => runReport(reader)}
                    style={{ ...btnStyle, background: 'transparent', color: '#b91c1c', border: '1px solid #b91c1c' }}
                  >
                    🚩 Report
                  </button>
                )
              )}
            </div>
            {/* Board Strike Button v1 (`sq-board-strike-button-v1`):
                the notice also shows in the reader view — a strike
                refusal from here would otherwise be invisible (the
                list branch below is the only place it rendered). */}
            {notice && (
              <div style={{ fontSize: 13, marginTop: 10, color: '#92400e' }}>{notice}</div>
            )}
          </div>
        ) : (
          <>
            {flyers.length === 0 ? (
              <div style={{ fontSize: 13, color: '#3d6a8a', marginTop: 12 }}>
                Nothing pinned yet. Make a flyer from your pocket (5 coins)
                and pin it here — everyone who walks in here will see it.
              </div>
            ) : (
              <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {flyers.map((flyer) => {
                  const isMine = String(flyer.addedBy) === String(state.myUserId);
                  return (
                    <div
                      key={flyer.id}
                      style={{
                        border: '1px solid #e2b46c', borderRadius: 8, padding: '10px 12px',
                        background: '#fffdf5',
                      }}
                    >
                      <div style={{ fontWeight: 'bold', fontSize: 14 }}>
                        📄 {flyer.title}
                      </div>
                      <div style={{ fontSize: 12.5, color: '#3d6a8a', marginTop: 2 }}>
                        Pinned by {flyer.addedByName || 'Someone'}
                        {isMine ? ' · yours' : ''}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        <button
                          onClick={() => setReader(flyer)}
                          style={btnStyle}
                        >
                          Read
                        </button>
                        {(isMine || isModerator) && (
                          <button
                            onClick={() => runRemove(flyer)}
                            style={{ ...btnStyle, background: 'transparent', color: '#92400e', border: '1px solid #92400e' }}
                          >
                            Take down
                          </button>
                        )}
                        {/* Board Strike Button v1 (`sq-board-strike-button-v1`):
                            strike from the board itself — moderators
                            only, never your own flyer. Two taps:
                            first arms it ("Strike them?"), second
                            strikes. */}
                        {isModerator && !isMine && (
                          <button
                            onClick={() => runStrike(flyer)}
                            style={{
                              ...btnStyle,
                              background: confirmStrikeFlyerId === flyer.id ? '#92400e' : 'transparent',
                              color: confirmStrikeFlyerId === flyer.id ? '#fff' : '#92400e',
                              border: '1px solid #92400e',
                            }}
                          >
                            {confirmStrikeFlyerId === flyer.id ? 'Strike them?' : 'Take down + strike'}
                          </button>
                        )}
                        {/* Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`):
                            flag a flyer for a moderator — not your
                            own, and once you have reported it the
                            button becomes a "Reported ✓" label. */}
                        {!isMine && (
                          flyer.reported ? (
                            <span style={{ fontSize: 13, color: '#64748b', alignSelf: 'center' }}>🚩 Reported ✓</span>
                          ) : (
                            <button
                              onClick={() => runReport(flyer)}
                              style={{ ...btnStyle, background: 'transparent', color: '#b91c1c', border: '1px solid #b91c1c' }}
                            >
                              🚩 Report
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {notice && (
              <div style={{ fontSize: 13, marginTop: 10, color: '#92400e' }}>{notice}</div>
            )}

            <div style={{ fontSize: 12, marginTop: 12, color: '#64748b' }}>
              Tip: flyers live in your pocket first — make one there, then
              pin it to the board from the flyer itself. Taking down your
              own flyer puts it back in your pocket if there’s room.
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const btnStyle = {
  background: '#1a4971', color: '#fff', border: 'none', borderRadius: 6,
  padding: '6px 12px', cursor: 'pointer', fontSize: 13,
};
