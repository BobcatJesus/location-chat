// badgeCelebration.test.js — Badge/Quest Celebration v1
// (`sq-badge-celebration-v1`). When a badge is newly earned or a
// quest newly completed, the player gets a centered popup with the
// badge/quest picture + name, colorful falling confetti, and a short
// Web Audio fanfare. Tap / click dismisses it; it auto-dismisses
// after ~5s. Only for NEWLY earned / completed in the moment —
// never for backfilled badges or already-completed quests on login.
// Pure celebration helpers + a QuestManager flow test with a fake
// scene that records the delayedCall durations (no Phaser).
// localStorage is undefined under vitest's node env, so
// QuestManager's save/load no-ops and each manager is fresh.

import { describe, it, expect } from 'vitest';
import { QuestManager } from '../src/village/QuestManager.js';
import {
  CELEBRATION_MARKER_V1,
  CELEBRATION_AUTO_DISMISS_MS,
  CONFETTI_DURATION_MS,
  CONFETTI_COLORS,
  FANFARE_NOTES,
  makeCelebrationItem,
  celebrationHeading,
  makeConfettiPieces,
  stepConfetti,
  drawConfetti,
  playCelebrationFanfare,
} from '../src/village/celebration.js';
import {
  GROUP_PUZZLE_BADGE,
  TRIM_TREE_BADGE,
  CHRISTMAS_LIGHTS_BADGE,
  BUILD_A_SNOWMAN_BADGE,
  HUNGRY_CAT_BADGE,
  SANTAS_PRESENT_BADGE,
} from '../src/village/badges.js';

function capturingScene() {
  const timers = [];
  return {
    scene: {
      roomId: 'agora-houston',
      socket: null,
      time: {
        delayedCall: (ms, fn) => {
          timers.push({ ms, fn });
          return { remove() {} };
        },
      },
      cafeCat: { asleep: false },
    },
    timers,
  };
}

function freshManager() {
  const { scene, timers } = capturingScene();
  const qm = new QuestManager(scene);
  qm.domHud = true;
  return { qm, timers };
}

describe('celebration item', () => {
  it('carries the v1 marker', () => {
    expect(CELEBRATION_MARKER_V1).toBe('sq-badge-celebration-v1');
  });

  it('auto-dismisses after ~5s and confetti falls ~3s', () => {
    expect(CELEBRATION_AUTO_DISMISS_MS).toBe(5000);
    expect(CONFETTI_DURATION_MS).toBe(3000);
  });

  it('builds a badge item from a badge def', () => {
    const item = makeCelebrationItem('badge', GROUP_PUZZLE_BADGE);
    expect(item).toMatchObject({
      kind: 'badge',
      id: 'group-puzzle',
      emoji: '🧩',
      title: 'The Cat Puzzle',
    });
    expect(item.description).toBe(GROUP_PUZZLE_BADGE.description);
    expect(item.rewardCoins).toBe(0);
  });

  it('builds a quest item from a quest def, keeping the reward', () => {
    const item = makeCelebrationItem('quest', {
      id: 'cat-cuddles',
      emoji: '🐱',
      title: 'Cat Cuddles',
      description: 'Pet the cafe cat 3 times.',
      rewardCoins: 3,
    });
    expect(item).toMatchObject({
      kind: 'quest',
      id: 'cat-cuddles',
      emoji: '🐱',
      title: 'Cat Cuddles',
      rewardCoins: 3,
    });
  });

  it('returns null for a def with no id or title', () => {
    expect(makeCelebrationItem('badge', null)).toBeNull();
    expect(makeCelebrationItem('badge', { emoji: '🧩' })).toBeNull();
    expect(makeCelebrationItem('quest', { id: 'x' })).toBeNull();
  });

  it('defaults a missing emoji to a trophy and a missing reward to 0', () => {
    const item = makeCelebrationItem('badge', { id: 'x', title: 'X' });
    expect(item.emoji).toBe('🏆');
    expect(item.rewardCoins).toBe(0);
    expect(item.description).toBe('');
  });

  it('headings name the moment: badge vs quest', () => {
    expect(celebrationHeading({ kind: 'badge' })).toBe('🏆 Badge earned!');
    expect(celebrationHeading({ kind: 'quest' })).toBe('🎉 Quest complete!');
    expect(celebrationHeading(null)).toBe('');
  });
});

