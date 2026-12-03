// coinQuestBadgeInventoryPersist.test.js — Coins / Quests / Badges /
// Pocket persistence v1
// (`sq-persistence-coins-quests-badges-pocket-v1`).
//
// Coins used to live ONLY in the browser's localStorage, quest
// progress ONLY in the server's memory, badges in memory plus
// each client's localStorage re-sync, and the pocket ONLY in
// localStorage. A server restart wiped quests (and the server's
// badge copy), a second device could resurrect badges, and the
// pocket never followed the player. All four now live in
// Postgres (player_coins + player_coin_ledger, quest_progress,
// player_badges, player_inventory), seeded once from the
// player's existing local state on first join — never wiped.
//
// These tests cover the persistence layer (server/coinPersist.js,
// questPersist.js, badgePersist.js, inventoryPersist.js) against
// a fake in-memory pool — no real Postgres needed — plus the
// client-side contracts (src/village/CoinWallet.js server-sync
// mirror + spend-report outbox, src/village/items.js rev-gated
// inventory apply). The socket.js wiring is pinned by
// source-content assertions at the bottom and verified by
// node --check + code read: socket.js boots a server on import
// and cannot run in vitest (same limitation as the other
// persistence kits).

import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  COINS_PERSIST_MARKER,
  PLAYER_COINS_TABLE,
  PLAYER_COIN_LEDGER_TABLE,
  PLAYER_COINS_TABLE_SQL,
  PLAYER_COIN_LEDGER_TABLE_SQL,
  DAILY_BONUS_COINS,
  NEW_PLACE_BONUS_COINS,
  clampCoins,
  todayStringUTC,
  normalizeCoinState,
  applyDailyBonusPure,
  applyPlaceVisitPure,
  loadCoins,
  saveCoins,
  seedCoins,
  recordLedgerEntry,
  loadLedgerKeys,
} from '../server/coinPersist.js';
import {
  QUEST_PERSIST_MARKER,
  QUEST_PROGRESS_TABLE,
  QUEST_PROGRESS_TABLE_SQL,
  normalizeQuestEntry,
  mergeQuestEntries,
  loadQuestProgress,
  saveQuestProgress,
  seedQuestProgress,
} from '../server/questPersist.js';
import {
  BADGE_PERSIST_MARKER,
  PLAYER_BADGES_TABLE,
  PLAYER_BADGES_TABLE_SQL,
  normalizeBadgeEnvelope,
  applyBadgesSync,
  loadBadges,
  saveBadges,
} from '../server/badgePersist.js';
import {
  INVENTORY_PERSIST_MARKER,
  PLAYER_INVENTORY_TABLE,
  PLAYER_INVENTORY_TABLE_SQL,
  KNOWN_ITEM_TYPES,
  sanitizeInventoryItem,
  sanitizeInventoryItems,
  normalizeInventoryState,
  applyInventorySync,
  loadInventory,
  saveInventory,
} from '../server/inventoryPersist.js';
import {
  COINS_PERSIST_MARKER_V1,
  isServerSynced,
  getServerCoins,
  applyCoinsState,
  _resetCoinsSyncForTest,
  seedBalanceForSync,
  nextPurchaseId,
  _getCoinReportsForTest,
  _clearCoinReportsForTest,
  flushCoinReports,
  ackCoinReport,
  getCoins,
  spendCoins,
  earnCoins,
  awardNewPlaceVisit,
} from '../src/village/CoinWallet.js';
import {
  _setInventoryForTest,
  getInventory,
  getInventoryForSync,
  applyInventoryState,
  onInventoryChange,
  addItem,
} from '../src/village/items.js';

