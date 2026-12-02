// KrampusDollSystem.js — Krampus Doll (Krampus Doll v1,
// `sq-krampus-doll-v1`; v1.2 register fix, `sq-krampus-doll-v1.2`).
//
// Owned by VillageScene, same shape as SantaHatSystem /
// SantasPresentSystem: constructed in create(), ticked in
// update(), destroyed in shutdown(), refreshed on floor switches.
// Barnes & Noble only (room id osm-2180297848, or a room named
// Barnes & Noble), floor 1 only (the toy section is the
// Children's shelves on floor 1).
//
// The loop: ONE Krampus doll hides in the toy section, one per
// player, found by clicking at the hiding spot 3 times
// (hidden-search, hat/puzzle/present pattern — scene-level
// pointerdown + distance checks, never per-object pointerdown),
// revealed (a 😈 at the spot, briefly) + a toast. Finding it
// pays NOTHING. The doll goes into your pocket as CARRIED — you
// own it only after you buy it at the Check Out counter for 50
// coins (click the counter, or press E near it). The register
// refuses when you have fewer than 50 coins (you keep carrying
// the doll and can come back). After purchase the doll is OWNED —
// a collectible in your pocket. One doll per player: once bought,
// it is gone for you. No re-find, no re-buy. Dropping the CARRIED
// doll sends it back to the toy section (findable again); the
// OWNED doll cannot be dropped, sent, or given away.
//
// Server state is canonical (server/socket.js `krampus_find` /
// `krampus_buy` / `krampus_drop` / `get_krampus`, persisted to
// Postgres `krampus_doll_state`): the find, the buy, and the drop
// all go to the server, and the `krampus_state` reply confirms
// it. Coins are paid client-side on the buy click (the bar drink
// pattern): the client checks the balance, spends 50, then asks
// the server — a refusal refunds the 50. A pending buy times out
// after 5s with a re-request (the decor v1.1 pattern — never wait
// forever); a reload between the spend and the server's answer is
// reconciled by the pending marker (krampusState.js — a marker
// with a server 'owned' keeps the spend, a marker with a server
// 'carried'/'hidden' refunds it).
//
// NO celebration hook and NO badge: the find is a plain hidden
// find, not a badge or a quest — the celebration kit never fires
// for it, and finding it pays no coins.

import { DEPTH } from './depth.js';
import * as CoinWallet from './CoinWallet.js';
import {
  getItem,
  removeItem,
  canAddItem,
  grantKrampusDoll,
  KRAMPUS_DOLL_ITEM_ID,
  ITEM_TYPES,
} from './items.js';
import { getHomeItems } from './homeStorage.js';
import {
  KRAMPUS_MARKER,
  KRAMPUS_PRICE_COINS,
  KRAMPUS_SEARCH_CLICKS,
  KRAMPUS_SEARCH_RANGE,
  KRAMPUS_HIDE_RADIUS,
  KRAMPUS_HIDE_SPOT,
  KRAMPUS_PENDING_TIMEOUT_MS,
  KRAMPUS_REVEAL_MS,
  KRAMPUS_BUY_RANGE,
  KRAMPUS_REGISTER_CLICK_PAD,
  KRAMPUS_REGISTER_POINT,
  isBarnesAndNobleRoom,
  findRegisterZone,
  isNearRegister,
  isNearRegisterPoint,
  isClickOnRegister,
  isClickOnRegisterAny,
  getKrampusStatus,
  parseKrampusStatus,
  loadKrampusPending,
  saveKrampusPending,
} from './krampusState.js';

// Per-profile owner for the pending-purchase marker (mirrors
// SantasPresentSystem.currentOwner / CoinWallet.currentOwner):
// the profile's email, or 'shared' for a guest / no profile.
function currentOwner() {
  try {
    const raw = localStorage.getItem('sidequest_profile');
    if (!raw) return 'shared';
    const p = JSON.parse(raw);
    const id = p?.email || p?.profile?.email || p?.id || p?.profile?.id || p?.userId || p?.profile?.userId;
    return String(id || '').trim().toLowerCase() || 'shared';
  } catch {
    return 'shared';
  }
}

