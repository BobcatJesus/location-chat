// zoomDefaultWide.test.js — Zoom default Wide v1
// (`sq-zoom-default-wide-v1`).
//
// The default camera on room entry used to be Ultra
// ('ultra-close-follow', zoom 2.85, avatar scale 1.3x) for Agora
// rooms, Close for coffee venues, and Wide for everything else.
// Ultra exaggerated the sizing problems — heads cut off at the
// top of the frame, figures reading wrong against the background
// — so the default is now Wide for every room, Agora and the
// practice room included. No room deliberately needs Ultra as
// its default.
//
// These tests pin: the preferred mode VillageCanvas passes to the
// scene is Wide (no per-room Ultra/Close branch left), the
// scene's no-preference fallback is Wide, the Zoom button still
// cycles all five modes (Ultra and Close are still reachable by
// hand), and the choice is not persisted anywhere — there is no
// saved Ultra in localStorage to worry about, so the new default
// applies to returning players too, on their next room entry.
// A manual zoom change is still respected within the room visit:
// toggleCameraMode cycles and returns the new mode.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const CANVAS_SRC = readFileSync(join(HERE, '..', 'src', 'village', 'VillageCanvas.jsx'), 'utf8');
const SCENE_SRC = readFileSync(join(HERE, '..', 'src', 'village', 'VillageScene.js'), 'utf8');

const MARKER = 'sq-zoom-default-wide-v1';
const MODES = ['ultra-close-follow', 'close-follow', 'follow', 'wide-follow', 'overview'];

describe('zoom default is Wide', () => {
  it('carries the marker in both changed source files', () => {
    expect(CANVAS_SRC).toContain(MARKER);
    expect(SCENE_SRC).toContain(MARKER);
  });

  it('VillageCanvas passes wide-follow as the preferred camera mode', () => {
    expect(CANVAS_SRC).toMatch(/const preferredCameraMode = 'wide-follow';/);
  });

  it('no per-room Ultra/Close default branch is left', () => {
    expect(CANVAS_SRC).not.toContain('preferUltraClose');
    expect(CANVAS_SRC).not.toContain('isCoffeeVenue');
    // The only ultra-close-follow mentions left are the label and
    // the toggle path, never a default assignment.
    const defaultAssignments = CANVAS_SRC.split('\n').filter(
      (line) => line.includes('ultra-close-follow') && line.includes('preferredCameraMode'),
    );
    expect(defaultAssignments).toEqual([]);
  });

  it('the React zoom label state still starts at Wide', () => {
    expect(CANVAS_SRC).toContain("useState('wide-follow')");
    expect(CANVAS_SRC).toContain("setCameraMode('wide-follow')");
  });

  it('VillageScene falls back to Wide when no preferred mode is passed', () => {
    expect(SCENE_SRC).toMatch(/this\.cameraMode = this\.preferredCameraMode \|\| 'wide-follow';/);
  });

  it('the Zoom toggle still cycles all five modes, Ultra included', () => {
    const toggle = SCENE_SRC.match(/toggleCameraMode\(\) \{[\s\S]*?const modes = \[([^\]]+)\]/);
    expect(toggle).not.toBeNull();
    for (const mode of MODES) expect(toggle[1]).toContain(`'${mode}'`);
    // And the Ultra label still exists, so the button can show it.
    expect(CANVAS_SRC).toContain("? 'Ultra'");
  });

  it('no camera mode is persisted in localStorage, so the new default applies to returning players', () => {
    const persisted = [...CANVAS_SRC.matchAll(/localStorage[^\n]*/g), ...SCENE_SRC.matchAll(/localStorage[^\n]*/g)]
      .map((m) => m[0])
      .filter((line) => /camera|zoom/i.test(line));
    expect(persisted).toEqual([]);
  });
});