describe('confetti', () => {
  it('makes the requested count, starting above the viewport', () => {
    const pieces = makeConfettiPieces(50, 800, 600, () => 0.5);
    expect(pieces).toHaveLength(50);
    for (const p of pieces) {
      expect(p.y).toBeLessThanOrEqual(0);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(800);
      expect(CONFETTI_COLORS).toContain(p.color);
      expect(['rect', 'circle']).toContain(p.shape);
    }
  });

  it('is deterministic with an injected random', () => {
    const a = makeConfettiPieces(5, 800, 600, () => 0.25);
    const b = makeConfettiPieces(5, 800, 600, () => 0.25);
    expect(a).toEqual(b);
  });

  it('makes no pieces for a zero count', () => {
    expect(makeConfettiPieces(0, 800, 600)).toEqual([]);
    expect(stepConfetti([], 1, 600)).toEqual([]);
  });

  it('steps pieces downward and drops the ones that landed', () => {
    const pieces = makeConfettiPieces(10, 800, 600, () => 0.5);
    const before = pieces.map((p) => p.y);
    const stepped = stepConfetti(pieces, 0.1, 600);
    expect(stepped.length).toBeLessThanOrEqual(10);
    stepped.forEach((p, i) => {
      expect(p.y).toBeGreaterThan(before[i]);
    });
    // Long enough, every piece has fallen past the bottom.
    const gone = stepConfetti(pieces, 60, 600);
    expect(gone).toEqual([]);
  });

  it('does not mutate the input array', () => {
    const pieces = makeConfettiPieces(5, 800, 600, () => 0.5);
    const snapshot = JSON.stringify(pieces);
    stepConfetti(pieces, 0.1, 600);
    expect(JSON.stringify(pieces)).toBe(snapshot);
  });

  it('draws pieces on a canvas context without throwing', () => {
    const calls = [];
    const ctx = {
      save: () => calls.push('save'),
      restore: () => calls.push('restore'),
      translate: () => {},
      rotate: () => {},
      beginPath: () => calls.push('beginPath'),
      arc: () => {},
      fill: () => calls.push('fill'),
      fillRect: () => calls.push('fillRect'),
      set fillStyle(v) {},
    };
    const pieces = makeConfettiPieces(4, 800, 600, () => 0.5);
    expect(() => drawConfetti(ctx, pieces)).not.toThrow();
    expect(calls.length).toBeGreaterThan(0);
    expect(() => drawConfetti(null, pieces)).not.toThrow();
  });
});

describe('fanfare', () => {
  function fakeAudioContext() {
    const oscillators = [];
    return {
      ctx: {
        currentTime: 10,
        state: 'running',
        destination: {},
        createOscillator() {
          const osc = {
            type: '',
            frequency: {
              setValueAtTime(v, t) {
                osc._freq = v;
                osc._freqAt = t;
              },
            },
            connect() {},
            start(t) {
              osc._start = t;
            },
            stop(t) {
              osc._stop = t;
            },
          };
          oscillators.push(osc);
          return osc;
        },
        createGain() {
          return {
            gain: {
              setValueAtTime() {},
              exponentialRampToValueAtTime() {},
            },
            connect() {},
          };
        },
      },
      oscillators,
    };
  }

  it('schedules one oscillator per fanfare note, ascending', () => {
    const fake = fakeAudioContext();
    expect(playCelebrationFanfare(fake.ctx)).toBe(true);
    expect(fake.oscillators).toHaveLength(FANFARE_NOTES.length);
    expect(fake.oscillators.map((o) => o._freq)).toEqual(
      FANFARE_NOTES.map((n) => n.freq),
    );
    const starts = fake.oscillators.map((o) => o._start);
    for (let i = 1; i < starts.length; i++) {
      expect(starts[i]).toBeGreaterThan(starts[i - 1]);
    }
    for (const osc of fake.oscillators) {
      expect(osc.type).toBe('triangle');
      expect(osc._stop).toBeGreaterThan(osc._start);
    }
  });

  it('returns false with no audio available, instead of throwing', () => {
    // No AudioContext in vitest's node env (no window), and no ctx passed.
    expect(playCelebrationFanfare()).toBe(false);
    expect(playCelebrationFanfare(null)).toBe(false);
  });

  it('returns false when the context throws', () => {
    const broken = {
      get currentTime() {
        throw new Error('no audio');
      },
    };
    expect(playCelebrationFanfare(broken)).toBe(false);
  });
});

