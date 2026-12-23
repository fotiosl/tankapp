import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../../cloudflare/worker.js';

const STATIONS = 'https://tankapp.example/api/stations';
const SEARCH = `${STATIONS}?lat=52.52&lng=13.4&rad=5&type=all&sort=dist`;

/** @param {string} url @param {RequestInit} [init] */
const ask = (url, init) => worker.fetch(new Request(url, init));

describe('Cloudflare Worker', () => {
  beforeEach(() => {
    vi.stubEnv('TANKERKOENIG_API_KEY', 'test-key');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('answers unknown addresses with 404', async () => {
    expect((await ask('https://tankapp.example/api/unknown')).status).toBe(404);
  });

  it('runs the functions of the api folder', async () => {
    const response = await ask(`${STATIONS}?mode=status`);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({ ok: true, proxyConfigured: true });
    expect((await ask(STATIONS, { method: 'POST' })).status).toBe(405);
  });

  it('never lets the browser show old prices', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(Response.json({ ok: true, stations: [] }))));
    const response = await ask(SEARCH);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=0, must-revalidate');
  });

  it('allows the map tiles in the content security policy of both hosts', () => {
    const cloudflare = readFileSync('public/_headers', 'utf8').match(/Content-Security-Policy: (.+)/)?.[1];
    const vercel = readFileSync('vercel.json', 'utf8').match(/"(default-src [^"]+)"/)?.[1];
    expect(cloudflare?.trim()).toBe(vercel);
    const tiles = readFileSync('src/components/MapView.tsx', 'utf8').match(/TILE_URL = '(https:\/\/[^/]+)/)?.[1];
    expect(tiles).toBeDefined();
    expect(vercel).toContain(`img-src 'self' data: ${tiles};`);
  });
});