// Tiny in-memory stand-in for a pg Pool: one store per table,
// answering only the queries the persistence layer issues.
function makeFakePool() {
  const coins = new Map(); // playerId -> { coins, last_checkin, visited_places: [] }
  const ledger = new Map(); // playerId -> Map(idemKey -> amount)
  const quests = new Map(); // playerId -> Map(questId -> entry)
  const badges = new Map(); // playerId -> envelope object
  const inventory = new Map(); // playerId -> envelope object
  const queries = [];
  return {
    store: { coins, ledger, quests, badges, inventory },
    queries,
    async query(text, params = []) {
      queries.push({ text, params });
      const sql = String(text);
      const player = params[0];

      // ---- player_coins ----
      if (/SELECT coins, last_checkin, visited_places FROM player_coins/i.test(sql)) {
        const row = coins.get(player);
        return { rows: row ? [{ ...row }] : [] };
      }
      if (/INSERT INTO player_coins/i.test(sql)) {
        const isSeed = /ON CONFLICT \(player_id\) DO NOTHING/i.test(sql);
        if (isSeed) {
          if (!coins.has(player)) {
            coins.set(player, {
              coins: params[1],
              last_checkin: params[2],
              visited_places: JSON.parse(params[3] || '[]'),
            });
          }
          return { rows: [] };
        }
        coins.set(player, {
          coins: params[1],
          last_checkin: params[2],
          visited_places: JSON.parse(params[3] || '[]'),
        });
        return { rows: [] };
      }

      // ---- player_coin_ledger ----
      if (/INSERT INTO player_coin_ledger/i.test(sql)) {
        const keys = ledger.get(player) || new Map();
        ledger.set(player, keys);
        if (keys.has(params[1])) return { rows: [] }; // ON CONFLICT DO NOTHING
        keys.set(params[1], params[2]);
        return { rows: [{ idem_key: params[1] }] };
      }
      if (/SELECT idem_key FROM player_coin_ledger/i.test(sql)) {
        const keys = ledger.get(player) || new Map();
        return { rows: [...keys.keys()].map((idem_key) => ({ idem_key })) };
      }

      // ---- quest_progress ----
      if (/SELECT quest_id, count, completed, completed_at, extra FROM quest_progress/i.test(sql)) {
        const map = quests.get(player) || new Map();
        return {
          rows: [...map.entries()].map(([quest_id, e]) => ({
            quest_id,
            count: e.count,
            completed: e.completed,
            completed_at: e.completedAt,
            extra: e.extra,
          })),
        };
      }
      if (/INSERT INTO quest_progress/i.test(sql)) {
        const map = quests.get(player) || new Map();
        quests.set(player, map);
        const isSeed = /ON CONFLICT \(player_id, quest_id\) DO NOTHING/i.test(sql);
        if (isSeed && map.has(params[1])) return { rows: [] };
        map.set(params[1], {
          count: params[2],
          completed: params[3],
          completedAt: params[4],
          extra: JSON.parse(params[5] || '{}'),
        });
        return { rows: isSeed ? [{ quest_id: params[1] }] : [] };
      }

      // ---- player_badges ----
      if (/SELECT data FROM player_badges/i.test(sql)) {
        const env = badges.get(player);
        return { rows: env ? [{ data: env }] : [] };
      }
      if (/INSERT INTO player_badges/i.test(sql)) {
        badges.set(player, JSON.parse(params[1]));
        return { rows: [] };
      }

      // ---- player_inventory ----
      if (/SELECT data FROM player_inventory/i.test(sql)) {
        const env = inventory.get(player);
        return { rows: env ? [{ data: env }] : [] };
      }
      if (/INSERT INTO player_inventory/i.test(sql)) {
        inventory.set(player, JSON.parse(params[1]));
        return { rows: [] };
      }

      throw new Error('unexpected query: ' + sql);
    },
  };
}

function makeLocalStorageStub() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

function makeFakeSocket() {
  const emitted = [];
  return {
    emitted,
    emit(event, payload) { emitted.push({ event, payload }); },
  };
}

beforeEach(() => {
  globalThis.localStorage = makeLocalStorageStub();
  _resetCoinsSyncForTest();
  _clearCoinReportsForTest();
  _setInventoryForTest({ items: [], hasBag: false, rev: 0 });
  onInventoryChange(null);
});