export class KrampusDollSystem {
  constructor(scene) {
    this.scene = scene;
    // sq-krampus-doll-v1 — marker for the v1 landing check.
    this.marker = KRAMPUS_MARKER;
    // The wallet is a plain module (CoinWallet is localStorage
    // only, no Phaser) — imported statically so the buy can check
    // the balance synchronously. Tests replace it with a fake.
    this.wallet = CoinWallet;
    this.state = {}; // my status only: { [myUserId]: 'hidden'|'carried'|'owned' }
    this._searchTaps = 0; // taps at the hiding spot this room visit
    this._pendingFind = false; // my find is awaiting server confirm
    this._pendingBuy = false; // my buy is awaiting server confirm
    this._pendingDrop = false; // my drop is awaiting server confirm
    this._buyTimedOut = false; // the buy timer fired; the state decides refund-or-confirm
    this._findTimer = null;
    this._buyTimer = null;
    this._stateLoaded = false; // first krampus_state adopted silently
    this._revealText = null; // the found 😈 shown at the spot, briefly
    this._revealUntil = 0;
    this._lastCheckMs = 0;
    // Was a buy already pending when this page loaded? Only then
    // does the first state load reconcile the pending marker (a
    // reload between the spend and the server's answer). A floor
    // switch does not re-create the system, so it never re-runs
    // the reconcile for a buy that is still in flight.
    this._markerAtLoad = false;
    try {
      this._markerAtLoad = Boolean(loadKrampusPending()[currentOwner()]);
    } catch {
      this._markerAtLoad = false;
    }
  }

  get enabled() {
    return isBarnesAndNobleRoom(this.scene?.roomId, this.scene?.roomName)
      && Number(this.scene?.currentFloor || 0) === 0;
  }

  _myUserId() {
    return this.scene?.userId || this.scene?.socket?.id || '__local__';
  }

  /** My doll status — 'hidden' when the server has no row for me. */
  _myStatus() {
    return getKrampusStatus(this.state, this._myUserId());
  }

  get isCarrying() {
    return this._myStatus() === 'carried';
  }

  get isOwned() {
    return this._myStatus() === 'owned';
  }

  /** (Re)build the doll for this room; clear elsewhere. */
  refresh() {
    this._clearEntities();
    this._searchTaps = 0;
    this._stateLoaded = false;
    this._pendingFind = false;
    this._pendingBuy = false;
    this._pendingDrop = false;
    this._buyTimedOut = false;
    this._clearFindTimer();
    this._clearBuyTimer();
    if (!this.enabled) return;
    this._requestState();
  }

  _requestState() {
    try {
      if (this.scene?.socket?.connected) {
        this.scene.socket.emit('get_krampus', { roomId: this.scene.roomId });
      }
    } catch {}
  }

  _clearFindTimer() {
    if (this._findTimer) { clearTimeout(this._findTimer); this._findTimer = null; }
  }

  _clearBuyTimer() {
    if (this._buyTimer) { clearTimeout(this._buyTimer); this._buyTimer = null; }
  }

  _clearPendingMarker() {
    try {
      const pending = loadKrampusPending();
      delete pending[currentOwner()];
      saveKrampusPending(pending);
    } catch {}
  }

  _refundCoins() {
    try { this.wallet?.earnCoins?.(KRAMPUS_PRICE_COINS, 'krampus-refund'); } catch {}
  }

