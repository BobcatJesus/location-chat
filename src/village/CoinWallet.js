// CoinWallet.js - Lightweight virtual currency for place interactions.
//
// Persistence (`sq-persistence-coins-quests-badges-pocket-v1`):
// the balance used to live ONLY in localStorage ("Stored in
// localStorage for now; server sync comes later") — a restart,
// a second device, or the Unreal client each saw a different
// balance, and every price was enforced client-side only. The
// server is now the authority (player_coins + the
// player_coin_ledger in server/coinPersist.js):
//   - get_coins seeds the server row ONCE from this wallet's
//     local balance (seedBalanceForSync), then the server's
//     coins_state is the truth. applyCoinsState stores it;
//     getCoins() returns the server mirror while synced and
//     never adds the daily bonus locally any more (the server
//     pays +10 once per day, per player, not once per client).
//   - Server-witnessed earns (quest rewards, pet coins,
//     hungry-cat, present, group-quest hangs, hat) are paid by
//     the server and arrive as coins_state — the call sites
//     that used to earnCoins() locally no longer do.
//   - Local spends (shop buys in items.js, drinks) still
//     move the mirror immediately, and queue a spend report
//     (coins_spend, idempotent by purchaseId) that VillageScene
//     flushes to the server. The server deducts once per
//     purchaseId and answers coins_state; a re-sent report
//     can never charge twice. A spend made while offline sits
//     in the outbox (localStorage, survives a reload) and
//     flushes on the next connect.
//   - earnCoins() while synced only ever touches the mirror:
//     the server never mints coins from a client claim. A
//     'refund' earn first cancels the matching queued spend
//     report (the spend never reached the server), so a
//     refunded shop buy costs nothing on either side.
//
// Wallets are PER PROFILE: every storage key is scoped to the
// current profile's email (guests receive a unique guest email
// when they enter), so a user, a second user, and a guest on
// the same browser each keep their own balance, daily
// check-in, and visited-places list.

// sq-persistence-coins-quests-badges-pocket-v1 — marker for the v1 landing check.
export const COINS_PERSIST_MARKER_V1 = 'sq-persistence-coins-quests-badges-pocket-v1';

const PROFILE_KEY = 'sidequest_profile';
const COINS_PREFIX = 'location-chat-coins';
const CHECKIN_PREFIX = 'location-chat-coins-last-checkin';
const VISITED_PREFIX = 'location-chat-visited-places';
const DAILY_BONUS = 10;
const NEW_PLACE_BONUS = 5;
// Server-sync cache: applyCoinsState writes the server balance
// here AND sets this marker, so a reload before the next
// coins_state still shows the server balance (never the stale
// local one, and never a second local daily bonus).
const SERVER_SYNC_PREFIX = 'location-chat-coins-server-synced';
const REPORTS_PREFIX = 'location-chat-coin-reports';
const MAX_QUEUED_REPORTS = 100;

// In-memory fallback when localStorage is unavailable (node
// tests / private mode) — same shape as items.js.
const _memory = new Map();

function _store() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch {}
  return null;
}

function _get(key) {
  const s = _store();
  try {
    if (s) return s.getItem(key);
  } catch {}
  return _memory.has(key) ? _memory.get(key) : null;
}

function _set(key, value) {
  const s = _store();
  try {
    if (s) { s.setItem(key, value); return; }
  } catch {}
  _memory.set(key, value);
}

function _remove(key) {
  const s = _store();
  try {
    if (s) { s.removeItem(key); return; }
  } catch {}
  _memory.delete(key);
}

// Who owns the wallet right now? Resolved fresh on every call so that
// logging in, logging out, or entering as a guest switches wallets
// immediately — no reload needed.
function currentOwner() {
  try {
    const raw = _get(PROFILE_KEY);
    if (!raw) return 'shared';
    const p = JSON.parse(raw);
    const id = p?.email || p?.profile?.email || p?.id || p?.profile?.id || p?.userId || p?.profile?.userId;
    const clean = String(id || '').trim().toLowerCase();
    return clean || 'shared';
  } catch {
    return 'shared';
  }
}

function key(prefix) {
  return `${prefix}:${currentOwner()}`;
}

