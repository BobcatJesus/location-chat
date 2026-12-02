// lightState.js — shared Christmas Lights rules (Christmas Lights v1,
// `sq-christmas-lights-v1`; v1.1 `sq-christmas-lights-v1.1` — hang range
// 170 -> 100, see LIGHTS_HANG_RANGE; v1.2 `sq-christmas-multi-v1.2` —
// every hang counts, the one-per-person rule is gone; v1.4
// `sq-christmas-lights-v1.4` — the bulb lights nearest to where the
// player hung it: state carries `lit`, the slot indices in the order
// they lit, instead of lighting slots[0..counted) no matter where
// the player stood).
//
// Pure logic, no Phaser and no Node APIs, so BOTH sides import it:
//   - server/socket.js (canonical room state, validates every hang)
//   - src/village/ChristmasLightsQuest.js (local fallback + instant
//     feedback when the socket is down)
//
// The quest: a box of FREE light strings sits in the south-east
// corner of Agora. Take one, walk to the north wall above the
// coffee bar, hang it. 25 counted strings light the room — the
// bulbs appear along the walls as more strings go up. One
// room, one round: when the 25th counted string lands, the room
// is fully lit (the counter-front strand switches on too) and the
// quest is done for the venue until a server restart wipes the
// in-memory state.
//
// MULTI-HANG (v1.2, `sq-christmas-multi-v1.2` — user decision):
// every hang counts toward the 25, no per-person cap. There are
// not 25 users yet to finish a room the old way, so a few players
// hanging several strings each can light the room. `contributors`
// still lists everyone who hung at least once (the badge list);
// `hungBy` counts each player's total hangs (the per-hang coin
// payment reads it). There is no `extras` concept any more —
// counted IS the total hangs, and every hang renders a counted
// bulb in its slot.
//
// This mirrors Trim the Tree (treeState.js) exactly, minus the
// second tree: the tree has two rounds per venue, the lights have
// one. The state is in-memory only in v1 (a server restart wipes
// it, exactly like the tree before `sq-tree-persist-v1`) — a
// persistence piece can follow the same pattern later.

export const LIGHTS_ID = 'christmas-lights';
export const LIGHTS_MARKER_V1 = 'sq-christmas-lights-v1';
export const LIGHTS_TOTAL = 25; // counted strings that light the room
export const LIGHTS_REWARD_COINS = 5; // same as Trim the Tree / Group Puzzle
export const LIGHTS_BOX_TAKE_RANGE = 140; // px from the box to take a string
// v1.1 (`sq-christmas-lights-v1.1`): was 170 — that covered the whole
// coffee-bar front AND the nearby tables, so the hang prompt appeared
// (and the hang landed) while the player was still out by the tables.
// 100 covers standing at the bar front (~50-70px from the spot) and
// excludes the tables (~150px+). Changeable. Single source: both the
// E-key/mobile-button check (nearestHangSpot) and the click check
// (hangTapAt) read this constant, so one change covers both paths.
export const LIGHTS_HANG_RANGE = 100; // px from the hang spot to hang it

// Fill stages for the room, by counted strings.
// Stage 0 covers 0-1 counted: the first string alone leaves the
// walls looking bare — the strands fill in only as more strings
// go up. Individual counted bulbs still render in their slots
// from the first hang (that is the feedback that a hang worked);
// the STAGE is what stays bare.
export const LIGHTS_STAGE_THRESHOLDS = [2, 7, 13, 19, 25];

/** Fill stage 0..5 for `counted` counted strings. */
export function lightsStage(counted) {
  const c = Number(counted) || 0;
  let stage = 0;
  for (const t of LIGHTS_STAGE_THRESHOLDS) {
    if (c >= t) stage += 1;
  }
  return stage;
}