// ---------------------------------------------------------------- coins
describe('coins persistence (player_coins + player_coin_ledger)', () => {
  it('seeds once from the localStorage balance and never overwrites it', async () => {
    const pool = makeFakePool();
    // A player with 200 coins on 2D must still have 200 after this kit.
    const seeded = await seedCoins(pool, 'player-1', 200, null);
    expect(seeded.coins).toBe(200);
    // A later claim (fresh browser, different balance) is ignored.
    const again = await seedCoins(pool, 'player-1', 500, null);
    expect(again.coins).toBe(200);
    expect((await loadCoins(pool, 'player-1')).coins).toBe(200);
  });

  it('a zero/negative claim seeds nothing and creates no row', async () => {
    const pool = makeFakePool();
    expect(await seedCoins(pool, 'player-2', 0, null)).toBeNull();
    expect(await seedCoins(pool, 'player-2', -40, null)).toBeNull();
    expect(await loadCoins(pool, 'player-2')).toBeNull();
  });

  it('save/load round-trips the balance, last check-in and visited places', async () => {
    const pool = makeFakePool();
    await saveCoins(pool, 'player-3', {
      coins: 87,
      lastCheckin: '2026-12-03',
      visitedPlaces: ['agora-houston', 'shepherd-park'],
    });
    const loaded = await loadCoins(pool, 'player-3');
    expect(loaded.coins).toBe(87);
    expect(loaded.lastCheckin).toBe('2026-12-03');
    expect(loaded.visitedPlaces).toEqual(['agora-houston', 'shepherd-park']);
  });

  it('clamps balances to 0..100000', () => {
    expect(clampCoins(999999)).toBe(100000);
    expect(clampCoins(-5)).toBe(0);
    expect(clampCoins(42)).toBe(42);
  });

  it('daily bonus pays +10 once per day, never twice', () => {
    const today = '2026-12-03';
    const first = applyDailyBonusPure({ coins: 50, lastCheckin: '2026-12-02', visitedPlaces: [] }, today);
    expect(first.coins).toBe(50 + DAILY_BONUS_COINS);
    expect(first.lastCheckin).toBe(today);
    expect(applyDailyBonusPure(first, today)).toBeNull();
    expect(DAILY_BONUS_COINS).toBe(10);
  });

  it('a new-place visit pays +5 once per place', () => {
    const first = applyPlaceVisitPure({ coins: 0, lastCheckin: null, visitedPlaces: [] }, 'agora-houston');
    expect(first.coins).toBe(NEW_PLACE_BONUS_COINS);
    expect(first.visitedPlaces).toEqual(['agora-houston']);
    expect(applyPlaceVisitPure(first, 'agora-houston')).toBeNull();
    expect(applyPlaceVisitPure(first, 'shepherd-park').coins).toBe(2 * NEW_PLACE_BONUS_COINS);
    expect(NEW_PLACE_BONUS_COINS).toBe(5);
  });

  it('the ledger is exactly-once: a re-sent earn or spend applies once', async () => {
    const pool = makeFakePool();
    // Quest reward re-sent (double emit / retry): first records, second is a no-op.
    expect(await recordLedgerEntry(pool, 'player-4', 'quest:duck-roundup', 5, 'quest')).toBe(true);
    expect(await recordLedgerEntry(pool, 'player-4', 'quest:duck-roundup', 5, 'quest')).toBe(false);
    // A drink charge re-sent the same way.
    expect(await recordLedgerEntry(pool, 'player-4', 'drink:p-abc', -2, 'bar-drink')).toBe(true);
    expect(await recordLedgerEntry(pool, 'player-4', 'drink:p-abc', -2, 'bar-drink')).toBe(false);
    // A different key still pays.
    expect(await recordLedgerEntry(pool, 'player-4', 'quest:cat-cuddles', 3, 'quest')).toBe(true);
    const keys = await loadLedgerKeys(pool, 'player-4');
    expect([...keys].sort()).toEqual(['drink:p-abc', 'quest:cat-cuddles', 'quest:duck-roundup']);
  });

  it('a restart cannot re-pay: ledger keys reload from the table', async () => {
    const pool = makeFakePool();
    await recordLedgerEntry(pool, 'player-5', 'daily:2026-12-03', 10, 'daily-bonus');
    // Simulate a server reload: a fresh in-memory set, reloaded from Postgres.
    const reloaded = await loadLedgerKeys(pool, 'player-5');
    expect(reloaded.has('daily:2026-12-03')).toBe(true);
    expect(await recordLedgerEntry(pool, 'player-5', 'daily:2026-12-03', 10, 'daily-bonus')).toBe(false);
  });

  it('helpers are no-ops without a pool and never throw', async () => {
    expect(await loadCoins(null, 'player-6')).toBeNull();
    expect(await saveCoins(null, 'player-6', { coins: 10 })).toBe(false);
    expect(await seedCoins(null, 'player-6', 10)).toBeNull();
    expect(await loadLedgerKeys(null, 'player-6')).toEqual(new Set());
  });

  it('table names and SQL match the migration', () => {
    expect(PLAYER_COINS_TABLE).toBe('player_coins');
    expect(PLAYER_COIN_LEDGER_TABLE).toBe('player_coin_ledger');
    expect(PLAYER_COINS_TABLE_SQL).toContain('CREATE TABLE IF NOT EXISTS player_coins');
    expect(PLAYER_COIN_LEDGER_TABLE_SQL).toContain('PRIMARY KEY (player_id, idem_key)');
  });
});