// One-time adoption: the FIRST real profile to load after per-profile
// wallets shipped inherits the old shared balance, so nobody's existing
// coins vanish in the switch. The legacy keys are removed afterwards —
// every later profile starts with its own beginning wallet.
const MIGRATED_KEY = 'location-chat-coins-migrated';
function migrateLegacy() {
  try {
    const owner = currentOwner();
    if (owner === 'shared') return;
    if (_get(MIGRATED_KEY) !== null) return;
    _set(MIGRATED_KEY, owner);
    const legacy = _get(COINS_PREFIX);
    if (legacy === null) return;
    _set(`${COINS_PREFIX}:${owner}`, legacy);
    const legacyCheckin = _get(CHECKIN_PREFIX);
    if (legacyCheckin !== null) _set(`${CHECKIN_PREFIX}:${owner}`, legacyCheckin);
    const legacyVisited = _get(VISITED_PREFIX);
    if (legacyVisited !== null) _set(`${VISITED_PREFIX}:${owner}`, legacyVisited);
    _remove(COINS_PREFIX);
    _remove(CHECKIN_PREFIX);
    _remove(VISITED_PREFIX);
  } catch {}
}

function todayString() {
  return new Date().toISOString().slice(0, 10);
}

// ---- server sync state ------------------------------------------------
// _serverCoins is the mirror of the server's balance (null = never
// synced this session). _synced is set by applyCoinsState and by
// the persisted marker, so a reload keeps server mode until a
// fresh coins_state arrives — the local daily bonus never runs
// twice for one day.
let _serverCoins = null;
let _synced = false;

function _syncMarker() {
  return _get(key(SERVER_SYNC_PREFIX)) === '1';
}

function _readCachedServerCoins() {
  const n = Number(_get(key(COINS_PREFIX)) || 0);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

export function isServerSynced() {
  return _synced || _syncMarker();
}

/** The server's balance for me, as last reported (coins_state).
 *  Null when the server has never reported one. */
export function getServerCoins() {
  if (_serverCoins != null) return _serverCoins;
  if (_syncMarker()) return _readCachedServerCoins();
  return null;
}

/**
 * Apply the server's balance (coins_state). This is the truth
 * from here on: the mirror, the cache, and the synced flag all
 * follow it, and the local daily bonus stops running.
 */
export function applyCoinsState(payload = {}) {
  const coins = Number(payload?.coins);
  if (!Number.isFinite(coins) || coins < 0) return getCoins();
  _serverCoins = Math.floor(coins);
  _synced = true;
  try {
    _set(key(COINS_PREFIX), String(_serverCoins));
    _set(key(SERVER_SYNC_PREFIX), '1');
  } catch {}
  return _serverCoins;
}

/** Test/support hook: forget the server sync (fresh wallet). */
export function _resetCoinsSyncForTest() {
  _serverCoins = null;
  _synced = false;
}

/**
 * The local balance to seed the server with on first contact
 * (get_coins). getCoins() applies today's daily bonus locally
 * first, so the seed already includes it and the server must
 * not pay it again — lastCheckin rides along so the server
 * records the day as paid.
 */
export function seedBalanceForSync() {
  const coins = getCoins();
  let lastCheckin = null;
  try {
    lastCheckin = _get(key(CHECKIN_PREFIX));
  } catch {}
  return { coins, lastCheckin };
}

/** Unique id for one logical spend, so a re-sent report or a
 *  re-sent buy_drink can never charge twice. */
export function nextPurchaseId() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return `p-${crypto.randomUUID()}`;
  } catch {}
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

// ---- spend-report outbox ------------------------------------------------
// Local spends the server has not recorded yet. Persisted per
// profile (a reload never loses a report); VillageScene flushes
// them with flushCoinReports(socket) on join and on an interval,
// and removes each one when coins_spend_result acks it.
function _loadReports() {
  try {
    const raw = _get(key(REPORTS_PREFIX));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((r) => r && typeof r.purchaseId === 'string') : [];
  } catch {
    return [];
  }
}

function _saveReports(reports) {
  try {
    _set(key(REPORTS_PREFIX), JSON.stringify(reports.slice(-MAX_QUEUED_REPORTS)));
  } catch {}
}

function _queueReport(report) {
  const reports = _loadReports();
  if (reports.some((r) => r.purchaseId === report.purchaseId)) return;
  reports.push(report);
  _saveReports(reports);
}

/** Test/support hook: the queued spend reports (copy). */
export function _getCoinReportsForTest() {
  return _loadReports();
}

/** Test/support hook: clear the queued spend reports. */
export function _clearCoinReportsForTest() {
  _saveReports([]);
}

