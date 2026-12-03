// BnCafeSystem.js — Barnes & Noble Cafe (Barnes & Noble Cafe v1, `sq-barnes-noble-cafe-v1`).
//
// Owned by VillageScene, same shape as KrampusDollSystem /
// SantaHatSystem: constructed in create(), refreshed on floor
// switches, destroyed in shutdown(). Barnes & Noble only (room id
// osm-2180297848, or a room named Barnes & Noble — the same gate
// as the Krampus doll, isBarnesAndNobleRoom), floor 1 only.
//
// The loop: a coffee counter stands in the open floor east of the
// escalators, next to the Group Work tables. Walk up to it and
// press E (or click it) to open the menu — coffee, hot cocoa, or
// iced coffee, 2 coins each, the same drinks and price as the
// Agora bar. Buying is a plain shop purchase (a coin sink): the
// system owns the transaction — wallet check + spend + the
// `buy_drink` emit (the bar-drink pattern, so the room sees the
// player drink) — and the scene only presents it
// (onBnDrinkBought: the drink animation + temperature effect +
// notice). Too few coins refuses with the balance and nothing is
// spent. No quest, no badge, no celebration, no pocket item — a
// drink is drunk on the spot.
//
// The counter is drawn by this system (not a layout zone — the
// bookstore layout is shared by every bookshop, and the cafe is
// Barnes & Noble only) and is NOT solid: there is no system-solid
// API (setDynamicSolids takes player-placed props), so the
// interaction point is the walkable spot, the same pattern as the
// Krampus register point. Placement is proven reachable against
// BOTH B&N boundaries (see bnCafeState.js + tests/bnCafe.test.js,
// 'cafe counter placement') — the Krampus lesson, applied.

import { DEPTH } from './depth.js';
import * as CoinWallet from './CoinWallet.js';
import { isBarnesAndNobleRoom } from './krampusState.js';
import {
  BN_CAFE_MARKER,
  BN_CAFE_COUNTER_RECT,
  BN_CAFE_POINT,
  BN_CAFE_RANGE,
  BN_CAFE_CLICK_PAD,
  BN_CAFE_PRICE_COINS,
  BN_CAFE_DRINKS,
  isBnCafeDrink,
  isNearCafePoint,
  isClickOnCafe,
} from './bnCafeState.js';

// The drink cooldown between cafe purchases (the scene's bar
// cooldown is the same 3000ms; the system keeps its own so the
// panel cannot double-fire inside one cooldown even if the
// scene's is bypassed).
const BN_CAFE_COOLDOWN_MS = 3000;

export class BnCafeSystem {
  constructor(scene) {
    this.scene = scene;
    // sq-barnes-noble-cafe-v1 — marker for the v1 landing check.
    this.marker = BN_CAFE_MARKER;
    // The wallet is a plain module (CoinWallet is localStorage
    // only, no Phaser) — imported statically so the buy can check
    // the balance synchronously. Tests replace it with a fake.
    this.wallet = CoinWallet;
    this._entities = []; // the drawn counter + signs, cleared on refresh/destroy
    this._cooldownUntil = 0; // Date.now() ms — no second buy inside one cooldown
  }

  get enabled() {
    return isBarnesAndNobleRoom(this.scene?.roomId, this.scene?.roomName)
      && Number(this.scene?.currentFloor || 0) === 0;
  }

  /** (Re)build the counter for this room; clear elsewhere. */
  refresh() {
    this._clearEntities();
    if (!this.enabled) return;
    this._drawCounter();
  }

  _drawCounter() {
    try {
      const r = BN_CAFE_COUNTER_RECT;
      const depth = DEPTH.ACTOR_MIN + Math.round(r.y + r.h);
      const g = this.scene.add.graphics();
      // Counter body (warm wood, like the layout's C.COUNTER) with
      // a darker top strip, so it reads as a counter, not a table.
      g.fillStyle(0x8b6a50, 1);
      g.fillRect(r.x, r.y, r.w, r.h);
      g.fillStyle(0x6b4f3a, 1);
      g.fillRect(r.x, r.y, r.w, 10);
      g.lineStyle(2, 0x5c3d2e, 1);
      g.strokeRect(r.x, r.y, r.w, r.h);
      g.setDepth(depth);
      this._entities.push(g);
      const cup = this.scene.add.text(r.x + r.w / 2, r.y + r.h / 2 + 2, '☕', { fontSize: '26px' });
      cup.setOrigin(0.5, 0.5);
      cup.setDepth(depth + 1);
      this._entities.push(cup);
      const sign = this.scene.add.text(r.x + r.w / 2, r.y - 12, 'Café', {
        fontSize: '15px', color: '#fff7e6', fontStyle: 'bold',
        backgroundColor: 'rgba(0,112,74,0.92)', padding: { x: 8, y: 3 },
      });
      sign.setOrigin(0.5, 1);
      sign.setDepth(depth + 1);
      this._entities.push(sign);
      const menu = this.scene.add.text(r.x + r.w / 2, r.y + r.h + 8, 'Coffee · Cocoa · Iced coffee — 2🪙', {
        fontSize: '12px', color: '#fef3c7',
        backgroundColor: 'rgba(43,43,51,0.85)', padding: { x: 6, y: 2 },
      });
      menu.setOrigin(0.5, 0);
      menu.setDepth(depth + 1);
      this._entities.push(menu);
    } catch {}
  }

