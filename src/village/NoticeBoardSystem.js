// NoticeBoardSystem.js — the in-room side of the Notice Board
// (`sq-notice-board-v1`, boards in every location,
// `sq-notice-board-everywhere-v1`).
//
// Owned by VillageScene, same shape as PuzzleQuest / ItemsSystem:
// constructed in create(), refreshed on floor switches, destroyed in
// shutdown(). Every room has a board — not just Agora.
//
// THE BOARD: hangs by the room's entrance (Agora's south wall just
// west of the door, Lola's south wall, the Library ground floor, a
// corkboard on a post by the park entry, or a synthetic spot near
// the entrance in any other room — see noticeBoardPlacement.js and
// RoomLayout's fallback). Everyone walks past it coming in. Walk up
// and press E, or click the board itself, to open it
// (NoticeBoardPanel.jsx): a list of the flyers pinned here, newest
// first; click one to read it. The board is SERVER state
// (server/socket.js, in-memory per room like the puzzle): pinning,
// reading and removing go through the socket, and every player in
// the room sees the same board. Each room's board is separate —
// flyers pinned in Agora show only in Agora.
//
// PINNING (from the inventory — a flyer's "Pin to notice board"
// button): the flyer leaves the pocket ONLY when the server
// confirms the pin. The client generates the flyer id, emits
// `board_pin`, and keeps a pending pin; when the `board_state`
// broadcast shows that id, ItemsSystem drops the flyer from the
// pocket (the slot frees up) and toasts. If the pin never lands
// (offline, rate-limited), the flyer simply stays in the pocket —
// nothing is ever lost by pinning.
//
// REMOVING: your own flyer, or any flyer if you are a moderator
// (the panel shows the button; the server re-validates). When the
// broadcast confirms YOUR take-down, the flyer comes back to your
// pocket if there is room — otherwise it is discarded and the panel
// says so. A moderator taking down someone else's flyer discards
// it; it never goes back to its owner.

import {
  NOTICE_BOARD_MARKER,
  NOTICE_BOARD_EVERYWHERE_MARKER,
  NOTICE_BOARD_MAX_FLYERS,
  GUEST_BOARD_MESSAGE,
  createNoticeBoardState,
  parseNoticeBoardState,
} from './noticeBoardState.js';
import { isGuestProfile } from './noteState.js';
// Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): the
// shared mute — a strike for a bad note or a bad flyer mutes the
// player from BOTH, so the client pin gate reads the same mute
// state the notes drop gate reads (NoteSystem._myNoteStatus,
// via getMyNoteStatus). The server still enforces it.
import { mutedRefusalMessage } from './strikeState.js';

// How close you must stand to read the board (E key) or click it.
const BOARD_OPEN_RANGE = 170; // px, same as the bartender's talk range

export class NoticeBoardSystem {
  constructor(scene) {
    this.scene = scene;
    // sq-notice-board-everywhere-v1 — marker for the everywhere landing check.
    this.marker = NOTICE_BOARD_EVERYWHERE_MARKER;
    this.v1Marker = NOTICE_BOARD_MARKER;
    this.state = createNoticeBoardState();
    this._board = null; // { x, y, w, h } of the board, from the layout
    this._pendingPin = null; // { id, itemId } awaiting the board_state that confirms it
    this._pendingRemoval = null; // { flyerId, flyer } awaiting the broadcast that confirms it
    // Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): ids
    // this profile has reported (one flag per player — the server
    // re-checks, this just keeps the button honest), and the last
    // moderator-only flagged-flyers lists fetched (this room, and
    // all rooms — same shape as NoteSystem's flagged lists).
    this._reportedIds = new Set();
    this._flaggedFlyers = []; // moderator-only review list for this room
    this._flaggedFlyersRoomId = '';
    this._flaggedFlyersAll = []; // moderator-only review list, all rooms
    this._flaggedFlyersScope = 'all';
  }

  // Every room has a board (boards in every location) — the only
  // requirement is being in a room at all.
  get enabled() {
    return Boolean(this.scene?.roomId);
  }

  /** Plain-data state for the board panel (polls this ~2x/sec).
   * `reported` is per-flyer, computed client-side from the ids
   * this profile reported (the server re-checks one flag per
   * player; this just keeps the Report button honest). */
  getState() {
    return {
      flyers: (this.state.flyers || []).map((f) => ({
        ...f,
        reported: this._reportedIds.has(String(f.id)),
      })),
      count: (this.state.flyers || []).length,
      max: NOTICE_BOARD_MAX_FLYERS,
      myUserId: this.scene?.userId || this.scene?.socket?.id || '__local__',
      roomId: this.scene?.roomId || '',
    };
  }