  /**
   * Apply the server's canonical status for me. Reconciles the
   * pocket (the doll is re-granted when the server says carried
   * or owned and the pocket lost it — cross-device / cleared
   * storage — and removed when the server says hidden), the
   * pending buy (confirm or refund), the pending drop, and the
   * reload-mid-purchase marker. My own find is confirmed only by
   * the pending flag (set when I emit krampus_find): the state
   * then grants the doll to the pocket, shows the reveal + toast.
   * A re-join load that already says I carry or own it adopts
   * silently — no second toast, no second payment.
   */
  applyState(payload = {}) {
    const me = String(this._myUserId());
    const status = parseKrampusStatus(payload?.status);
    const wasFirstLoad = !this._stateLoaded;
    this._stateLoaded = true;
    this.state = { [me]: status };

    // Pending-purchase marker reconcile (the reload-mid-purchase
    // path): only on the first load of a fresh page, when the
    // marker was already set at construction. A server 'owned'
    // means the purchase landed (keep the spend); 'carried' or
    // 'hidden' means it did not (refund the 50).
    if (this._markerAtLoad) {
      this._markerAtLoad = false;
      const pending = loadKrampusPending();
      const owner = currentOwner();
      if (pending[owner]) {
        delete pending[owner];
        saveKrampusPending(pending);
        if (status === 'owned') {
          try { this.scene?.onSystemNotice?.('😈 The Krampus doll is yours — your purchase went through!'); } catch {}
        } else {
          this._refundCoins();
          try { this.scene?.onSystemNotice?.('😈 Your last purchase didn\'t go through — your 50 coins are back.'); } catch {}
        }
      }
    }

    if (this._pendingFind && status === 'carried') {
      // My find, confirmed by the server.
      this._pendingFind = false;
      this._clearFindTimer();
      this._searchTaps = 0;
      this._onMyFindConfirmed();
    }
    if (this._pendingBuy && status === 'owned') {
      // My buy, confirmed by the server. The 50 coins were
      // already spent at the click — no second spend.
      this._pendingBuy = false;
      this._buyTimedOut = false;
      this._clearBuyTimer();
      this._clearPendingMarker();
      this._onMyBuyConfirmed();
    } else if (this._pendingBuy && this._buyTimedOut && (status === 'carried' || status === 'hidden')) {
      // The buy timed out and the server says it did not land —
      // refund the 50 and let them try again.
      this._pendingBuy = false;
      this._buyTimedOut = false;
      this._clearPendingMarker();
      this._refundCoins();
      try { this.scene?.onSystemNotice?.('😈 The purchase didn\'t go through — your 50 coins are back. Try again.'); } catch {}
    }
    if (this._pendingDrop) {
      if (status === 'hidden') {
        this._pendingDrop = false;
        try { this.scene?.onSystemNotice?.('😈 The Krampus doll goes back to the toy section.'); } catch {}
      } else if (status === 'owned') {
        this._pendingDrop = false;
        try { this.scene?.onSystemNotice?.('😈 You can\'t drop the Krampus doll — it\'s yours, the only one.'); } catch {}
      } else if (status === 'carried') {
        // The drop did not land — the reconcile below re-adds
        // the doll to the pocket, so nothing is lost.
        this._pendingDrop = false;
        try { this.scene?.onSystemNotice?.('😈 The drop didn\'t go through — try again.'); } catch {}
      }
    }
    this._reconcilePocket();
    this._bumpHud();
  }

  /** The server refused my find (the backstop for a race the
   *  client did not see — e.g. a second device found it first).
   *  The client usually refuses locally before emitting, so this
   *  is the rare path. */
  onFindResult(payload = {}) {
    if (!payload || payload.ok) return;
    if (!this._pendingFind) return;
    this._pendingFind = false;
    this._clearFindTimer();
    if (payload.reason === 'already-owned') {
      this._searchTaps = 0;
      try { this.scene?.onSystemNotice?.('😈 You already own the Krampus doll — the only one.'); } catch {}
    } else if (payload.reason === 'already-carrying') {
      this._searchTaps = 0;
      try { this.scene?.onSystemNotice?.('😈 You\'re already carrying the Krampus doll — take it to the Check Out counter.'); } catch {}
    }
  }

  /** The server refused my buy. The 50 coins spent at the click
   *  are refunded — a refused buy costs nothing. */
  onBuyResult(payload = {}) {
    if (!payload || payload.ok) return;
    if (!this._pendingBuy) return;
    this._pendingBuy = false;
    this._buyTimedOut = false;
    this._clearBuyTimer();
    this._clearPendingMarker();
    this._refundCoins();
    if (payload.reason === 'already-owned') {
      try { this.scene?.onSystemNotice?.('😈 You already own the Krampus doll — the only one.'); } catch {}
    } else if (payload.reason === 'not-carrying') {
      try { this.scene?.onSystemNotice?.('😈 You\'re not carrying the Krampus doll.'); } catch {}
    }
  }