// Bulb slots on the walls: absolute room coordinates (the room is
// 1200x700, boundary 200..1100 x 200..650 — Agora Shrink + Walls v1,
// `sq-agora-shrink-walls-v1`). 25 slots, one per counted string,
// spread along the north wall (above the coffee bar, two strands),
// then the west wall, so the room lights up evenly as the count
// grows. The room has no east wall (south and east stay open,
// dollhouse view), so the old east-wall strand moved to a second
// north-wall strand above the bar. Deterministic — every client
// renders the same slots.
export const LIGHTS_BULB_SLOTS = [
  // North wall (above the coffee bar), 10 bulbs, slight sag.
  { x: 280, y: 120 }, { x: 360, y: 132 }, { x: 440, y: 120 }, { x: 520, y: 132 },
  { x: 600, y: 120 }, { x: 680, y: 132 }, { x: 760, y: 120 }, { x: 840, y: 132 },
  { x: 920, y: 120 }, { x: 1000, y: 132 },
  // North wall, second strand just above the bar, 7 bulbs.
  { x: 320, y: 185 }, { x: 420, y: 185 }, { x: 520, y: 185 }, { x: 620, y: 185 },
  { x: 720, y: 185 }, { x: 820, y: 185 }, { x: 920, y: 185 },
  // West wall, 8 bulbs (x 170 — east of the door and window, which
  // hang on the same wall).
  { x: 170, y: 250 }, { x: 170, y: 300 }, { x: 170, y: 350 }, { x: 170, y: 400 },
  { x: 170, y: 450 }, { x: 170, y: 500 }, { x: 170, y: 550 }, { x: 170, y: 600 },
];

// Bulb colours cycle so the strands are not 25 identical dots.
export const LIGHTS_BULB_COLORS = [0xfef08a, 0xef4444, 0x3b82f6, 0x22c55e, 0xec4899, 0xf97316];

/** Colour for bulb slot `index` (0-based). */
export function bulbColor(index) {
  const i = Number(index) || 0;
  return LIGHTS_BULB_COLORS[i % LIGHTS_BULB_COLORS.length];
}

export function createLightState() {
  return {
    counted: 0, // strings hung (0..25) — the X/25 number; every hang counts (v1.2)
    // v1.4 (`sq-christmas-lights-v1.4`): the slot indices that are
    // lit, in the order they lit — the bulb appears nearest to where
    // its string was hung, so a corner hang lights a corner bulb,
    // not slot 0 on the far north wall. counted === lit.length.
    lit: [],
    contributors: [], // user ids who hung at least once (the badge list)
    hungBy: {}, // userId -> total hangs (per-hang coin payment reads this)
    completed: false,
    completedAt: 0, // Date.now() when the 25th counted string landed
  };
}

/** Is the room fully lit? */
export function isLightsComplete(state) {
  return Boolean(state?.completed) || (Number(state?.counted) || 0) >= LIGHTS_TOTAL;
}

/** Progress for the tracker: { counted, total, completed }. */
export function lightsProgress(state) {
  const s = state || createLightState();
  return {
    counted: Math.max(0, Math.min(LIGHTS_TOTAL, Number(s.counted) || 0)),
    total: LIGHTS_TOTAL,
    completed: isLightsComplete(s),
  };
}

/** Plain JSON copy safe to send over the socket. */
export function serializeLightState(state) {
  const s = state || createLightState();
  const counted = Math.max(0, Math.min(LIGHTS_TOTAL, Number(s.counted) || 0));
  return {
    counted,
    // v1.4 (`sq-christmas-lights-v1.4`): the lit slot indices ride
    // with the state, so every client draws the same bulbs.
    lit: repairLit(counted, s.lit),
    contributors: [...new Set((s.contributors || []).map((u) => String(u)).filter(Boolean))].slice(0, 50),
    hungBy: Object.fromEntries(
      Object.entries(s.hungBy || {})
        .filter(([u, n]) => u && Number.isFinite(Number(n)) && Number(n) > 0)
        .slice(0, 50),
    ),
    completed: Boolean(s.completed),
    completedAt: Number(s.completedAt) || 0,
    total: LIGHTS_TOTAL,
  };
}