  /** (Re)build the board position and ask the server for its state. */
  refresh() {
    this._resolveBoard();
    this._requestState();
  }

  _requestState() {
    try {
      if (this.scene?.socket?.connected) {
        this.scene.socket.emit('get_board', { roomId: this.scene.roomId });
      }
    } catch {}
  }

  /** Apply the server's canonical board state. Also settles the
   * pending pin / removal: a pin is confirmed when the broadcast
   * shows our id (the flyer leaves the pocket then), and a
   * take-down is confirmed when the flyer is gone (it comes back
   * to the pocket if there is room, otherwise it is discarded). */
  applyState(payload = {}) {
    const next = parseNoticeBoardState(payload);
    this.state = next;
    if (this._pendingPin) {
      const confirmed = next.flyers.some((f) => f.id === this._pendingPin.id);
      if (confirmed) {
        const { itemId } = this._pendingPin;
        this._pendingPin = null;
        try { this.scene?.itemsSystem?.confirmPinnedFlyer?.(itemId); } catch {}
        try { this.scene?.onSystemNotice?.('📌 Pinned to the notice board!'); } catch {}
      }
    }
    if (this._pendingRemoval) {
      const stillThere = next.flyers.some((f) => f.id === this._pendingRemoval.flyerId);
      if (!stillThere) {
        const { flyer } = this._pendingRemoval;
        this._pendingRemoval = null;
        try {
          const res = this.scene?.itemsSystem?.returnFlyerToPocket?.(flyer);
          if (res && res.ok) {
            this.scene?.onSystemNotice?.('📄 Flyer taken down — back in your pocket.');
          } else {
            this.scene?.onSystemNotice?.('📄 Flyer taken down — but your pocket was full, so it was discarded.');
          }
        } catch {}
      }
    }
  }

  // ---- pinning (from the inventory) --------------------------------------