  _clearEntities() {
    for (const e of this._entities || []) {
      try { e?.destroy(); } catch {}
    }
    this._entities = [];
  }

  /** Is the player close enough to the cafe point to order? The
   *  E-key prompt and getInteractKind read this. Returns
   *  { label } or null. */
  nearestCafe() {
    if (!this.enabled) return null;
    const p = this.scene?.player;
    if (!p) return null;
    if (!isNearCafePoint(p.gx, p.gy, BN_CAFE_POINT, BN_CAFE_RANGE)) return null;
    return { label: 'Café' };
  }

  /** One tap on the cafe: the player clicked at world (wx, wy).
   *  Silent unless the click is on the counter (or the point)
   *  while standing close enough — then it opens the menu.
   *  Returns { ok, opened?, reason? }. */
  cafeTapAt(wx, wy) {
    if (!this.enabled) return { ok: false, reason: 'not-available' };
    if (!isClickOnCafe(wx, wy, BN_CAFE_COUNTER_RECT, BN_CAFE_POINT, BN_CAFE_CLICK_PAD)) {
      return { ok: false, reason: 'no-spot' };
    }
    if (!this.nearestCafe()) return { ok: false, reason: 'too-far' };
    return { ok: true, opened: true };
  }

  /** The menu state for the panel: the drinks + the live coin
   *  balance, so the panel can grey out what you cannot afford. */
  getState() {
    let coins = 0;
    try { coins = this.wallet?.getCoins?.() ?? 0; } catch { coins = 0; }
    return { drinks: BN_CAFE_DRINKS, coins };
  }

  /**
   * Buy a drink at the cafe: 2 coins, drunk on the spot. The
   * system owns the transaction (the bar-drink pattern): the
   * wallet is checked and spent FIRST, then the server is told
   * via the existing `buy_drink` event (the room sees the player
   * drink). Persistence v1
   * (`sq-persistence-coins-quests-badges-pocket-v1`): the local
   * spend is only the provisional mirror — the server charges
   * the same 2 coins in buy_drink, once per purchaseId, and
   * answers coins_state. spendCoins is called with
   * report:false so the spend is NOT also queued as a
   * coins_spend report (that would charge twice); the
   * purchaseId rides on buy_drink instead. The scene only
   * presents the drink (onBnDrinkBought: the animation +
   * temperature effect + notice), so a panel retry can never
   * double-charge. Returns { ok, reason?, coins? } —
   * 'not-available' / 'bad-kind' / 'cooldown' / 'offline' /
   * 'not-joined' / 'not-enough-coins' (with the balance) /
   * 'error'. Too few coins refuses with the balance and nothing
   * is spent.
   */
  buyDrink(kind) {
    if (!this.enabled) return { ok: false, reason: 'not-available' };
    if (!isBnCafeDrink(kind)) return { ok: false, reason: 'bad-kind' };
    if (Date.now() < this._cooldownUntil) return { ok: false, reason: 'cooldown' };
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
    if (coins < BN_CAFE_PRICE_COINS) return { ok: false, reason: 'not-enough-coins', coins };
    const purchaseId = wallet.nextPurchaseId?.() || `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
    let spent = false;
    try {
      spent = wallet.spendCoins(BN_CAFE_PRICE_COINS, { report: false, reason: 'bn-cafe-drink', purchaseId });
    } catch {
      spent = false;
    }
    if (!spent) return { ok: false, reason: 'not-enough-coins', coins };
    this._cooldownUntil = Date.now() + BN_CAFE_COOLDOWN_MS;
    // Share the scene's bar cooldown too, so a cafe coffee blocks
    // an immediate bar coffee and vice versa (the scene's update
    // loop decrements it).
    try { this.scene._drinkCooldownMs = BN_CAFE_COOLDOWN_MS; } catch {}
    try {
      this.scene.socket.emit('buy_drink', { roomId: this.scene.roomId, kind, purchaseId });
    } catch {
      this._cooldownUntil = 0;
      try { this.wallet?.earnCoins?.(BN_CAFE_PRICE_COINS, 'bn-cafe-refund'); } catch {}
      return { ok: false, reason: 'error' };
    }
    try { this.scene.onBnDrinkBought?.(kind); } catch {}
    return { ok: true };
  }

  destroy() {
    this._clearEntities();
    this._cooldownUntil = 0;
    this.scene = null;
  }
}
