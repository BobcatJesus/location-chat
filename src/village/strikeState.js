// strikeState.js — Notes Strike System v1
// (`sq-notes-strikes-v1`).
//
// Graduated strikes for pick-up notes, moderator-decided, NEVER
// automatic. Auto-hide (3 flags) hides a note but does NOT strike
// its author — a moderator reviews the flagged note and decides
// whether it earns a strike. That keeps three people from ganging
// up to strike someone over a harmless note.
//
// Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): the SAME
// strike pool now covers bulletin-board flyers too — one shared
// strike count, one shared mute. A strike for a bad flyer counts
// exactly like a strike for a bad note, and a mute stops the
// player from BOTH leaving notes AND pinning flyers. The wording
// names both everywhere a mute is described, so a player struck
// for a flyer is never told only about notes (and vice versa).
// The `kind` parameter ('note' | 'flyer') picks which content a
// message names; it defaults to 'note', so every existing notes
// call site is unchanged apart from the mute line now naming
// both.
//
//   Strike 1: the note/flyer is removed + the player gets a warning.
//     No mute.
//   Strike 2: the player cannot leave notes or pin flyers for 24 hours.
//   Strike 3: the player cannot leave notes or pin flyers for 7 days.
// Strikes expire 30 days after they are issued; expired strikes
// do not count. The mute is POSTING ONLY — the player can
// still play, chat, and do quests. It targets the tools they
// abused.
//
// NUMBERS THE USER DID NOT DECIDE (picked here, documented):
//   - STRIKE_EXPIRE_MS = 30 days: a strike stops counting a
//     month after it was issued, so one bad note does not follow
//     someone forever.
//   - STRIKE_MUTE_2_MS = 24h, STRIKE_MUTE_3_MS = 7 days: the
//     mute runs from the LATEST strike, so each new strike while
//     at 2+ extends it.
//   - The mute window can run out while the strikes are still
//     active (e.g. 2 strikes, latest 2 days ago): the player can
//     write notes again, but both strikes still count toward the
//     next one until they expire.
//
// GUEST LIMITATION (honest, do not work around it): strikes key
// on authorId — the same id stored on each note. For a signed-in
// player that is their email (stable, so a strike sticks). For a
// guest it is their socket id, which changes on reconnect, so a
// guest can dodge a strike by leaving and coming back. Removal
// and the Perspective content check are still the main levers
// for guests. There is NO IP-based banning in this kit.
//
// Pure logic, no Phaser and no Node APIs, so BOTH sides import
// it: the server (socket.js — strike decisions and the note_drop
// mute enforcement) and the client (NoteSystem — the write-form
// mute display and the client-side drop gate; the server still
// enforces it).

export const STRIKE_MARKER = 'sq-notes-strikes-v1';
// 30 days. A strike stops counting a month after it was issued.
export const STRIKE_EXPIRE_MS = 30 * 24 * 60 * 60 * 1000;
// 24 hours. The 2nd-strike mute.
export const STRIKE_MUTE_2_MS = 24 * 60 * 60 * 1000;
// 7 days. The 3rd-strike mute (and every strike after that).
export const STRIKE_MUTE_3_MS = 7 * 24 * 60 * 60 * 1000;

/** A strike: { playerId, noteId?, struckBy, struckAt, expiresAt }.
 * `playerId` is the struck player's authorId (their email, or
 * their socket id for a guest — see the guest limitation above).
 * `noteId` is the note that earned it (for audit; null when the
 * strike was recorded without a note). A flyer strike carries
 * the flyer id here instead — the column is an audit id, and the
 * shared pool does not distinguish which content earned the
 * strike. `struckBy` is the moderator's id. Times are ms since
 * epoch; `expiresAt` is derived (struckAt + STRIKE_EXPIRE_MS)
 * when it is missing. */