  /** My find, confirmed: reveal + toast + the doll in the pocket
   *  as CARRIED. Finding it pays NOTHING and fires NO
   *  celebration — it is a plain hidden find, not a badge or a
   *  quest. */
  _onMyFindConfirmed() {
    this._showReveal();
    try { grantKrampusDoll('carried'); } catch {}
    try { this.scene?.onSystemNotice?.(`😈 You found the Krampus doll! Take it to the Check Out counter — ${KRAMPUS_PRICE_COINS} coins.`); } catch {}
    this._bumpHud();
  }

  /** My buy, confirmed: the pocket doll flips to OWNED (remove +
   *  re-grant, so the blurb flips to "Yours"). The 50 coins were
   *  already spent at the click — no second spend, no refund. */
  _onMyBuyConfirmed() {
    try {
      removeItem(KRAMPUS_DOLL_ITEM_ID);
      grantKrampusDoll('owned');
    } catch {}
    try { this.scene?.onSystemNotice?.(`😈 The Krampus doll is yours! -${KRAMPUS_PRICE_COINS} coins. The only one.`); } catch {}
    this._bumpHud();
  }

  /** A pending find got no krampus_state confirm in time. The
   *  taps stay counted — one more click retries the find. */
  _onFindTimeout() {
    this._findTimer = null;
    if (!this._pendingFind) return;
    this._pendingFind = false;
    this._requestState();
    try { this.scene?.onSystemNotice?.('😈 The room didn\'t answer — tap the spot again.'); } catch {}
  }

  /** A pending buy got no krampus_state confirm in time. The
   *  coins stay spent until the state decides: the re-request
   *  below answers it (owned = confirm, carried/hidden =
   *  refund). Never wait forever. */
  _onBuyTimeout() {
    this._buyTimer = null;
    if (!this._pendingBuy) return;
    this._buyTimedOut = true;
    this._requestState();
    try { this.scene?.onSystemNotice?.('😈 The register is thinking — one moment…'); } catch {}
  }

  // ---- finding (3 clicks at the hiding spot) ---------------------------

  /** One search tap: the player clicked at world (wx, wy). Same
   *  contract as SantaHatSystem.searchTapAt / SantasPresentSystem:
   *  silent unless it finds something (no counter, no hint about
   *  where the doll hides). After KRAMPUS_SEARCH_CLICKS taps at
   *  the spot, the find goes to the server — the server decides
   *  whether the doll is really yours to find (one doll per
   *  player, never re-findable once owned). A full pocket refuses
   *  the find (the doll takes a pocket slot; the taps stay
   *  counted, so one more click after making room tries again).
   *  Offline, the find refuses — a shared one-of-a-kind find
   *  cannot be confirmed without the server (no local fallback:
   *  an offline find would be a phantom).
   *  Returns { ok, tapped?, finding?, reason? }. */
  searchTapAt(wx, wy) {
    if (!this.enabled) return { ok: false, reason: 'not-available' };
    const player = this.scene?.player;
    if (!player) return { ok: false, reason: 'no-player' };
    if (Math.hypot(wx - KRAMPUS_HIDE_SPOT.x, wy - KRAMPUS_HIDE_SPOT.y) > KRAMPUS_HIDE_RADIUS) {
      return { ok: false, reason: 'no-spot' };
    }
    if (Math.hypot(player.gx - KRAMPUS_HIDE_SPOT.x, player.gy - KRAMPUS_HIDE_SPOT.y) > KRAMPUS_SEARCH_RANGE) {
      return { ok: false, reason: 'too-far' };
    }
    const taps = this._searchTaps + 1;
    if (taps < KRAMPUS_SEARCH_CLICKS) {
      this._searchTaps = taps;
      return { ok: true, tapped: true, remaining: KRAMPUS_SEARCH_CLICKS - taps };
    }
    // Enough taps: if I already own or carry it, refuse with the
    // notice (and reset the taps, so the next search starts fresh).
    const status = this._myStatus();
    if (status === 'owned') {
      this._searchTaps = 0;
      return { ok: false, reason: 'already-owned' };
    }
    if (status === 'carried') {
      this._searchTaps = 0;
      return { ok: false, reason: 'already-carrying' };
    }
    // The doll is already in my pocket (stale — the server has
    // not synced yet): do not find a second one.
    try {
      if (getItem(KRAMPUS_DOLL_ITEM_ID)) {
        this._searchTaps = 0;
        return { ok: false, reason: 'already-carrying' };
      }
    } catch {}
    // The doll takes a pocket slot — a full pocket refuses the
    // find, taps stay counted (the hat pattern).
    if (!canAddItem({ type: ITEM_TYPES.KRAMPUS_DOLL })) {
      return { ok: false, reason: 'inventory-full' };
    }
    if (!this.scene?.socket?.connected) return { ok: false, reason: 'offline' };
    if (this.scene?.isRoomJoined?.() === false) return { ok: false, reason: 'not-joined' };
    if (this._pendingFind) return { ok: true, finding: true };
    this._clearFindTimer();
    this._pendingFind = true;
    this._findTimer = setTimeout(() => this._onFindTimeout(), KRAMPUS_PENDING_TIMEOUT_MS);
    try {
      this.scene.socket.emit('krampus_find', { roomId: this.scene.roomId });
    } catch {
      this._clearFindTimer();
      this._pendingFind = false;
      return { ok: false, reason: 'error' };
    }
    // Taps stay counted until the krampus_state broadcast confirms
    // the find — one more click retries.
    this._searchTaps = KRAMPUS_SEARCH_CLICKS;
    return { ok: true, finding: true };
  }

