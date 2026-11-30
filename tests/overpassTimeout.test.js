// Overpass Timeout Fix v1 (`sq-overpass-timeout-v1`): the map showed
// "None found nearby" with no pins at River Oaks (and at the Agora
// area too), because the live /api/nearby-places endpoint returned
// an empty array. The OSM data exists — a direct POST to the mail.ru
// Overpass mirror returns 60 places for River Oaks. The server
// never got them.
//
// Root cause: fetchOverpassJson tried kumi first (times out),
// then mail.ru (the only working mirror, ~10s to answer), then
// overpass-api.de (502s). The nearby-places primary call passed
// NO timeout, so it used the 5s default — the mail.ru request was
// aborted at 5s, before its ~10s answer arrived. The other mirrors
// failed too, fetchOverpassJson threw 'All Overpass endpoints
// failed', and the endpoint's catch returned res.json([]). The
// fallback queries (which already pass 9000/12000/14000ms) were
// never reached, because they only run when the primary returns
// 0 elements — not when it throws.
//
// The fix (server-only): the nearby-places primary call passes
// { timeoutMs: 20000 }, the building-footprint call passes
// { timeoutMs: 15000 }, and mail.ru is tried first in the mirrors
// array. The 5s default and the fallback timeouts are unchanged.
//
// These are source-content tests: server/socket.js boots a server
// on import and cannot run in vitest (same limitation as the
// join-race / moderation / strikes / jukebox kits — their server
// wiring is verified by node --check + code read).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const socketSrc = readFileSync(join(here, '..', 'server', 'socket.js'), 'utf8');

function fetchOverpassJsonBody() {
  const start = socketSrc.indexOf('async function fetchOverpassJson');
  expect(start).toBeGreaterThan(-1);
  const end = socketSrc.indexOf('function dedupeByTypeAndId', start);
  expect(end).toBeGreaterThan(start);
  return socketSrc.slice(start, end);
}

function nearbyPlacesBody() {
  const start = socketSrc.indexOf("app.get('/api/nearby-places'");
  expect(start).toBeGreaterThan(-1);
  const end = socketSrc.indexOf("app.get('/api/building-footprint'", start);
  expect(end).toBeGreaterThan(start);
  return socketSrc.slice(start, end);
}

function buildingFootprintBody() {
  const start = socketSrc.indexOf("app.get('/api/building-footprint'");
  expect(start).toBeGreaterThan(-1);
  const end = socketSrc.indexOf("app.get('/api/indoor-layout'", start);
  expect(end).toBeGreaterThan(start);
  return socketSrc.slice(start, end);
}

function indoorLayoutBody() {
  const start = socketSrc.indexOf("app.get('/api/indoor-layout'");
  expect(start).toBeGreaterThan(-1);
  const end = socketSrc.indexOf("app.post('/api/community-locations'", start);
  expect(end).toBeGreaterThan(start);
  return socketSrc.slice(start, end);
}

describe('sq-overpass-timeout-v1 marker', () => {
  it('the marker is present in server/socket.js', () => {
    const hits = socketSrc.split('sq-overpass-timeout-v1').length - 1;
    expect(hits).toBeGreaterThanOrEqual(3);
  });
});

describe('the working mirror is tried first', () => {
  it('mail.ru is the first endpoint in the mirrors array', () => {
    const body = fetchOverpassJsonBody();
    const mailRu = body.indexOf('https://maps.mail.ru/osm/tools/overpass/api/interpreter');
    const kumi = body.indexOf('https://overpass.kumi.systems/api/interpreter');
    const de = body.indexOf('https://overpass-api.de/api/interpreter');
    expect(mailRu).toBeGreaterThan(-1);
    expect(kumi).toBeGreaterThan(-1);
    expect(de).toBeGreaterThan(-1);
    expect(mailRu).toBeLessThan(kumi);
    expect(kumi).toBeLessThan(de);
  });

  it('the function still falls through to the next mirror on failure', () => {
    const body = fetchOverpassJsonBody();
    // The for loop keeps going on a non-ok response and on a throw.
    expect(body).toContain('for (const endpoint of endpoints)');
    expect(body).toContain('if (!response.ok) continue;');
    expect(body).toContain('throw new Error(\'All Overpass endpoints failed\');');
  });
});

describe('the 5s default is unchanged', () => {
  it('fetchOverpassJson still defaults to 5000ms with a 3000ms floor', () => {
    const body = fetchOverpassJsonBody();
    expect(body).toContain('Math.max(3000, Number(options?.timeoutMs) || 5000)');
  });
});

describe('nearby-places primary query gets 20s', () => {
  it('the primary call passes timeoutMs 20000', () => {
    const body = nearbyPlacesBody();
    expect(body).toContain('fetchOverpassJson(query, { timeoutMs: 20000 })');
  });

  it('the 20s primary call runs before the fallback queries', () => {
    const body = nearbyPlacesBody();
    const primary = body.indexOf('fetchOverpassJson(query, { timeoutMs: 20000 })');
    const broad = body.indexOf('fetchOverpassJson(broadNamedBusinessQuery, { timeoutMs: 9000 })');
    expect(primary).toBeGreaterThan(-1);
    expect(broad).toBeGreaterThan(-1);
    expect(primary).toBeLessThan(broad);
  });

  it('the fallback timeouts are unchanged (9000 / 12000 / 14000)', () => {
    const body = nearbyPlacesBody();
    expect(body).toContain('fetchOverpassJson(broadNamedBusinessQuery, { timeoutMs: 9000 })');
    expect(body).toContain('fetchOverpassJson(genericNamedPlaceQuery, { timeoutMs: 12000 })');
    expect(body).toContain('fetchOverpassJson(expandedNamedPlaceQuery, { timeoutMs: 14000 })');
  });
});

describe('building-footprint query gets 15s', () => {
  it('the footprint call passes timeoutMs 15000', () => {
    const body = buildingFootprintBody();
    expect(body).toContain('fetchOverpassJson(query, { timeoutMs: 15000 })');
  });

  it('the footprint handler makes exactly one Overpass call', () => {
    const body = buildingFootprintBody();
    const calls = body.split('fetchOverpassJson(').length - 1;
    expect(calls).toBe(1);
  });
});

describe('indoor-layout timeouts are untouched', () => {
  it('the strict/broad/expanded step timeouts are still 6500 / 9000 / 12000', () => {
    const body = indoorLayoutBody();
    expect(body).toContain("step.mode === 'strict' ? 6500 : (step.mode === 'broad' ? 9000 : 12000)");
    expect(body).toContain('fetchOverpassJson(query, { timeoutMs })');
  });
});