// ---------------------------------------------------------------- quests
describe('quest persistence (quest_progress)', () => {
  it('save/load round-trips counts, completion and extra', async () => {
    const pool = makeFakePool();
    await saveQuestProgress(pool, 'player-1', 'duck-roundup', {
      count: 2, completed: false, completedAt: null, extra: { ducks: ['d1', 'd2'] },
    });
    const loaded = await loadQuestProgress(pool, 'player-1');
    expect(loaded['duck-roundup'].count).toBe(2);
    expect(loaded['duck-roundup'].extra.ducks).toEqual(['d1', 'd2']);
    await saveQuestProgress(pool, 'player-1', 'duck-roundup', {
      count: 3, completed: true, completedAt: 1700000000000, extra: {},
    });
    const done = await loadQuestProgress(pool, 'player-1');
    expect(done['duck-roundup'].completed).toBe(true);
    expect(done['duck-roundup'].completedAt).toBe(1700000000000);
  });

  it('seeding never moves a stored row, and skips zero-count claims', async () => {
    const pool = makeFakePool();
    await saveQuestProgress(pool, 'player-2', 'cat-cuddles', {
      count: 3, completed: true, completedAt: 1700000000000, extra: {},
    });
    // A stale client claim with a LOWER count must not rewind progress.
    const seeded = await seedQuestProgress(pool, 'player-2', {
      'cat-cuddles': { count: 1, completed: false, completedAt: null, extra: {} },
      'wanderer': { count: 2, completed: false, completedAt: null, extra: {} },
      'first-steps': { count: 0, completed: false, completedAt: null, extra: {} },
    });
    expect(seeded).toEqual(['wanderer']);
    const loaded = await loadQuestProgress(pool, 'player-2');
    expect(loaded['cat-cuddles'].count).toBe(3);
    expect(loaded['cat-cuddles'].completed).toBe(true);
    expect(loaded['wanderer'].count).toBe(2);
    expect(loaded['first-steps']).toBeUndefined();
  });

  it('merge takes the max count and a completed quest never un-completes', () => {
    const merged = mergeQuestEntries(
      { count: 3, completed: true, completedAt: 1000, extra: { rooms: ['a'] } },
      { count: 1, completed: false, completedAt: null, extra: { rooms: ['b'] } },
    );
    expect(merged.count).toBe(3);
    expect(merged.completed).toBe(true);
    expect(merged.completedAt).toBe(1000);
    expect(merged.extra.rooms).toEqual(['a', 'b']);
    const other = mergeQuestEntries(
      { count: 1, completed: false, completedAt: null, extra: {} },
      { count: 2, completed: true, completedAt: 2000, extra: {} },
    );
    expect(other.count).toBe(2);
    expect(other.completed).toBe(true);
  });

  it('table name and SQL match the migration', () => {
    expect(QUEST_PROGRESS_TABLE).toBe('quest_progress');
    expect(QUEST_PROGRESS_TABLE_SQL).toContain('PRIMARY KEY (player_id, quest_id)');
  });
});