  /** Pin a flyer from the pocket to the board. The flyer stays in
   * the pocket until the server confirms (see applyState) — if the
   * pin never lands, nothing is lost. Returns { ok, pending?, reason? }. */
  pinFlyer(title, text, itemId) {
    if (!this.enabled) return { ok: false, reason: 'not-available' };
    // Notice Board Guest Pin Block v1 (`sq-board-guest-pin-block-v1`):
    // guests can READ the board but cannot pin a flyer to it. This
    // is the client-side check only (the pocket hides the pin
    // button from guests too); the server re-checks in board_pin
    // and refuses with the same words, so a bad client cannot pin
    // anyway. Checked first, before the empty-flyer and offline
    // gates, so a guest never starts a pending pin and never loses
    // the flyer. The source of truth is the scene's profile (see
    // isGuestProfile in noteState.js).
    if (isGuestProfile(this.scene?.profile)) {
      try { this.scene?.onSystemNotice?.(GUEST_BOARD_MESSAGE); } catch {}
      return { ok: false, reason: 'guest' };
    }
    // Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): the
    // SHARED mute gate — a muted player cannot pin flyers. This
    // is the client-side check only (the pocket hides the pin
    // button from muted players too); the server re-checks in
    // board_pin and refuses with the same words, so a bad client
    // cannot pin anyway. The mute state is the notes system's
    // (getMyNoteStatus) — one shared status, one shared mute.
    // Checked before anything is emitted, so a muted player
    // never starts a pending pin and never loses the flyer.
    try {
      const status = this.scene?.noteSystem?.getMyNoteStatus?.();
      if (status && status.muted && Number(status.mutedUntil) > Date.now()) {
        try { this.scene?.onSystemNotice?.(mutedRefusalMessage(status.mutedUntil, Date.now(), 'flyer')); } catch {}
        return { ok: false, reason: 'muted' };
      }
    } catch {}
    if (!this.scene?.socket?.connected) return { ok: false, reason: 'offline' };
    const cleanTitle = String(title || '').trim().slice(0, 60);
    const cleanText = String(text || '').trim().slice(0, 200);
    if (!cleanTitle || !cleanText) return { ok: false, reason: 'empty-flyer' };
    const id = `board-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    this._pendingPin = { id, itemId };
    try {
      this.scene.socket.emit('board_pin', {
        roomId: this.scene.roomId, id, title: cleanTitle, text: cleanText,
      });
    } catch {
      this._pendingPin = null;
      return { ok: false, reason: 'error' };
    }
    return { ok: true, pending: true, id };
  }

  /** The server answered a pin (board_pin_result). ok:true needs
   * nothing — the board_state broadcast confirms the pin (see
   * applyState). ok:false clears the pending pin and shows the
   * server's message. A refusal for a different pin id is ignored
   * (it belongs to another attempt). The guest refusal travels
   * here: the server sends the exact words in the payload's
   * `message`, so this falls back to the shared constant only
   * when the message is missing. */
  onPinResult(payload = {}) {
    if (!payload || payload.ok) return;
    if (!this._pendingPin) return;
    if (payload.id && String(payload.id) !== String(this._pendingPin.id)) return;
    this._pendingPin = null;
    // The server sends the exact words in the payload's `message`,
    // so the fallback below only matters when the message is
    // missing — and then only a guest refusal gets the guest words,
    // and a muted refusal gets the shared muted words (with the
    // real mutedUntil when the server sent it).
    const msg = String(payload.message || '')
      || (payload.reason === 'guest'
        ? GUEST_BOARD_MESSAGE
        : payload.reason === 'muted'
          ? mutedRefusalMessage(payload.mutedUntil, Date.now(), 'flyer')
          : '📌 The room didn\u2019t take that — try again.');
    try { this.scene?.onSystemNotice?.(msg); } catch {}
  }

  // ---- reporting + moderator review (`sq-flyer-report-strike-v1`) --------

  /** Report a flyer (NoticeBoardPanel's "🚩 Report"). One flag per
   * player, and never your own flyer — both are refused here so
   * the button stays honest, and the server re-checks either
   * way. Guests CAN report flyers (like notes): only pinning is
   * blocked for guests, never reporting. Returns
   * { ok, pending?, reason? }. */
  reportFlyer(flyerId) {
    if (!this.enabled) return { ok: false, reason: 'not-available' };
    const flyer = (this.state.flyers || []).find((f) => f.id === String(flyerId));
    if (!flyer) return { ok: false, reason: 'not-found' };
    const myUserId = this.scene?.userId || this.scene?.socket?.id || '__local__';
    if (String(flyer.addedBy) === String(myUserId)) return { ok: false, reason: 'own-flyer' };
    if (this._reportedIds.has(String(flyer.id))) return { ok: false, reason: 'already-flagged' };
    if (!this.scene?.socket?.connected) return { ok: false, reason: 'offline' };
    if (this.scene?.isRoomJoined?.() === false) return { ok: false, reason: 'not-joined' };
    try {
      this.scene.socket.emit('board_report', { roomId: this.scene.roomId, flyerId: flyer.id });
    } catch {
      return { ok: false, reason: 'error' };
    }
    return { ok: true, pending: true };
  }

  /** The server answered a report. ok → it is flagged (and the
   * flyer may have just auto-hidden — the broadcast carries the
   * board without it). fail says why. */
  onReportResult(payload = {}) {
    const flyerId = String(payload.flyerId || '');
    if (!flyerId) return;
    if (!payload.ok) {
      const reason = String(payload.reason || '');
      try {
        this.scene?.onSystemNotice?.(reason === 'own-flyer'
          ? '🚩 You can’t report your own flyer.'
          : reason === 'already-flagged'
            ? '🚩 You already reported this flyer.'
            : reason === 'not-found'
              ? '🚩 That flyer is already gone.'
              : '🚩 The report didn’t go through — try again.');
      } catch {}
      return;
    }
    this._reportedIds.add(flyerId);
    try {
      this.scene?.onSystemNotice?.(payload.hidden
        ? '🚩 Reported — enough flags hid this flyer until a moderator looks at it.'
        : '🚩 Reported — a moderator will take a look.');
    } catch {}
  }

  /** Ask the server for flagged/hidden flyers (moderator-only).
   * The scope decides which list: 'all' (the default) asks for
   * every flagged flyer in every room this moderator can manage
   * (`board_flagged_list_all`); 'room' asks for this room only
   * (`board_flagged_list`). The answer lands in
   * onFlaggedFlyersListAllResult / onFlaggedFlyersListResult and
   * is read by getFlaggedFlyersState (the review panel polls it).
   * A non-moderator's request is refused by the server. */
  requestFlaggedFlyers(scope) {
    if (scope === 'all' || scope === 'room') this._flaggedFlyersScope = scope;
    if (!this.enabled) return { ok: false, reason: 'not-available' };
    if (!this.scene?.socket?.connected) return { ok: false, reason: 'offline' };
    try {
      if (this._flaggedFlyersScope === 'all') {
        this.scene.socket.emit('board_flagged_list_all', {});
      } else {
        this.scene.socket.emit('board_flagged_list', { roomId: this.scene.roomId });
      }
    } catch {
      return { ok: false, reason: 'error' };
    }
    return { ok: true, pending: true };
  }

  /** The server answered an all-rooms flagged-flyers request. The
   * list is moderator-only data (it carries author ids and room
   * names) and is kept here, never merged into the board state. */
  onFlaggedFlyersListAllResult(payload = {}) {
    if (!payload.ok) {
      this._flaggedFlyersAll = [];
      return;
    }
    this._flaggedFlyersAll = Array.isArray(payload.flyers) ? payload.flyers : [];
  }

  /** The server answered a flagged-flyers request. The list is
   * moderator-only data (it carries author ids) and is kept
   * here, never merged into the board state. */
  onFlaggedFlyersListResult(payload = {}) {
    if (!payload.ok) {
      this._flaggedFlyers = [];
      return;
    }
    this._flaggedFlyers = Array.isArray(payload.flyers) ? payload.flyers : [];
    this._flaggedFlyersRoomId = String(payload.roomId || this.scene.roomId || '');
  }

  /** Plain-data state for the moderator review panel (polls this
   * while open). Each entry carries the title, text, the room,
   * the flag count, and the author id — moderators only, by
   * construction: only a moderator can open the panel, and only
   * the server's moderator-gated answer ever fills this list. In
   * 'all' scope every entry also carries roomId + roomName; in
   * 'room' scope the list is this room only. */
  getFlaggedFlyersState() {
    if (this._flaggedFlyersScope === 'all') {
      return {
        flyers: this._flaggedFlyersAll.map((f) => ({ ...f })),
        count: this._flaggedFlyersAll.length,
        roomId: '',
        roomName: '',
        scope: 'all',
        currentRoomId: this.scene?.roomId || '',
      };
    }
    return {
      flyers: this._flaggedFlyers.map((f) => ({ ...f })),
      count: this._flaggedFlyers.length,
      roomId: this._flaggedFlyersRoomId,
      roomName: this.scene?.roomId || '',
      scope: 'room',
      currentRoomId: this.scene?.roomId || '',
    };
  }

  /** Restore a flagged/hidden flyer (moderator-only, from the
   * review panel). Its flags are cleared and it is back on the
   * board; the broadcast confirms it. Returns { ok, pending?,
   * reason? }. `roomId` is optional: omitted, it is this room;
   * the global review panel passes the FLYER's roomId, so a
   * moderator can restore a flyer in a room he is not standing
   * in. */
  restoreFlaggedFlyer(flyerId, roomId) {
    if (!this.enabled) return { ok: false, reason: 'not-available' };
    if (!this.scene?.socket?.connected) return { ok: false, reason: 'offline' };
    if (this.scene?.isRoomJoined?.() === false) return { ok: false, reason: 'not-joined' };
    try {
      this.scene.socket.emit('board_restore', { roomId: String(roomId || this.scene.roomId || ''), flyerId: String(flyerId) });
    } catch {
      return { ok: false, reason: 'error' };
    }
    return { ok: true, pending: true };
  }

  /** The server answered a restore. ok → the flyer is back on
   * the board (the broadcast confirms it) and the review list is
   * re-requested so the row disappears at once. */
  onRestoreFlyerResult(payload = {}) {
    const flyerId = String(payload.flyerId || '');
    if (!flyerId) return;
    if (!payload.ok) {
      try {
        this.scene?.onSystemNotice?.(payload.reason === 'not-allowed'
          ? '🚩 Only a moderator can restore a flyer.'
          : '🚩 That flyer is already gone.');
      } catch {}
      return;
    }
    try { this.scene?.onSystemNotice?.('🚩 Flyer restored — it’s back on the board.'); } catch {}
    this.requestFlaggedFlyers();
  }

  /** Take a flagged flyer down AND strike its author
   * (moderator-only, from the review panel). The server removes
   * the flyer first — a strike can never be recorded against a
   * flyer that is already gone — then records the strike in the
   * SHARED pool and tells the struck player if they are online.
   * Returns { ok, pending?, reason? }. `roomId` is optional:
   * omitted, it is this room; the global review panel passes
   * the FLYER's roomId, so a moderator can strike a flyer in a
   * room he is not standing in. */
  strikeFlyer(flyerId, roomId) {
    if (!this.enabled) return { ok: false, reason: 'not-available' };
    if (!this.scene?.socket?.connected) return { ok: false, reason: 'offline' };
    if (this.scene?.isRoomJoined?.() === false) return { ok: false, reason: 'not-joined' };
    try {
      this.scene.socket.emit('board_strike', { roomId: String(roomId || this.scene.roomId || ''), flyerId: String(flyerId) });
    } catch {
      return { ok: false, reason: 'error' };
    }
    return { ok: true, pending: true };
  }

  /** The server answered a strike. ok → the flyer is gone (the
   * broadcast confirms it), the strike is recorded in the shared
   * pool, and the review list is re-requested so the row
   * disappears at once and the author's new strike count shows
   * on their other rows. */
  onStrikeFlyerResult(payload = {}) {
    const flyerId = String(payload.flyerId || '');
    if (!flyerId) return;
    if (!payload.ok) {
      try {
        this.scene?.onSystemNotice?.(payload.reason === 'not-allowed'
          ? '🚩 Only a moderator can strike a flyer.'
          : payload.reason === 'own-flyer'
            ? '🚩 You can’t strike your own flyer.'
            : '🚩 That flyer is already gone.');
      } catch {}
      return;
    }
    const n = Number(payload.strikeCount) || 1;
    try {
      this.scene?.onSystemNotice?.(payload.muted
        ? `🚩 Flyer taken down, strike ${n} recorded — they can’t leave notes or pin flyers for ${n >= 3 ? '7 days' : '24 hours'}.`
        : `🚩 Flyer taken down, strike ${n} recorded — a warning, no mute yet.`);
    } catch {}
    this.requestFlaggedFlyers();
  }

  /** The server told me (a moderator) a flyer was reported — the
   * 1st flag, or the flyer just auto-hid at 3 flags. The exact
   * words travel in the payload's `message` — the server owns
   * the wording, so the client never hardcodes its own copy.
   * Shown as a system notice. The toast names the room, so a
   * moderator standing in another room knows where to go. */
  onFlaggedFlyerNotice(payload = {}) {
    const msg = String(payload.message || '');
    if (msg) {
      try { this.scene?.onSystemNotice?.(msg); } catch {}
    }
  }

  // ---- removing ------------------------------------------------------------

  /** Take a flyer down. Own flyers come back to the pocket (see
   * applyState); a moderator taking down someone else's flyer
   * discards it. The server re-validates ownership / moderator
   * status, so a bad client cannot remove what is not theirs.
   * `roomId` is optional: omitted, it is this room (the board
   * panel); the global review panel passes the FLYER's roomId,
   * so a moderator can take a flyer down in a room he is not
   * standing in — the server's moderator-anywhere gate allows
   * that. A cross-room take-down sets no pending removal (there
   * is no local flyer to return, and a moderator removal
   * discards it); the board_remove_result answer confirms it
   * instead (see onRemoveResult). */
  removeFlyer(flyerId, roomId) {
    if (!this.enabled) return { ok: false, reason: 'not-available' };
    if (!this.scene?.socket?.connected) return { ok: false, reason: 'offline' };
    const targetRoomId = String(roomId || this.scene.roomId || '');
    const crossRoom = Boolean(roomId) && targetRoomId !== String(this.scene.roomId || '');
    if (!crossRoom) {
      const flyer = (this.state.flyers || []).find((f) => f.id === String(flyerId));
      if (!flyer) return { ok: false, reason: 'not-found' };
      const myUserId = this.scene?.userId || this.scene?.socket?.id || '__local__';
      const isMine = String(flyer.addedBy) === String(myUserId);
      // Only the owner's take-down returns the flyer to a pocket.
      if (isMine) this._pendingRemoval = { flyerId: flyer.id, flyer: { ...flyer } };
    }
    try {
      this.scene.socket.emit('board_remove', { roomId: targetRoomId, flyerId: String(flyerId) });
    } catch {
      this._pendingRemoval = null;
      return { ok: false, reason: 'error' };
    }
    return { ok: true, pending: true };
  }

  /** The server answered a removal. ok is confirmed by the
   * broadcast for a same-room take-down (the flyer is gone from
   * the board, and the pending removal returns it to the pocket
   * when it was mine). A cross-room take-down has no broadcast
   * here — the broadcast goes to the flyer's room, not mine —
   * so an ok answer re-requests the flagged-flyers list and the
   * row disappears at once in the open review panel. */
  onRemoveResult(payload = {}) {
    const flyerId = String(payload.flyerId || '');
    if (!flyerId) return;
    if (!payload.ok) {
      try {
        this.scene?.onSystemNotice?.(payload.reason === 'not-allowed'
          ? '📄 You can only take down your own flyers.'
          : '📄 That flyer is already gone.');
      } catch {}
      return;
    }
    if (!this._pendingRemoval) this.requestFlaggedFlyers();
  }

  // ---- opening the board ---------------------------------------------------

  /** Open the board overlay (DOM panel, NoticeBoardPanel.jsx). */
  openBoard() {
    if (!this.enabled) return;
    try { this.scene?.onOpenNoticeBoard?.(); } catch {}
  }

  /** One click on the board itself: open it if the click lands on
   * the board and the player is standing close enough. Same
   * scene-level pointerdown pattern as the puzzle / items search —
   * the board is furniture, and per-object pointerdown proved
   * unreliable on decor. Returns { ok, opened?, reason? }. */
  boardTapAt(wx, wy) {
    if (!this.enabled || !this._board) return { ok: false, reason: 'not-available' };
    const b = this._board;
    if (wx < b.x || wx > b.x + b.w || wy < b.y || wy > b.y + b.h) {
      return { ok: false, reason: 'no-board' };
    }
    const player = this.scene?.player;
    if (!player) return { ok: false, reason: 'no-player' };
    const cx = Math.max(b.x, Math.min(player.gx, b.x + b.w));
    const cy = Math.max(b.y, Math.min(player.gy, b.y + b.h));
    if (Math.hypot(player.gx - cx, player.gy - cy) > BOARD_OPEN_RANGE) {
      return { ok: false, reason: 'too-far' };
    }
    this.openBoard();
    return { ok: true, opened: true };
  }

  /** The board within BOARD_OPEN_RANGE of (x, y) — or null (E key). */
  nearestBoard(px, py) {
    if (!this.enabled || !this._board) return null;
    const b = this._board;
    const cx = Math.max(b.x, Math.min(px, b.x + b.w));
    const cy = Math.max(b.y, Math.min(py, b.y + b.h));
    return Math.hypot(px - cx, py - cy) <= BOARD_OPEN_RANGE ? { ...b } : null;
  }

  /** Resolve the board to the live room layout: the real
   * `notice_board` zone first (hand-placed in the named layouts,
   * or RoomLayout's synthetic one near the entrance), RoomLayout's
   * fallback spot second. On a floor with no board at all (e.g. an
   * upper floor), there is simply no board here — _board stays null
   * instead of pointing at another room's spot. */
  _resolveBoard() {
    this._board = null;
    if (!this.enabled) return;
    const layout = this.scene?.roomLayout;
    const zones = Array.isArray(layout?.currentZones) && layout.currentZones.length
      ? layout.currentZones
      : (Array.isArray(layout?.interactZones) ? layout.interactZones : []);
    const zone = zones.find((z) => z.type === 'notice_board' || /notice board/i.test(z.label || ''));
    if (zone) {
      this._board = {
        x: zone.x ?? 480, y: zone.y ?? 745,
        w: zone.w ?? 180, h: zone.h ?? 60,
      };
      return;
    }
    // No board zone on this floor: ask RoomLayout for its synthetic
    // spot (near the entrance / spawn, ground floor only). When it
    // says null, this floor has no board.
    const fb = this.scene?.roomLayout?.getNoticeBoardFallback?.();
    if (fb) {
      this._board = { x: fb.x, y: fb.y, w: fb.w, h: fb.h };
    }
  }

  update() {
    // Nothing per-frame: pins arrive over the socket, opens arrive
    // via pointerdown / E, and the panel polls getState().
  }

  destroy() {
    this._pendingPin = null;
    this._pendingRemoval = null;
    this._board = null;
    // Flyer Report/Strike v1 (`sq-flyer-report-strike-v1`): clear
    // the reported set and the moderator review lists, so a fresh
    // room starts with no flyer marked as reported and the review
    // panel never shows a stale list after a leave.
    this._reportedIds = new Set();
    this._flaggedFlyers = [];
    this._flaggedFlyersRoomId = '';
    this._flaggedFlyersAll = [];
    this._flaggedFlyersScope = 'all';
    this.scene = null;
  }
}