  // ---- buying (at the Check Out counter) -------------------------------

  /** The register rect: the 'Check Out' counter from the layout's
   *  interact zones, or the canonical rect when the zones are not
   *  available. Null when the room has no such counter. */
  _registerRect() {
    try {
      const zones = this.scene?.roomLayout?.interactZones;
      return findRegisterZone(zones);
    } catch {
      return null;
    }
  }

  /** Is the player close enough to the register to buy, while
   *  carrying the doll? The E-key prompt and getInteractKind read
   *  this. Returns the register zone or null.
   *
   *  v1.2 (`sq-krampus-doll-v1.2`): the Check Out counter is
   *  OUTSIDE the room boundary, so the counter rect alone can
   *  never be near enough. The buy is also allowed from the
   *  register interaction point (KRAMPUS_REGISTER_POINT) — the
   *  walkable spot nearest the counter, inside the boundary under
   *  both footprints — at the same 110px buy range. The player
   *  walks toward the visible counter until the prompt appears.
   *  The counter rect is kept as a target too, so the buy still
   *  works if the layout or boundary ever moves it back inside. */
  nearestRegister() {
    if (!this.enabled) return null;
    if (!this.isCarrying) return null;
    const rect = this._registerRect();
    if (!rect) return null;
    const p = this.scene?.player;
    if (!p) return null;
    if (!isNearRegister(p.gx, p.gy, rect, KRAMPUS_BUY_RANGE)
      && !isNearRegisterPoint(p.gx, p.gy, KRAMPUS_REGISTER_POINT, KRAMPUS_BUY_RANGE)) return null;
    return { label: 'Check Out', rect };
  }