// ---------------------------------------------------------------- badges
describe('badge persistence (player_badges)', () => {
  it('an unseeded claim is adopted once and marks the envelope seeded', () => {
    const res = applyBadgesSync(null, { 'duck-roundup': 1700000000000, 'cat-cuddles': null });
    expect(res.seeded).toBe(true);
    expect(res.badges['duck-roundup']).toBe(1700000000000);
    expect(res.badges['cat-cuddles']).toBeNull();
  });

  it('after seeding, a client claim is ignored — no resurrection', () => {
    const stored = { badges: { 'duck-roundup': 1700000000000 }, seeded: true, removed: [] };
    const res = applyBadgesSync(stored, { 'duck-roundup': 1700000000000, 'cat-cuddles': 1700000001000 });
    expect(res.badges).toEqual({ 'duck-roundup': 1700000000000 });
    expect(res.badges['cat-cuddles']).toBeUndefined();
  });

  it('a removed badge is never adopted, even before seeding', () => {
    const stored = { badges: {}, seeded: false, removed: ['cat-cuddles'] };
    const res = applyBadgesSync(stored, { 'cat-cuddles': 1700000000000, 'duck-roundup': 1700000000000 });
    expect(res.badges['cat-cuddles']).toBeUndefined();
    expect(res.badges['duck-roundup']).toBe(1700000000000);
    expect(res.removed).toEqual(['cat-cuddles']);
  });

  it('server backfill still adds badges after seeding (quest-progress recovery)', () => {
    const stored = { badges: {}, seeded: true, removed: [] };
    const res = applyBadgesSync(stored, { 'cat-cuddles': 1700000000000 }, { 'wanderer': 1700000002000 });
    expect(res.badges).toEqual({ 'wanderer': 1700000002000 });
  });

  it('a stale client cannot resurrect a removed badge after a restart', async () => {
    const pool = makeFakePool();
    // The server's stored envelope says: seeded, cat-cuddles removed.
    await saveBadges(pool, 'player-1', {
      badges: { 'duck-roundup': 1700000000000 },
      seeded: true,
      removed: ['cat-cuddles'],
    });
    const loaded = await loadBadges(pool, 'player-1');
    expect(loaded.seeded).toBe(true);
    expect(loaded.removed).toEqual(['cat-cuddles']);
    // The stale device re-syncs its old local record, which still has cat-cuddles.
    const res = applyBadgesSync(loaded, {
      'duck-roundup': 1700000000000,
      'cat-cuddles': 1700000000000,
    });
    expect(res.badges['cat-cuddles']).toBeUndefined();
    expect(res.badges['duck-roundup']).toBe(1700000000000);
  });

  it('save/load round-trips the envelope, and a legacy bare map reads as seeded', async () => {
    const pool = makeFakePool();
    await saveBadges(pool, 'player-2', {
      badges: { 'wanderer': 1700000000000 }, seeded: true, removed: [],
    });
    expect((await loadBadges(pool, 'player-2')).badges).toEqual({ 'wanderer': 1700000000000 });
    expect(normalizeBadgeEnvelope({ 'wanderer': 1700000000000 }).seeded).toBe(true);
    expect(normalizeBadgeEnvelope(null)).toEqual({ badges: {}, seeded: false, removed: [] });
  });

  it('table name and SQL match the migration', () => {
    expect(PLAYER_BADGES_TABLE).toBe('player_badges');
    expect(PLAYER_BADGES_TABLE_SQL).toContain('CREATE TABLE IF NOT EXISTS player_badges');
  });
});

