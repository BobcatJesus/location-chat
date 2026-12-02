// comicStyle.test.js — Agora Graphic-Novel Reskin v1
// (`sq-agora-reskin-v1`) + Agora Graphic-Novel v1
// (`sq-agora-graphic-novel-v1`): the look GRADUATED from a
// toggleable test to the Agora's permanent look. The flag mechanics
// are unchanged (default OFF, round-trips, junk ignored, no-storage
// safe) and the menu toggle still flips the flag — but the flag no
// longer gates the Agora's appearance: the room gate is Agora-only
// and flag-independent, and the cat frames are always the comic set.
//
// The module reads globalThis.localStorage (guarded) — tests install
// the same Map-backed stub the bread-shop tests use. The no-storage
// path (SSR / deleted storage) must never throw.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  COMIC_STYLE_KEY,
  COMIC_STYLE_MARKER_V1,
  AGORA_GRAPHIC_NOVEL_MARKER,
  isComicStyleOn,
  setComicStyleOn,
  comicCatKey,
  isComicRoom,
} from '../src/village/comicStyle.js';

function makeLocalStorageStub() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

const savedLocalStorage = globalThis.localStorage;

beforeEach(() => {
  globalThis.localStorage = makeLocalStorageStub();
});

afterEach(() => {
  globalThis.localStorage = savedLocalStorage;
});

describe('flag', () => {
  it('carries the v1 marker', () => {
    expect(COMIC_STYLE_MARKER_V1).toBe('sq-agora-reskin-v1');
  });

  it('carries the graphic-novel marker', () => {
    expect(AGORA_GRAPHIC_NOVEL_MARKER).toBe('sq-agora-graphic-novel-v1');
  });

  it('defaults OFF — the original look is what players see', () => {
    expect(isComicStyleOn()).toBe(false);
  });

  it('set on/off round-trips through the flag key', () => {
    expect(setComicStyleOn(true)).toBe(true);
    expect(isComicStyleOn()).toBe(true);
    expect(globalThis.localStorage.getItem(COMIC_STYLE_KEY)).toBe('1');
    expect(setComicStyleOn(false)).toBe(false);
    expect(isComicStyleOn()).toBe(false);
    expect(globalThis.localStorage.getItem(COMIC_STYLE_KEY)).toBe('0');
  });

  it('ignores a junk stored value (only exactly "1" is on)', () => {
    globalThis.localStorage.setItem(COMIC_STYLE_KEY, 'yes');
    expect(isComicStyleOn()).toBe(false);
  });

  it('never throws with no storage at all', () => {
    globalThis.localStorage = undefined;
    expect(() => isComicStyleOn()).not.toThrow();
    expect(isComicStyleOn()).toBe(false);
    expect(() => setComicStyleOn(true)).not.toThrow();
  });
});

describe('cat keys', () => {
  it('always uses the comic frames now — the Agora cat is comic regardless of the flag', () => {
    expect(comicCatKey('cat-side')).toBe('cat-side-comic');
    expect(comicCatKey('cat-sleep')).toBe('cat-sleep-comic');
  });

  it('still comic with the flag explicitly off', () => {
    setComicStyleOn(false);
    expect(comicCatKey('cat-side')).toBe('cat-side-comic');
  });
});

describe('room gate', () => {
  it('comic for the Agora with the flag on', () => {
    expect(isComicRoom(true, true)).toBe(true);
  });

  it('comic for the Agora with the flag OFF too — the look graduated to the default', () => {
    expect(isComicRoom(true, false)).toBe(true);
  });

  it('any other room with the flag on draws the original', () => {
    expect(isComicRoom(false, true)).toBe(false);
  });
});