/**
 * Send every queued spend report to the server (coins_spend).
 * Safe to call when offline — socket.io buffers the emits and
 * delivers them on reconnect; each report stays queued until
 * its coins_spend_result ack removes it. Returns how many
 * reports were sent.
 */
export function flushCoinReports(socket) {
  if (!socket?.emit) return 0;
  const reports = _loadReports();
  let sent = 0;
  for (const report of reports) {
    try {
      socket.emit('coins_spend', { ...report });
      sent += 1;
    } catch {}
  }
  return sent;
}

/** A coins_spend_result ack arrived: drop that report. */
export function ackCoinReport(purchaseId) {
  if (!purchaseId) return;
  const reports = _loadReports().filter((r) => r.purchaseId !== purchaseId);
  _saveReports(reports);
}

export function getCoins() {
  try {
    migrateLegacy();
    // Server-synced: the mirror IS the balance. No local daily
    // bonus here — the server pays +10 once per day (its own
    // last_checkin), and a local top-up would double-pay it.
    if (isServerSynced()) {
      if (_serverCoins != null) return _serverCoins;
      return _readCachedServerCoins();
    }
    // Daily check-in bonus (per profile)
    const lastCheckin = _get(key(CHECKIN_PREFIX));
    const today = todayString();
    let coins = Number(_get(key(COINS_PREFIX)) || 0);

    if (lastCheckin !== today) {
      coins += DAILY_BONUS;
      _set(key(COINS_PREFIX), String(coins));
      _set(key(CHECKIN_PREFIX), today);
    }
    return coins;
  } catch {
    return 0;
  }
}

/**
 * Spend coins. While server-synced the mirror moves at once
 * (the balance the player sees drops immediately) and — unless
 * opts.report is false (the caller emits its own server event
 * carrying the same purchaseId, e.g. buy_drink) — a spend
 * report is queued for the server, which deducts once per
 * purchaseId and answers coins_state. While offline the spend
 * is local-only and the report waits in the outbox.
 * opts: { report?: bool, reason?: string, purchaseId?: string }
 */
export function spendCoins(amount, opts = {}) {
  const current = getCoins();
  if (current < amount) return false;
  const next = current - amount;
  try {
    if (isServerSynced()) {
      _serverCoins = next;
      _set(key(COINS_PREFIX), String(next));
    } else {
      _set(key(COINS_PREFIX), String(next));
    }
  } catch {
    return false;
  }
  if (opts.report !== false) {
    _queueReport({
      purchaseId: opts.purchaseId || nextPurchaseId(),
      amount: Math.floor(Number(amount) || 0),
      reason: String(opts.reason || 'shop-spend').slice(0, 120),
    });
  }
  return true;
}

/**
 * Earn coins. While server-synced this only ever touches the
 * local mirror — the server never mints coins from a client
 * claim; server-paid earns arrive as coins_state and overwrite
 * the mirror. A 'refund' earn first cancels the matching
 * queued spend report (the spend never reached the server),
 * so a refunded shop buy costs nothing on either side. While
 * offline this is the old localStorage earn.
 */
export function earnCoins(amount, reason) {
  try {
    const current = getCoins();
    const delta = Math.floor(Number(amount) || 0);
    if (delta <= 0) return current;
    if (isServerSynced()) {
      if (String(reason || '').includes('refund')) {
        const reports = _loadReports();
        const idx = reports.findIndex((r) => Number(r.amount) === delta);
        if (idx >= 0) {
          reports.splice(idx, 1);
          _saveReports(reports);
        }
      }
      _serverCoins = current + delta;
      _set(key(COINS_PREFIX), String(_serverCoins));
      return _serverCoins;
    }
    _set(key(COINS_PREFIX), String(current + delta));
    return current + delta;
  } catch {
    return getCoins();
  }
}

export function awardNewPlaceVisit(placeId) {
  // Server-synced: the server pays +5 once per place
  // (place_visit) — a local award here would double-pay it.
  if (isServerSynced()) return getCoins();
  try {
    migrateLegacy();
    const visited = JSON.parse(_get(key(VISITED_PREFIX)) || '[]');
    if (!visited.includes(placeId)) {
      visited.push(placeId);
      _set(key(VISITED_PREFIX), JSON.stringify(visited));
      return earnCoins(NEW_PLACE_BONUS, 'new-place');
    }
  } catch {}
  return getCoins();
}

// Jukebox pricing
export const JUKEBOX_YOUTUBE_REQUEST_COST = 3;

// Bar pricing
export const BAR_DRINK_COST = 2;