  /** One tap on the register: the player clicked at world
   *  (wx, wy). Silent unless the click is on the Check Out
   *  counter (or on the register interaction point) while
   *  carrying the doll and standing close enough — then it
   *  attempts the buy. Returns { ok, buying?, reason? }.
   *  'not-enough-coins' carries the balance, so the scene can say
   *  how many coins the player has.
   *
   *  v1.2: the counter is outside the room, so the click target
   *  is the counter rect (+pad) OR the interaction point (+pad),
   *  and the player-proximity check is the counter rect at the
   *  tap path's 140px (v1 behaviour, preserved) OR the point at
   *  the normal 110px buy range. The point uses the buy range in
   *  both paths on purpose: the hiding spot is 112.8px from the
   *  point, so a 110px point range keeps the find and the buy
   *  separate in the tap path too — a 140px point range would let
   *  the player buy from the hiding spot. */
  registerTapAt(wx, wy) {
    if (!this.enabled) return { ok: false, reason: 'not-available' };
    if (!this.isCarrying) return { ok: false, reason: 'not-carrying' };
    const rect = this._registerRect();
    if (!rect) return { ok: false, reason: 'no-register' };
    if (!isClickOnRegisterAny(wx, wy, rect, KRAMPUS_REGISTER_POINT, KRAMPUS_REGISTER_CLICK_PAD)) {
      return { ok: false, reason: 'no-spot' };
    }
    const player = this.scene?.player;
    if (!player) return { ok: false, reason: 'no-player' };
    if (!isNearRegister(player.gx, player.gy, rect, KRAMPUS_SEARCH_RANGE)
      && !isNearRegisterPoint(player.gx, player.gy, KRAMPUS_REGISTER_POINT, KRAMPUS_BUY_RANGE)) {
      return { ok: false, reason: 'too-far' };
    }
    return this.attemptBuy();
  }

  /**
   * Buy the doll at the register: 50 coins, only while carrying
   * it and standing at the Check Out counter. Coins are checked
   * and spent client-side FIRST (the bar drink pattern), then the
   * server is asked to record the purchase — a refusal refunds
   * the 50, so a refused buy costs nothing. Returns { ok,
   * buying?, reason?, coins? } — 'not-carrying' /
   * 'not-near-register' / 'not-enough-coins' (with the balance) /
   * 'offline' / 'not-joined'. The E key and the counter tap both
   * call this; the notices for the refusal live in the scene, so
   * both paths read the same words.
   */
  attemptBuy() {
    if (!this.enabled) return { ok: false, reason: 'not-available' };
    if (!this.isCarrying) return { ok: false, reason: 'not-carrying' };
    if (!this._nearRegister()) return { ok: false, reason: 'not-near-register' };
    if (this._pendingBuy) return { ok: true, buying: true };
    if (!this.scene?.socket?.connected) return { ok: false, reason: 'offline' };
    if (this.scene?.isRoomJoined?.() === false) return { ok: false, reason: 'not-joined' };
    const wallet = this.wallet;
    if (!wallet) return { ok: false, reason: 'error' };
    let coins = 0;
    try {
      coins = wallet.getCoins();
    } catch {
      return { ok: false, reason: 'error' };
    }
    if (coins < KRAMPUS_PRICE_COINS) return { ok: false, reason: 'not-enough-coins', coins };
    let spent = false;
    try {
      spent = wallet.spendCoins(KRAMPUS_PRICE_COINS);
    } catch {
      spent = false;
    }
    if (!spent) return { ok: false, reason: 'not-enough-coins', coins };
    // The 50 coins are spent. Mark the spend as pending (the
    // reload reconcile): cleared on the server's confirm, or the
    // coins are refunded on a refusal.
    try {
      const pending = loadKrampusPending();
      pending[currentOwner()] = true;
      saveKrampusPending(pending);
    } catch {}
    this._pendingBuy = true;
    this._buyTimedOut = false;
    this._clearBuyTimer();
    this._buyTimer = setTimeout(() => this._onBuyTimeout(), KRAMPUS_PENDING_TIMEOUT_MS);
    try {
      this.scene.socket.emit('krampus_buy', { roomId: this.scene.roomId });
    } catch {
      this._clearBuyTimer();
      this._pendingBuy = false;
      this._clearPendingMarker();
      this._refundCoins();
      return { ok: false, reason: 'error' };
    }
    return { ok: true, buying: true };
  }

  _nearRegister() {
    return Boolean(this.nearestRegister());
  }

  // ---- dropping (the carried doll goes back to the toy section) --------