describe('quest completion celebrates once, in the moment', () => {
  it('celebrates a newly completed QuestManager quest', () => {
    const { qm } = freshManager();
    qm.refresh();
    expect(qm.getHudState().celebration).toBeNull();
    qm.recordEvent('cat-pet'); // First Steps completes on the first pet
    const c = qm.getHudState().celebration;
    expect(c).toMatchObject({
      kind: 'quest',
      id: 'first-steps',
      emoji: '👋',
      title: 'First Steps',
    });
  });

  it('celebrates the next quest when it completes, not the old one', () => {
    const { qm } = freshManager();
    qm.refresh();
    qm.recordEvent('cat-pet'); // First Steps (1/1) — Cat Cuddles 1/3
    qm.recordEvent('cat-pet'); // Cat Cuddles 2/3
    qm.recordEvent('cat-pet'); // Cat Cuddles 3/3 — completes
    const c = qm.getHudState().celebration;
    expect(c).toMatchObject({ kind: 'quest', id: 'cat-cuddles', rewardCoins: 3 });
  });

  it('does not celebrate the same quest twice', () => {
    const { qm } = freshManager();
    qm.refresh();
    qm.recordEvent('cat-pet');
    const first = qm.getHudState().celebration;
    expect(first.id).toBe('first-steps');
    qm.dismissCelebration();
    qm.recordEvent('cat-pet'); // Cat Cuddles 2/3 — First Steps already done
    qm.recordEvent('cat-pet'); // Cat Cuddles 3/3
    expect(qm.getHudState().celebration.id).toBe('cat-cuddles');
  });

  it('does NOT celebrate a completion learned from the server', () => {
    const { qm } = freshManager();
    qm.refresh();
    // The server says the Wanderer (an anywhere quest) is finished —
    // e.g. progress made on another device, or the join sync. The
    // quest still completes and pays, but no celebration: it was not
    // just earned here, in the moment.
    qm.applyServerState({ questId: 'wanderer', count: 3, completed: true, shared: 5 });
    expect(qm.saved.wanderer.completed).toBe(true);
    expect(qm.getHudState().celebration).toBeNull();
  });
});

describe('badge earn celebrates once, in the moment', () => {
  it('celebrates each group / repeatable badge the first time it is recorded', () => {
    const { qm } = freshManager();
    const cases = [
      ['recordPuzzleCompletion', GROUP_PUZZLE_BADGE],
      ['recordTreeCompletion', TRIM_TREE_BADGE],
      ['recordLightsCompletion', CHRISTMAS_LIGHTS_BADGE],
      ['recordSnowmanCompletion', BUILD_A_SNOWMAN_BADGE],
      ['recordHungryCatCompletion', HUNGRY_CAT_BADGE],
      ['recordSantasPresentCompletion', SANTAS_PRESENT_BADGE],
    ];
    for (const [method, def] of cases) {
      expect(qm[method]()).toBe(true);
      const c = qm.getHudState().celebration;
      expect(c).toMatchObject({ kind: 'badge', id: def.id, emoji: def.emoji, title: def.title });
    }
  });

  it('does not celebrate the same badge a second time', () => {
    const { qm } = freshManager();
    expect(qm.recordPuzzleCompletion()).toBe(true);
    expect(qm.getHudState().celebration.id).toBe('group-puzzle');
    qm.dismissCelebration();
    expect(qm.recordPuzzleCompletion()).toBe(false);
    expect(qm.getHudState().celebration).toBeNull();
  });

  it('never celebrates the same item twice in a session, even directly', () => {
    const { qm } = freshManager();
    const item = makeCelebrationItem('badge', GROUP_PUZZLE_BADGE);
    expect(qm._showCelebration(item)).toBe(true);
    qm.dismissCelebration();
    expect(qm._showCelebration(item)).toBe(false);
    expect(qm.getHudState().celebration).toBeNull();
    expect(qm._showCelebration(null)).toBe(false);
    expect(qm._showCelebration({})).toBe(false);
  });
});

describe('backfilled / already-completed items never celebrate', () => {
  it('backfilling from the local record does not celebrate', () => {
    const { qm } = freshManager();
    qm.saved = {
      'duck-roundup': { count: 3, completed: true, completedAt: 1234567890 },
      'cat-cuddles': { count: 3, completed: true, completedAt: null },
    };
    const backfilled = qm.backfillBadges();
    expect(backfilled['duck-roundup']).toBe(1234567890);
    expect(backfilled['cat-cuddles']).toBeNull();
    expect(qm.getHudState().celebration).toBeNull();
  });

  it('merging the server badge record does not celebrate', () => {
    const { qm } = freshManager();
    qm.applyServerBadges({ 'duck-roundup': 1234567890, 'group-puzzle': null });
    expect(qm.getCompletions().map((b) => b.questId)).toContain('duck-roundup');
    expect(qm.getHudState().celebration).toBeNull();
  });
});

describe('dismiss + auto-dismiss', () => {
  it('tap / click dismiss clears the celebration', () => {
    const { qm } = freshManager();
    qm.refresh();
    qm.recordEvent('cat-pet');
    expect(qm.getHudState().celebration).toBeTruthy();
    qm.dismissCelebration();
    expect(qm.getHudState().celebration).toBeNull();
    expect(() => qm.dismissCelebration()).not.toThrow();
  });

  it('schedules the auto-dismiss for ~5s', () => {
    const { qm, timers } = freshManager();
    qm.refresh();
    qm.recordEvent('cat-pet');
    expect(timers.map((t) => t.ms)).toContain(CELEBRATION_AUTO_DISMISS_MS);
    // Firing the celebration timer dismisses it, like the real clock would.
    const timer = timers.find((t) => t.ms === CELEBRATION_AUTO_DISMISS_MS);
    timer.fn();
    expect(qm.getHudState().celebration).toBeNull();
  });
});