// ------------------------------------------------------- pocket / bag
describe('pocket/bag persistence (player_inventory)', () => {
  it('sanitising drops unknown types, dedupes by id and caps at 20', () => {
    expect(sanitizeInventoryItem({ id: 'x', type: 'not-a-type' })).toBeNull();
    expect(sanitizeInventoryItem({ id: '', type: 'food' })).toBeNull();
    expect(sanitizeInventoryItem({ id: 'b1', type: 'food', breadKind: 'sourdough' })).toMatchObject({ id: 'b1', type: 'food', breadKind: 'sourdough' });
    const many = Array.from({ length: 25 }, (_, i) => ({ id: `b${i}`, type: 'food' }));
    expect(sanitizeInventoryItems(many)).toHaveLength(20);
    const dupes = sanitizeInventoryItems([
      { id: 'b1', type: 'food' },
      { id: 'b1', type: 'food' },
      { id: 'b2', type: 'food' },
    ]);
    expect(dupes.map((i) => i.id)).toEqual(['b1', 'b2']);
  });

  it('a first claim seeds the row (rev at least 1)', () => {
    const res = applyInventorySync(null, {
      items: [{ id: 'b1', type: 'food' }], hasBag: false, rev: 0,
    });
    expect(res.accepted).toBe(true);
    expect(res.state.items).toHaveLength(1);
    expect(res.state.rev).toBeGreaterThanOrEqual(1);
  });

  it('a newer claim wins and the bag flag OR-merges (once a bag, always a bag)', () => {
    const res = applyInventorySync(
      { items: [], hasBag: true, rev: 5 },
      { items: [{ id: 'b1', type: 'food' }], hasBag: false, rev: 6 },
    );
    expect(res.accepted).toBe(true);
    expect(res.state.hasBag).toBe(true);
    expect(res.state.items).toHaveLength(1);
  });

  it('a stale claim (rev behind) is rejected and the stored state stands', () => {
    const stored = { items: [{ id: 'b1', type: 'food' }], hasBag: true, rev: 7 };
    const res = applyInventorySync(stored, {
      items: [], hasBag: false, rev: 3,
    });
    expect(res.accepted).toBe(false);
    expect(res.state).toEqual(stored);
  });

  it('pocket contents survive a simulated restart and follow the player', async () => {
    const pool = makeFakePool();
    const pocket = {
      items: [
        { id: 'b1', type: 'food', breadKind: 'sourdough' },
        { id: 'p1', type: 'puzzle-piece', pieceId: 3 },
      ],
      hasBag: true,
      rev: 4,
    };
    await saveInventory(pool, 'player-1', pocket);
    // A new device / a post-restart server loads the same pocket.
    const loaded = await loadInventory(pool, 'player-1');
    expect(loaded.hasBag).toBe(true);
    expect(loaded.rev).toBe(4);
    expect(loaded.items.map((i) => i.id)).toEqual(['b1', 'p1']);
  });

  it('table name and SQL match the migration', () => {
    expect(PLAYER_INVENTORY_TABLE).toBe('player_inventory');
    expect(PLAYER_INVENTORY_TABLE_SQL).toContain('CREATE TABLE IF NOT EXISTS player_inventory');
  });
});

