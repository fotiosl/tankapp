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
});