/**
 * Repair a `lit` list against `counted`: keep the valid, distinct,
 * in-range indices in their order, then fill any shortfall with
 * the first unlit slots in the old fixed order (0, 1, 2, ...).
 * That fill is also what an old state without `lit` at all repairs
 * to — its bulbs keep the old fixed-order look. Always returns
 * exactly `counted` entries. v1.4 (`sq-christmas-lights-v1.4`).
 */
function repairLit(counted, rawLit) {
  const lit = [];
  if (Array.isArray(rawLit)) {
    for (const n of rawLit) {
      const i = Number(n);
      if (Number.isInteger(i) && i >= 0 && i < LIGHTS_TOTAL && !lit.includes(i)) lit.push(i);
    }
  }
  for (let i = 0; lit.length < counted && i < LIGHTS_TOTAL; i++) {
    if (!lit.includes(i)) lit.push(i);
  }
  return lit.slice(0, counted);
}

/** Validate an incoming state object (never trust the wire). */
export function parseLightState(raw) {
  const s = createLightState();
  if (!raw || typeof raw !== 'object') return s;
  s.counted = Math.max(0, Math.min(LIGHTS_TOTAL, Number(raw.counted) || 0));
  // v1.2 (`sq-christmas-multi-v1.2`): `extras` no longer exists —
  // a legacy row carrying it is simply ignored.
  if (Array.isArray(raw.contributors)) {
    s.contributors = [...new Set(raw.contributors.map((u) => String(u)).filter(Boolean))].slice(0, 50);
  }
  if (raw.hungBy && typeof raw.hungBy === 'object') {
    for (const [u, n] of Object.entries(raw.hungBy)) {
      if (!u || !Number.isFinite(Number(n)) || Number(n) <= 0) continue;
      s.hungBy[u] = Math.min(999, Number(n));
    }
  }
  s.completed = Boolean(raw.completed) || s.counted >= LIGHTS_TOTAL;
  if (Number.isFinite(Number(raw.completedAt))) s.completedAt = Number(raw.completedAt);
  // A completed room's counted number is always the full 25 — a
  // wire state that claims "complete" with fewer is repaired.
  if (s.completed) s.counted = LIGHTS_TOTAL;
  // v1.4 (`sq-christmas-lights-v1.4`): `lit` must match `counted`
  // exactly — an old state without it repairs to the first N slots
  // in the old fixed order, so its bulbs stay where they were.
  s.lit = repairLit(s.counted, raw.lit);
  return s;
}

/**
 * The slot a hang at `spot` ({ x, y } room coords) should light:
 * the NEAREST unlit slot, by Euclidean distance to the slot
 * coords. With no usable spot (old client, offline path) it falls
 * back to the first unlit slot — the old behaviour. Returns -1
 * when every slot is lit. Pure, so tests can call it without a
 * server. v1.4 (`sq-christmas-lights-v1.4`).
 */