  /**
   * Drop the CARRIED doll: it leaves the pocket and goes back to
   * the toy section (findable again). The OWNED doll can never be
   * dropped. Works from any room — the doll returns to Barnes &
   * Noble either way. Returns { ok, krampusDropped?, reason? }.
   * Called from ItemsSystem.dropItem (the pocket Drop button).
   */
  dropCarried() {
    const status = this._myStatus();
    if (status === 'owned') return { ok: false, reason: 'krampus-owned-no-drop' };
    if (status !== 'carried') return { ok: false, reason: 'not-carrying' };
    if (!this.scene?.socket?.connected) return { ok: false, reason: 'offline' };
    // The pocket item leaves now; the server's krampus_state
    // confirms the drop (or the reconcile re-adds the doll if the
    // drop did not land, so nothing is lost).
    try { removeItem(KRAMPUS_DOLL_ITEM_ID); } catch {}
    this._pendingDrop = true;
    try {
      this.scene.socket.emit('krampus_drop', { roomId: this.scene.roomId });
    } catch {
      this._pendingDrop = false;
      return { ok: false, reason: 'error' };
    }
    return { ok: true, krampusDropped: true };
  }

  // ---- pocket reconcile -------------------------------------------------

  /**
   * Make the pocket match the server's status for me. The doll is
   * re-granted when the server says carried or owned and the
   * pocket lost it (another device, cleared storage, a new
   * browser) — unless it is stored at home on purpose, in which
   * case it stays there. A stale pocket doll is removed when the
   * server says hidden, and a doll with the wrong status is
   * re-granted with the right one (e.g. bought on another device).
   * A full pocket refuses silently — the next state sync retries
   * once there is room; the doll is never lost, it just waits.
   */
  _reconcilePocket() {
    const status = this._myStatus();
    let pocketDoll = null;
    try { pocketDoll = getItem(KRAMPUS_DOLL_ITEM_ID); } catch { pocketDoll = null; }
    let homeItems = [];
    try { homeItems = getHomeItems() || []; } catch { homeItems = []; }
    const homeDoll = Array.isArray(homeItems)
      && homeItems.some((it) => it && (it.type === ITEM_TYPES.KRAMPUS_DOLL || it.id === KRAMPUS_DOLL_ITEM_ID));
    if (status === 'hidden') {
      if (pocketDoll) {
        try { removeItem(KRAMPUS_DOLL_ITEM_ID); } catch {}
      }
      return;
    }
    // carried or owned
    if (pocketDoll) {
      if (pocketDoll.krampusStatus !== status) {
        try { removeItem(KRAMPUS_DOLL_ITEM_ID); } catch {}
        try { grantKrampusDoll(status, homeItems); } catch {}
      }
      return;
    }
    if (homeDoll) return; // stored at home on purpose — leave it there
    try { grantKrampusDoll(status, homeItems); } catch {}
  }

  _bumpHud() {
    try { this.scene?.questManager?.bumpHud?.(); } catch {}
  }

  // ---- drawing ----------------------------------------------------------

  /** Show the found 😈 at the hiding spot, briefly. */
  _showReveal() {
    try {
      if (!this._revealText) {
        this._revealText = this.scene.add.text(
          KRAMPUS_HIDE_SPOT.x, KRAMPUS_HIDE_SPOT.y - 10, '😈',
          { fontSize: '28px' },
        );
        this._revealText.setOrigin(0.5, 0.5);
        this._revealText.setDepth(DEPTH.ACTOR_MIN + Math.round(KRAMPUS_HIDE_SPOT.y));
      }
      this._revealText.setAlpha(1);
      this._revealUntil = Date.now() + KRAMPUS_REVEAL_MS;
    } catch {}
  }

  update() {
    if (!this.enabled) return;
    if (this._revealText && this._revealUntil > 0 && Date.now() >= this._revealUntil) {
      try { this._revealText.setAlpha(0); } catch {}
      this._revealUntil = 0;
    }
  }

  _clearEntities() {
    try { this._revealText?.destroy(); } catch {}
    this._revealText = null;
    this._revealUntil = 0;
  }

  destroy() {
    this._clearFindTimer();
    this._clearBuyTimer();
    this._clearEntities();
    this._searchTaps = 0;
    this._pendingFind = false;
    this._pendingBuy = false;
    this._pendingDrop = false;
    this._buyTimedOut = false;
    this._stateLoaded = false;
    this._markerAtLoad = false;
    this.scene = null;
  }
}