// ------------------------------------------------------- client CoinWallet
describe('CoinWallet server-sync contract', () => {
  it('a fresh wallet pays the local daily +10 once, then the seed carries it', () => {
    expect(getCoins()).toBe(10);
    expect(getCoins()).toBe(10);
    const seed = seedBalanceForSync();
    expect(seed.coins).toBe(10);
    expect(seed.lastCheckin).toBe(todayStringUTC());
  });

  it('applyCoinsState is the truth: the mirror follows the server, no local daily', () => {
    applyCoinsState({ coins: 200 });
    expect(isServerSynced()).toBe(true);
    expect(getCoins()).toBe(200);
    expect(getServerCoins()).toBe(200);
    // A second getCoins does NOT add another daily +10.
    expect(getCoins()).toBe(200);
  });

  it('a synced spend moves the mirror and queues a report; the ack clears it', () => {
    applyCoinsState({ coins: 100 });
    const purchaseId = nextPurchaseId();
    expect(spendCoins(20, { reason: 'bag', purchaseId })).toBe(true);
    expect(getCoins()).toBe(80);
    const reports = _getCoinReportsForTest();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ purchaseId, amount: 20, reason: 'bag' });
    const socket = makeFakeSocket();
    expect(flushCoinReports(socket)).toBe(1);
    expect(socket.emitted[0]).toEqual({ event: 'coins_spend', payload: reports[0] });
    // Flushing again re-sends until the ack arrives (at-least-once);
    // the server dedupes by purchaseId.
    expect(flushCoinReports(socket)).toBe(1);
    ackCoinReport(purchaseId);
    expect(_getCoinReportsForTest()).toHaveLength(0);
    expect(flushCoinReports(socket)).toBe(0);
  });

  it('a spend with report:false (buy_drink) queues nothing', () => {
    applyCoinsState({ coins: 100 });
    expect(spendCoins(2, { report: false, reason: 'bar-drink', purchaseId: nextPurchaseId() })).toBe(true);
    expect(getCoins()).toBe(98);
    expect(_getCoinReportsForTest()).toHaveLength(0);
  });

  it('a refund earn first cancels the matching queued spend report', () => {
    applyCoinsState({ coins: 100 });
    const purchaseId = nextPurchaseId();
    spendCoins(20, { reason: 'bag', purchaseId });
    expect(_getCoinReportsForTest()).toHaveLength(1);
    // The refund cancels the report (the spend never reached the
    // server) and restores the mirror.
    expect(earnCoins(20, 'bag-refund')).toBe(100);
    expect(_getCoinReportsForTest()).toHaveLength(0);
  });

  it('a synced earn only touches the mirror — the server never mints from a claim', () => {
    applyCoinsState({ coins: 50 });
    expect(earnCoins(5, 'quest-reward')).toBe(55);
    expect(_getCoinReportsForTest()).toHaveLength(0);
  });

  it('a new-place visit is a no-op while synced (the server pays it)', () => {
    applyCoinsState({ coins: 50 });
    expect(awardNewPlaceVisit('agora-houston')).toBe(50);
  });

  it('purchase ids are unique', () => {
    const ids = new Set(Array.from({ length: 50 }, () => nextPurchaseId()));
    expect(ids.size).toBe(50);
  });
});

// ------------------------------------------------------- client items.js
describe('items.js inventory sync contract', () => {
  it('rev increments on every local save', () => {
    const first = getInventoryForSync();
    addItem({ id: 'b1', type: 'food' });
    const second = getInventoryForSync();
    expect(second.rev).toBe(first.rev + 1);
    expect(second.items.map((i) => i.id)).toContain('b1');
  });

  it('applyInventoryState ignores a stale server state and applies a newer one', () => {
    addItem({ id: 'b1', type: 'food' });
    const local = getInventoryForSync();
    // A stale in-flight ack (rev behind) must not clobber the local pocket.
    expect(applyInventoryState({ items: [], hasBag: false, rev: local.rev - 1 }).applied).toBe(false);
    expect(getInventory().items.map((i) => i.id)).toContain('b1');
    // A newer server state wins.
    expect(applyInventoryState({
      items: [{ id: 'b2', type: 'food' }], hasBag: true, rev: local.rev + 1,
    }).applied).toBe(true);
    expect(getInventory().items.map((i) => i.id)).toEqual(['b2']);
    expect(getInventory().hasBag).toBe(true);
  });

  it('the change listener fires on local mutations, never on a server apply', () => {
    const seen = [];
    onInventoryChange((state) => seen.push(state.rev));
    addItem({ id: 'b1', type: 'food' });
    expect(seen).toHaveLength(1);
    applyInventoryState({ items: [], hasBag: false, rev: getInventory().rev + 1 });
    expect(seen).toHaveLength(1);
  });
});

