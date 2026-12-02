// celebration.js — Badge/Quest Celebration v1 (`sq-badge-celebration-v1`).
//
// When a player earns a badge OR completes a quest, celebrate the
// moment: a centered popup showing the badge/quest picture (emoji)
// and name, colorful falling confetti, and a short celebratory
// sound. Tap / click dismisses it; it also auto-dismisses after
// ~5 seconds (CELEBRATION_AUTO_DISMISS_MS).
//
// Only for NEWLY earned / completed in the moment — never for
// backfilled badges or already-completed quests on login. That
// rule lives in the trigger points (QuestManager._completeQuest
// and the record*Completion methods, which only fire on a
// false→true transition); this module just builds the celebration
// item, the confetti pieces, and the fanfare.
//
// Design defaults (changeable, do not block on them): the sound is
// a short fanfare synthesized with the Web Audio API (no audio file
// to ship); the confetti is a canvas overlay of colorful falling
// pieces for ~3 seconds; the popup itself is a React overlay in
// VillageCanvas.jsx, not inside Phaser.
//
// This module is pure (no Phaser, no socket, no localStorage, no
// DOM except the optional AudioContext the fanfare creates), so the
// item / confetti / fanfare logic is unit-testable.

/** Landing marker for the v1 kit check. */
export const CELEBRATION_MARKER_V1 = 'sq-badge-celebration-v1';

/** How long the celebration popup stays up before auto-dismissing
 *  (ms). Tap / click dismisses it early. Design default — changeable. */
export const CELEBRATION_AUTO_DISMISS_MS = 5000;

/** How long the confetti falls for (ms). Design default — changeable. */
export const CONFETTI_DURATION_MS = 3000;

/** How many confetti pieces to throw. Design default — changeable. */
export const CONFETTI_PIECE_COUNT = 140;

/** Festive confetti palette. */
export const CONFETTI_COLORS = [
  '#f43f5e', // rose
  '#f59e0b', // amber
  '#10b981', // emerald
  '#3b82f6', // blue
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#facc15', // yellow
];

/** The fanfare: a short ascending arpeggio (C major, one octave).
 *  Each note is { freq (Hz), at (seconds after the start) }. Every
 *  note rings for FANFARE_NOTE_DURATION_S. Design default —
 *  changeable. */
export const FANFARE_NOTES = [
  { freq: 523.25, at: 0 }, // C5
  { freq: 659.25, at: 0.09 }, // E5
  { freq: 783.99, at: 0.18 }, // G5
  { freq: 1046.5, at: 0.27 }, // C6
];

/** How long each fanfare note rings (seconds). */
export const FANFARE_NOTE_DURATION_S = 0.4;

/** Build the celebration item from a badge def or a quest def.
 *  kind is 'badge' (a newly earned badge) or 'quest' (a newly
 *  completed QuestManager quest). Returns null for a def that has
 *  no id or title — a celebration with nothing to show is worse
 *  than none. rewardCoins is 0 when the def has none (a 0-coin
 *  reward never renders a "+0 coins" line). */
export function makeCelebrationItem(kind, def) {
  if (!def || typeof def !== 'object') return null;
  if (!def.id || !def.title) return null;
  return {
    kind: kind === 'quest' ? 'quest' : 'badge',
    id: String(def.id),
    emoji: typeof def.emoji === 'string' && def.emoji ? def.emoji : '🏆',
    title: String(def.title),
    description: typeof def.description === 'string' ? def.description : '',
    rewardCoins:
      Number.isFinite(Number(def.rewardCoins)) && Number(def.rewardCoins) > 0
        ? Number(def.rewardCoins)
        : 0,
  };
}

/** The popup's heading line for a celebration item. */
export function celebrationHeading(item) {
  if (!item) return '';
  return item.kind === 'quest' ? '🎉 Quest complete!' : '🏆 Badge earned!';
}

/** Make the confetti pieces: `count` pieces spread across `width`,
 *  starting above the viewport (staggered, so they rain in rather
 *  than appearing all at once) and falling with a drift. `random`
 *  is injectable so tests can be deterministic. A piece is
 *  { x, y, vx, vy, w, h, color, rotation, spin, shape, phase }. */
export function makeConfettiPieces(count, width, height, random = Math.random) {
  const pieces = [];
  const n = Math.max(0, Math.floor(Number(count)) || 0);
  const w = Math.max(1, Number(width) || 1);
  for (let i = 0; i < n; i++) {
    pieces.push({
      x: random() * w,
      y: -20 - random() * 140,
      vx: (random() - 0.5) * 60,
      vy: 120 + random() * 180,
      w: 6 + random() * 6,
      h: 8 + random() * 6,
      color: CONFETTI_COLORS[Math.floor(random() * CONFETTI_COLORS.length)],
      rotation: random() * Math.PI * 2,
      spin: (random() - 0.5) * 10,
      shape: random() < 0.5 ? 'rect' : 'circle',
      phase: random() * Math.PI * 2,
    });
  }
  return pieces;
}

/** Advance the confetti one frame: gravity pulls pieces down, a
 *  sine flutter drifts them sideways, they spin as they fall.
 *  Returns the pieces still on screen (y < height + 40) — the
 *  rest have landed and are dropped. Pure: the input array is not
 *  mutated. */
export function stepConfetti(pieces, dtSeconds, height) {
  const dt = Math.max(0, Number(dtSeconds) || 0);
  const h = Number(height) || 0;
  const out = [];
  for (const p of pieces || []) {
    const vy = p.vy + 420 * dt; // gravity (px/s^2)
    const x = p.x + p.vx * dt + Math.sin(p.phase + p.y * 0.02) * 0.6;
    const y = p.y + vy * dt;
    if (y < h + 40) {
      out.push({ ...p, x, y, vy, rotation: p.rotation + p.spin * dt });
    }
  }
  return out;
}

/** Draw the confetti pieces on a 2d canvas context. Pure drawing
 *  — no animation, no state. The caller owns the frame loop. */
export function drawConfetti(ctx, pieces) {
  if (!ctx) return;
  for (const p of pieces || []) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    ctx.fillStyle = p.color;
    if (p.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    }
    ctx.restore();
  }
}

/** Play the short celebration fanfare, synthesized with the Web
 *  Audio API (no audio file to ship). Pass an AudioContext-like
 *  object (tests do); when omitted, one is created from
 *  window.AudioContext / webkitAudioContext. Returns true when the
 *  notes were scheduled, false when no audio is available (no
 *  AudioContext, or anything threw) — the celebration still shows,
 *  just silently. A suspended context (autoplay policy, no user
 *  gesture yet) is resumed first, best-effort. */
export function playCelebrationFanfare(audioCtx) {
  try {
    let ctx = audioCtx || null;
    if (!ctx) {
      const AC =
        typeof window !== 'undefined' &&
        (window.AudioContext || window.webkitAudioContext);
      if (!AC) return false;
      ctx = new AC();
    }
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        ctx.resume();
      } catch {}
    }
    const t0 = Number(ctx.currentTime) || 0;
    for (const note of FANFARE_NOTES) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, t0 + note.at);
      // Quick attack from silence, then a smooth decay — a chime,
      // not a click. exponentialRamp can't start from 0, hence
      // 0.0001.
      gain.gain.setValueAtTime(0.0001, t0 + note.at);
      gain.gain.exponentialRampToValueAtTime(0.22, t0 + note.at + 0.02);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        t0 + note.at + FANFARE_NOTE_DURATION_S,
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0 + note.at);
      osc.stop(t0 + note.at + FANFARE_NOTE_DURATION_S + 0.05);
    }
    return true;
  } catch {
    return false;
  }
}