export function cleanStrike(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const playerId = String(r.playerId || '').trim();
  const struckAt = Number(new Date(r.struckAt ?? 0));
  if (!playerId || !Number.isFinite(struckAt) || struckAt <= 0) return null;
  const expiresRaw = r.expiresAt === null || r.expiresAt === undefined
    ? struckAt + STRIKE_EXPIRE_MS
    : Number(new Date(r.expiresAt));
  return {
    playerId,
    noteId: r.noteId ? String(r.noteId) : null,
    struckBy: String(r.struckBy || ''),
    struckAt,
    expiresAt: Number.isFinite(expiresRaw) ? expiresRaw : struckAt + STRIKE_EXPIRE_MS,
  };
}

/** The strikes that still count: expiresAt in the future, oldest
 * first. Malformed entries are dropped. */
export function activeStrikes(strikes, now = Date.now()) {
  const t = Number(now) || Date.now();
  const list = Array.isArray(strikes) ? strikes : [];
  return list
    .map((s) => cleanStrike(s))
    .filter((s) => s && s.expiresAt > t)
    .sort((a, b) => a.struckAt - b.struckAt);
}

/**
 * Is this player muted from posting right now?
 * Returns { muted, mutedUntil, activeCount }.
 *   0–1 active strikes: not muted (1 strike is warning-only).
 *   2+ active strikes: muted until the LATEST strike's struckAt
 *     + 24h (2 strikes) or + 7 days (3+ strikes). `muted` is
 *     false once that window has passed, even though the strikes
 *     still count until they expire — so a player whose mute ran
 *     out can post again, but their next strike lands harder.
 * `mutedUntil` is 0 when there is no mute window at all.
 * Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): the
 * mute is SHARED — it stops the player from BOTH leaving notes
 * AND pinning flyers. The name stays computeNoteMute (every
 * call site uses it) but the mute it computes now covers both.
 */
export function computeNoteMute(strikes, now = Date.now()) {
  const t = Number(now) || Date.now();
  const active = activeStrikes(strikes, t);
  const activeCount = active.length;
  if (activeCount < 2) return { muted: false, mutedUntil: 0, activeCount };
  const latest = active[activeCount - 1];
  const windowMs = activeCount >= 3 ? STRIKE_MUTE_3_MS : STRIKE_MUTE_2_MS;
  const mutedUntil = latest.struckAt + windowMs;
  return { muted: mutedUntil > t, mutedUntil, activeCount };
}

/** Plain-words wait for a mutedUntil ("in ~30 minutes",
 * "in ~5 hours", "in ~3 days"). Relative only — no raw
 * timestamp, no timezone-dependent date formatting, so the
 * wording is the same on every device and in every test. */
export function muteUntilLabel(mutedUntil, now = Date.now()) {
  const ms = Number(mutedUntil) - (Number(now) || Date.now());
  if (!Number.isFinite(ms) || ms <= 0) return 'already over';
  if (ms < 60 * 60 * 1000) return `in ~${Math.max(1, Math.round(ms / 60000))} minutes`;
  if (ms < 48 * 60 * 60 * 1000) return `in ~${Math.round(ms / 3600000)} hours`;
  return `in ~${Math.round(ms / 86400000)} days`;
}

/** The exact words a muted player sees when they try to post
 * (server sends this verbatim in the note_drop_result /
 * board_pin_result, so the client never hardcodes its own
 * copy). Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`):
 * the mute is SHARED, so the refusal names BOTH notes and
 * flyers — "something you posted" because the mute could have
 * come from either. `kind` picks the surface: 'note' (📝, the
 * default — the notes form and drop gate) or 'flyer' (📌, the
 * board pin refusal). */
export function mutedRefusalMessage(mutedUntil, now = Date.now(), kind = 'note') {
  const label = muteUntilLabel(mutedUntil, now);
  if (kind === 'flyer') {
    return `📌 You can't pin flyers or leave notes right now — something you posted was removed for breaking the rules. Try again ${label}.`;
  }
  return `📝 You can't leave notes or pin flyers right now — something you posted was removed for breaking the rules. Try again ${label}.`;
}

