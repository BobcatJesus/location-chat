// returnHome.test.js — Return Home v1 (`sq-return-home-v1`).
// The map's "⌂ Home" button is gone and "Return to map" is gone
// everywhere: both the map and the room have a "← Return home"
// button that goes to the landing page (landing page only — there
// is no way back to the map from a room; the landing's Enter button
// takes you back to the map). Source-content tests: the App cannot
// render in vitest (it boots a server / needs a browser), so these
// pin the labels and the handler wiring in the source, following
// the join-race / moderation / strikes pattern.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

describe('map button', () => {
  it('renders a "← Return home" button on the map', () => {
    const app = read('src/components/app.jsx');
    expect(app).toContain('← Return home');
  });

  it('has no "⌂ Home" button label anywhere in app.jsx', () => {
    const app = read('src/components/app.jsx');
    expect(app).not.toContain('⌂ Home');
  });

  it('keeps the map button in the same top-right spot with the same amber style', () => {
    const app = read('src/components/app.jsx');
    // Anchor on the button label (label + closing tag), not the first
    // "← Return home" in the file — the comment above the button
    // mentions the label too. The <button> tag (style + onClick)
    // sits just before the label.
    const anchor = app.indexOf('← Return home\n                </button>');
    expect(anchor).toBeGreaterThan(-1);
    const window = app.slice(Math.max(0, anchor - 1200), anchor + 100);
    expect(window).toContain("top: 12, right: 12");
    expect(window).toContain('#fbbf24');
  });

  it('the map button sets both landing flags', () => {
    const app = read('src/components/app.jsx');
    const anchor = app.indexOf('← Return home\n                </button>');
    expect(anchor).toBeGreaterThan(-1);
    const window = app.slice(Math.max(0, anchor - 1200), anchor + 100);
    expect(window).toContain('setHomeLandingOpen(true)');
    expect(window).toContain('setShowLanding(true)');
  });

  it('keeps the data-home-link marker (tests/homeLink.test.js references it)', () => {
    const app = read('src/components/app.jsx');
    expect(app).toContain('data-home-link={HOME_LINK_MARKER_V1}');
    expect(app).toContain("import { HOME_LINK_MARKER_V1");
  });
});

describe('room button', () => {
  it('renders a "← Return home" button in the room menu', () => {
    const canvas = read('src/village/VillageCanvas.jsx');
    expect(canvas).toContain('← Return home');
  });

  it('has no "← Return to map" button anywhere in VillageCanvas.jsx', () => {
    const canvas = read('src/village/VillageCanvas.jsx');
    expect(canvas).not.toContain('← Return to map');
  });

  it('the room button calls the new onReturnHome prop (not onLeave)', () => {
    const canvas = read('src/village/VillageCanvas.jsx');
    // Anchor on the button label (label + closing tag) — the comment
    // above the button mentions the label too.
    const anchor = canvas.indexOf('← Return home\n      </button>');
    expect(anchor).toBeGreaterThan(-1);
    const window = canvas.slice(Math.max(0, anchor - 800), anchor + 100);
    expect(window).toContain('onReturnHome');
    expect(window).not.toContain('onLeave()');
  });

  it('VillageCanvas accepts onReturnHome as a prop', () => {
    const canvas = read('src/village/VillageCanvas.jsx');
    expect(canvas).toMatch(/export default function VillageCanvas\(\{[^}]*onReturnHome[^}]*\}\)/);
  });

  it('the room button still closes the menu first', () => {
    const canvas = read('src/village/VillageCanvas.jsx');
    const anchor = canvas.indexOf('← Return home\n      </button>');
    expect(anchor).toBeGreaterThan(-1);
    const window = canvas.slice(Math.max(0, anchor - 800), anchor + 100);
    expect(window).toContain('setShowMenu(false)');
  });
});

describe('room return-home wiring (app.jsx)', () => {
  it('passes onReturnHome to VillageCanvas', () => {
    const app = read('src/components/app.jsx');
    expect(app).toContain('onReturnHome=');
  });

  it('the onReturnHome handler sets both landing flags AND leaves the room', () => {
    const app = read('src/components/app.jsx');
    const idx = app.indexOf('onReturnHome=');
    expect(idx).toBeGreaterThan(-1);
    const window = app.slice(idx, idx + 400);
    expect(window).toContain('setHomeLandingOpen(true)');
    expect(window).toContain('setShowLanding(true)');
    expect(window).toContain("setActiveScene('world')");
    expect(window).toContain('setOsmRoom(null)');
  });
});

describe('onLeave is kept (scene join_denied bounce-back)', () => {
  it('VillageCanvas still accepts onLeave and passes it to the scene boot', () => {
    const canvas = read('src/village/VillageCanvas.jsx');
    expect(canvas).toMatch(/export default function VillageCanvas\(\{[^}]*onLeave[^}]*\}\)/);
    // The scene boot forwards onLeave so join_denied can bounce back to the map.
    const bootIdx = canvas.indexOf('onOpenShelf');
    expect(bootIdx).toBeGreaterThan(-1);
    const window = canvas.slice(Math.max(0, bootIdx - 600), bootIdx);
    expect(window).toContain('onLeave,');
  });

  it('app.jsx still passes onLeave to VillageCanvas', () => {
    const app = read('src/components/app.jsx');
    expect(app).toContain('onLeave={() => { setActiveScene');
  });

  it('VillageScene still calls onLeave on join_denied', () => {
    const scene = read('src/village/VillageScene.js');
    expect(scene).toContain("socket.on('join_denied'");
    const idx = scene.indexOf("socket.on('join_denied'");
    expect(idx).toBeGreaterThan(-1);
    expect(scene.slice(idx, idx + 300)).toContain('this.onLeave?.()');
  });
});

describe('no "Return to map" anywhere in src', () => {
  it('the old label is gone from app.jsx and VillageCanvas.jsx', () => {
    expect(read('src/components/app.jsx')).not.toContain('Return to map');
    expect(read('src/village/VillageCanvas.jsx')).not.toContain('Return to map');
  });
});

describe('Barnes & Noble button is carried forward in app.jsx', () => {
  it('the B&N marker is still present', () => {
    const app = read('src/components/app.jsx');
    expect(app).toContain('sq-barnes-noble-landing-v1');
    expect(app).toContain('Barnes & Noble');
    expect(app).toContain('onOpenBarnesAndNoble');
  });
});
