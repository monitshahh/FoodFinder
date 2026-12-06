import { afterEach, describe, expect, it, vi } from 'vitest';
import { geocode, searchRestaurants } from '../services/api';

const respond = (status, body, contentType = 'application/json') =>
  vi.fn().mockResolvedValue(new Response(body, { status, headers: { 'Content-Type': contentType } }));

afterEach(() => vi.unstubAllGlobals());

describe('api error messages', () => {
  it('says the server is not responding when a proxy returns an empty 5xx', async () => {
    vi.stubGlobal('fetch', respond(500, '', 'text/plain'));
    await expect(geocode('Austin')).rejects.toThrow(/server isn't responding/i);
  });

  it('keeps the API error text when the API itself answers', async () => {
    vi.stubGlobal('fetch', respond(404, JSON.stringify({ error: 'No match.' })));
    await expect(geocode('Austin')).rejects.toThrow('No match.');
  });

  it('reports a network failure separately', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(geocode('Austin')).rejects.toThrow(/could not reach/i);
  });

  it('explains a 429 rate limit when the body is not JSON', async () => {
    vi.stubGlobal('fetch', respond(429, 'slow down', 'text/plain'));
    await expect(geocode('Austin')).rejects.toThrow(/too many requests/i);
  });

  it('rejects an HTML page returned with status 200 instead of returning null', async () => {
    vi.stubGlobal('fetch', respond(200, '<!doctype html><html></html>', 'text/html'));
    await expect(geocode('Austin')).rejects.toThrow(/unexpected response/i);
  });

  it('rejects malformed JSON returned with status 200', async () => {
    vi.stubGlobal('fetch', respond(200, '{"lat": 40.', 'application/json'));
    await expect(searchRestaurants({ lat: 1, lon: 2 })).rejects.toThrow(/unexpected response/i);
  });

  it('rejects JSON with the wrong structure', async () => {
    vi.stubGlobal('fetch', respond(200, JSON.stringify({ lat: 'x' })));
    await expect(geocode('Austin')).rejects.toThrow(/unexpected response/i);
    vi.stubGlobal('fetch', respond(200, JSON.stringify({ restaurants: 'nope' })));
    await expect(searchRestaurants({ lat: 1, lon: 2 })).rejects.toThrow(/unexpected response/i);
    vi.stubGlobal('fetch', respond(200, JSON.stringify([1, 2])));
    await expect(geocode('Austin')).rejects.toThrow(/unexpected response/i);
  });

  it('still returns valid data and passes cancellation through', async () => {
    vi.stubGlobal('fetch', respond(200, JSON.stringify({ lat: 40.48, lon: -74.45, label: 'New Brunswick' })));
    await expect(geocode('New Brunswick')).resolves.toMatchObject({ lat: 40.48 });
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(abort));
    await expect(geocode('x')).rejects.toMatchObject({ name: 'AbortError' });
  });
});