/**
 * The exact words a struck player sees (server sends this
 * verbatim in the note_strike_notice, so the client never
 * hardcodes its own copy). Strike 1 is a warning with no mute;
 * strike 2 names the 24h mute; strike 3+ names the 7-day mute.
 * Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): `kind`
 * picks which content the message names — 'note' (default) or
 * 'flyer'. Either way the MUTE line names both notes and
 * flyers, because the mute covers both. The note strike-1
 * warning keeps its old wording; the flyer strike-1 warning
 * mirrors it.
 */
export function strikeNoticeMessage({ strikeCount, muted, mutedUntil, kind = 'note' } = {}, now = Date.now()) {
  const n = Number(strikeCount) || 1;
  const removed = kind === 'flyer' ? 'one of your flyers' : 'one of your notes';
  if (n <= 1) {
    if (kind === 'flyer') {
      return '⚠️ A moderator removed one of your flyers for breaking the rules. That’s strike 1 — a warning. Another strike could stop you leaving notes or pinning flyers for a while.';
    }
    return '⚠️ A moderator removed one of your notes for breaking the rules. That’s strike 1 — a warning. Another strike could stop you leaving notes for a while.';
  }
  const days = n >= 3 ? '7 days' : '24 hours';
  const when = muted && Number(mutedUntil) > 0
    ? ` Try again ${muteUntilLabel(mutedUntil, now)}.`
    : '';
  return `⚠️ A moderator removed ${removed} for breaking the rules. That’s strike ${n} — you can’t leave notes or pin flyers for ${days}.${when}`;
}

/**
 * My Strikes Display v1 (`sq-my-strikes-display-v1`): the line
 * the write form shows for MY OWN active strike count, from the
 * same get_my_note_status answer the mute comes from — so a
 * warning stays visible after the strike toast fades, and a
 * player struck while offline sees it here too. Returns '' when
 * there is nothing to show (no strikes). The panel calls this
 * with noteStatus; the wording lives here, never in the panel.
 *   Not muted, 1 strike: a warning mirroring the strike-1 toast.
 *   Not muted, 2+ strikes: the mute has run out but the strikes
 *     are still active — name the 7-day mute the next strike
 *     would bring.
 *   Muted: the muted line with the count and the wait. (The
 *     apostrophe is the curly one, matching the panel's existing
 *     muted line byte-for-byte apart from the added count.)
 * Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): the
 * mute is SHARED, so this line — shown in the notes write form
 * AND on the flyer pin action — names BOTH notes and flyers.
 * One line, one wording, both surfaces.
 */
export function myStrikesLine(input = {}, now = Date.now()) {
  const { activeCount, muted, mutedUntil } = input || {};
  const n = Math.floor(Number(activeCount) || 0);
  const t = Number(now) || Date.now();
  const stillMuted = Boolean(muted) && Number(mutedUntil) > t;
  if (stillMuted) {
    const wait = muteUntilLabel(mutedUntil, t);
    if (n >= 1) {
      return `🚫 You have ${n} ${n === 1 ? 'strike' : 'strikes'} — you can’t leave notes or pin flyers right now — something you posted was removed for breaking the rules. Try again ${wait}.`;
    }
    return `🚫 You can’t leave notes or pin flyers right now — something you posted was removed for breaking the rules. Try again ${wait}.`;
  }
  if (n <= 0) return '';
  if (n === 1) {
    return '⚠️ You have 1 strike — a warning. Another strike could stop you leaving notes or pinning flyers for a while.';
  }
  return `⚠️ You have ${n} strikes. Another strike would stop you leaving notes or pinning flyers for 7 days.`;
}

/** The exact words a player sees when a moderator clears their
 * strikes (server sends this verbatim in the note_strike_notice,
 * so the client never hardcodes its own copy).
 * Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): the
 * clear lifts the SHARED mute, so it names both notes and
 * flyers. */
export const STRIKES_CLEARED_MESSAGE = '✅ Your strikes were cleared — you can leave notes and pin flyers again.';