// ------------------------------------------------------- socket wiring pins
describe('socket.js wiring (source-content pins)', () => {
  const socketSrc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../server/socket.js'), 'utf8');

  it('initDb creates all five new tables on server start', () => {
    for (const name of [
      'PLAYER_COINS_TABLE_SQL',
      'PLAYER_COIN_LEDGER_TABLE_SQL',
      'QUEST_PROGRESS_TABLE_SQL',
      'PLAYER_BADGES_TABLE_SQL',
      'PLAYER_INVENTORY_TABLE_SQL',
    ]) {
      expect(socketSrc).toContain(name);
    }
  });

  it('registers the new coin / quest / badge / inventory handlers', () => {
    for (const handler of [
      "socket.on('get_coins'",
      "socket.on('place_visit'",
      "socket.on('coins_spend'",
      "socket.on('pet_duck'",
      "socket.on('quest_sync'",
      "socket.on('get_inventory'",
      "socket.on('inventory_sync'",
    ]) {
      expect(socketSrc).toContain(handler);
    }
  });

  it('answers spends and drinks with results, and charges krampus server-side', () => {
    expect(socketSrc).toContain("'coins_spend_result'");
    expect(socketSrc).toContain("'drink_result'");
    expect(socketSrc).toContain("'krampus-buy'");
    expect(socketSrc).toContain('serverSpendCoins(userId, 50');
  });

  it('server-pays quest rewards and group rewards through the ledger', () => {
    expect(socketSrc).toContain('serverEarnCoins(userId, def.rewardCoins, `quest-${questId}`, `quest:${questId}`)');
    expect(socketSrc).toContain("`puzzle:${roomId}:${room.state.round}`");
    expect(socketSrc).toContain("`tree-hang:${roomId}:${res.tree}:${myCount}`");
    expect(socketSrc).toContain("`light-hang:${roomId}:${myCount}`");
    expect(socketSrc).toContain("`snow-add:${roomId}:${myCount}`");
    expect(socketSrc).toContain("`hat-place:${userId}`");
    expect(socketSrc).toContain("`present:${userId}:${today}`");
    expect(socketSrc).toContain('`hungry-cat:${String(res.state.windowId');
    expect(socketSrc).toContain("`jukebox:${song.id}`");
    expect(socketSrc).toContain("`layout-approved:${req.params.id}`");
  });

  it('refuses a spend the balance cannot cover', () => {
    expect(socketSrc).toContain("if (state.coins < cost)");
    expect(socketSrc).toContain("'not-enough-coins'");
  });

  it('no client file still earns coins locally on a server-paid path', () => {
    const clientFiles = [
      'QuestManager.js',
      'CafeCat.js',
      'DuckPond.js',
      'PuzzleQuest.js',
      'TrimTreeQuest.js',
      'ChristmasLightsQuest.js',
      'SnowmanQuest.js',
      'SantaHatSystem.js',
      'SantasPresentSystem.js',
      'VillageScene.js',
      'JukeboxPanel.jsx',
      'ModQueuePanel.jsx',
      'KrampusDollSystem.js',
    ];
    for (const file of clientFiles) {
      const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../src/village', file), 'utf8');
      const codeLines = src.split('\n').filter((line) => !line.trim().startsWith('//'));
      expect(codeLines.join('\n')).not.toContain('earnCoins(');
    }
  });

  it('every changed source file carries the v1 marker', () => {
    for (const marker of [
      COINS_PERSIST_MARKER,
      QUEST_PERSIST_MARKER,
      BADGE_PERSIST_MARKER,
      INVENTORY_PERSIST_MARKER,
      COINS_PERSIST_MARKER_V1,
    ]) {
      expect(marker).toBe('sq-persistence-coins-quests-badges-pocket-v1');
    }
    expect(socketSrc).toContain('sq-persistence-coins-quests-badges-pocket-v1');
  });
});