export function nearestUnlitSlot(state, spot) {
  const s = state || createLightState();
  const lit = new Set(Array.isArray(s.lit) ? s.lit : []);
  const hasSpot = spot && Number.isFinite(Number(spot.x)) && Number.isFinite(Number(spot.y));
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < LIGHTS_TOTAL; i++) {
    if (lit.has(i)) continue;
    if (!hasSpot) return i; // no spot: first unlit slot, the old behaviour
    const slot = LIGHTS_BULB_SLOTS[i];
    const d = Math.hypot(Number(spot.x) - slot.x, Number(spot.y) - slot.y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/**
 * One player hung a light string on the wall. Returns
 * { ok, counted, finished, contributors, litSlot }.
 *
 * MULTI-HANG (v1.2, `sq-christmas-multi-v1.2`): every hang counts
 * toward the 25 — no per-person cap, no extras. The 25th hang
 * finishes the room. `counted` is always true on a successful hang.
 *
 * NEAREST SLOT (v1.4, `sq-christmas-lights-v1.4`): `spot` is the
 * hang spot the player actually used ({ x, y } — the bar wall or a
 * corner, sent by the client). The slot nearest to it lights, and
 * its index is appended to `lit` — so the bulb appears where the
 * player hung the string. A slot never lights twice: the pick only
 * considers unlit slots. No spot (old client, offline path) lights
 * the first unlit slot, the old behaviour.
 */
export function hangLight(state, userId, spot) {
  const s = state || createLightState();
  if (s.completed) return { ok: false, reason: 'already-complete' };
  const uid = String(userId || '');
  if (!uid) return { ok: false, reason: 'bad-user' };
  s.hungBy[uid] = (Number(s.hungBy[uid]) || 0) + 1;
  if (!s.contributors.includes(uid)) s.contributors.push(uid);
  s.counted += 1;
  const litSlot = nearestUnlitSlot(s, spot);
  if (litSlot >= 0) {
    if (!Array.isArray(s.lit)) s.lit = [];
    s.lit.push(litSlot);
  }
  let finished = false;
  if (s.counted >= LIGHTS_TOTAL) {
    s.completed = true;
    s.completedAt = Date.now();
    finished = true;
  }
  return { ok: true, counted: true, finished, contributors: [...s.contributors], litSlot };
}

// ---- per-hang coin payment (v1.2, `sq-christmas-multi-v1.2`) ----
// Coins pay +5 per COUNTED hang, client-side, tracked per profile
// in localStorage so a hang pays exactly once — including across a
// refresh/reconnect (the client re-applies the server state and the
// diff below pays only what is still unpaid). The key is NEW in
// v1.2: v1 paid once per profile on completion under the boolean
// guard `sidequest-lights-paid`; that guard is migrated below.
export const LIGHTS_PAID_COUNTS_KEY = 'sidequest-lights-paid-counts';

export function loadPaidLightCounts() {
  try {
    const raw = localStorage.getItem(LIGHTS_PAID_COUNTS_KEY);
    if (!raw) return migratePaidLightsGuard({});
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function savePaidLightCounts(paid) {
  try {
    localStorage.setItem(LIGHTS_PAID_COUNTS_KEY, JSON.stringify(paid || {}));
  } catch {}
}

/**
 * One-time migration from the v1 boolean guard
 * (`sidequest-lights-paid`: { owner: true } — paid once, on
 * completion). A profile that was paid under v1 counted exactly
 * one hang, so it starts v1.2 with a paid count of 1.
 */
export function migratePaidLightsGuard(paid) {
  try {
    const raw = localStorage.getItem('sidequest-lights-paid');
    if (!raw) return paid;
    const old = JSON.parse(raw);
    if (!old || typeof old !== 'object') return paid;
    const next = { ...(paid || {}) };
    for (const [owner, wasPaid] of Object.entries(old)) {
      if (wasPaid === true && next[owner] == null) next[owner] = 1;
    }
    return next;
  } catch {
    return paid;
  }
}

/**
 * Pure diff: how many of my counted hangs are still unpaid?
 * Returns { owed, newPaid } — `owed` is what to pay now (×5
 * coins), `newPaid` is the paid count to store. A counted total
 * LOWER than the paid count means the room state was wiped (a
 * server restart) and started over, so the paid count resets to
 * 0 and the current hangs pay in full.
 */
export function owedLightHangs(myCounted, paidCount) {
  const counted = Number(myCounted) || 0;
  const paid = Number(paidCount) || 0;
  if (counted <= paid) {
    return counted > 0 && paid > counted
      ? { owed: counted, newPaid: counted }
      : { owed: 0, newPaid: paid };
  }
  return { owed: counted - paid, newPaid: counted };
}
