import { afterEach, describe, expect, it, vi } from 'vitest';
import { geocode } from '../services/api';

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
});
