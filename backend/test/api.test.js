// Backend tests. They use hand-written FIXTURES shaped like Geoapify responses (based on its docs).
// They are not live restaurant data; live responses are checked separately with a real API key.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../app');
const { ApiError } = require('../lib/errors');
const geoapify = require('../providers/geoapify');

const placesFixture = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        name: 'Fixture Trattoria',
        place_id: 'fixture-place-0001',
        formatted: '1 Test St, Testville',
        lat: 40.5,
        lon: -74.4,
        distance: 120.4,
        categories: ['catering', 'catering.restaurant', 'catering.restaurant.italian', 'vegetarian'],
      },
    },
    // duplicate id, nameless place and a place without distance must be handled
    { properties: { name: 'Duplicate', place_id: 'fixture-place-0001', lat: 40.5, lon: -74.4 } },
    { properties: { place_id: 'fixture-place-0002', lat: 40.5, lon: -74.4 } },
    { properties: { name: 'No Distance Diner', place_id: 'fixture-place-0003', lat: 40.51, lon: -74.4, categories: [] } },
  ],
};

test('normalizeSearchResponse drops unusable records and duplicates, keeps unknown data as null', () => {
  const list = geoapify.normalizeSearchResponse(placesFixture, { lat: 40.5, lon: -74.4 });
  assert.equal(list.length, 2);
  assert.deepEqual(list[0].cuisines, ['Italian']);
  assert.equal(list[0].vegetarian, true);
  assert.equal(list[0].vegan, null); // unknown is null, not false
  assert.equal(list[0].distanceMeters, 120);
  assert.ok(list[1].distanceMeters > 1000 && list[1].distanceMeters < 1200); // computed fallback (~1.1 km)
});

test('normalizeDetails returns null for fields the data does not have', () => {
  const details = geoapify.normalizeDetails({
    // shape copied from a real Place Details response: services are nested under `facilities`
    features: [{ properties: { feature_type: 'details', place_id: 'x', website: 'https://example.com', facilities: { takeaway: true, delivery: false } } }],
  });
  assert.equal(details.website, 'https://example.com');
  assert.equal(details.takeaway, true);
  assert.equal(details.delivery, null); // explicit false is not shown as a service
  assert.equal(details.phone, null);
  assert.equal(details.openingHours, null);
});

test('normalizeGeocode reads both json and geojson shapes', () => {
  assert.deepEqual(geoapify.normalizeGeocode({ results: [{ lat: 1, lon: 2, formatted: 'A' }] }), { lat: 1, lon: 2, label: 'A' });
  assert.equal(geoapify.normalizeGeocode({ features: [{ properties: { lat: 1, lon: 2, city: 'B' } }] }).label, 'B');
  assert.equal(geoapify.normalizeGeocode({ results: [] }), null);
});

// ---- Route tests with a fake provider --------------------------------------------------------

async function withServer(provider, run) {
  const server = createApp(provider).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await run(base);
  } finally {
    server.close();
  }
}

test('GET /api/restaurants validates input', async () => {
  await withServer({}, async (base) => {
    for (const query of ['', '?lat=abc&lon=1', '?lat=95&lon=1', '?lat=1&lon=1&radius=999999', '?lat=1&lon=1&cuisine=DROP%20TABLE', '?lat=1&lon=1&diet=keto']) {
      const res = await fetch(`${base}/api/restaurants${query}`);
      assert.equal(res.status, 400, query);
    }
  });
});

test('GET /api/restaurants caches identical searches', async () => {
  let calls = 0;
  const provider = { searchRestaurants: async () => { calls += 1; return [{ id: 'a' }]; } };
  await withServer(provider, async (base) => {
    const url = `${base}/api/restaurants?lat=40.4862&lon=-74.4518&radius=3000`;
    await fetch(url);
    // a tiny map nudge (same ~110 m cell) should still hit the cache
    const res = await fetch(`${base}/api/restaurants?lat=40.4864&lon=-74.4519&radius=3000`);
    assert.deepEqual(await res.json(), { restaurants: [{ id: 'a' }] });
    assert.equal(calls, 1);
  });
});

test('provider errors are passed through with their status and message', async () => {
  const provider = { searchRestaurants: async () => { throw new ApiError(429, 'busy'); } };
  await withServer(provider, async (base) => {
    const res = await fetch(`${base}/api/restaurants?lat=1&lon=1`);
    assert.equal(res.status, 429);
    assert.deepEqual(await res.json(), { error: 'busy' });
  });
});

test('unexpected errors do not leak internals', async () => {
  const provider = { geocode: async () => { throw new Error('secret stack detail'); } };
  await withServer(provider, async (base) => {
    const res = await fetch(`${base}/api/geocode?q=Newark`);
    assert.equal(res.status, 500);
    assert.ok(!JSON.stringify(await res.json()).includes('secret'));
  });
});

test('geocode returns 404 when nothing matches, and validates details ids', async () => {
  await withServer({ geocode: async () => null }, async (base) => {
    assert.equal((await fetch(`${base}/api/geocode?q=zzzzzz`)).status, 404);
    assert.equal((await fetch(`${base}/api/geocode?q=a`)).status, 400);
    assert.equal((await fetch(`${base}/api/restaurants/bad%20id`)).status, 400);
  });
});

test('unknown paths return a JSON 404', async () => {
  await withServer({}, async (base) => {
    for (const path of ['/api/nope', '/etc/passwd']) {
      const res = await fetch(base + path);
      assert.equal(res.status, 404);
      assert.deepEqual(await res.json(), { error: 'Not found.' });
    }
  });
});

test('responses disable content sniffing and hide the framework', async () => {
  await withServer({}, async (base) => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-powered-by'), null);
  });
});

// ---- Daily credit budget ---------------------------------------------------------------------

const { createBudget } = require('../lib/budget');

test('budget refuses spending past the daily limit and resets on a new UTC day', () => {
  let now = new Date('2026-12-03T10:00:00Z');
  const budget = createBudget(5, () => now);
  budget.spend(3);
  budget.spend(2);
  assert.throws(() => budget.spend(1), (err) => err instanceof ApiError && err.status === 503);
  now = new Date('2026-12-04T00:00:01Z');
  budget.spend(5); // a new day starts from zero
  assert.equal(budget.spent, 5);
});

test('only cache misses spend credits; an exhausted budget returns a friendly 503', async () => {
  let calls = 0;
  const fake = { geocode: async () => { calls += 1; return { lat: 1, lon: 2, label: 'X' }; } };
  const server = createApp(fake, { dailyCreditBudget: 2 }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(`${base}/api/geocode?q=Alpha`)).status, 200); // 1 credit
    assert.equal((await fetch(`${base}/api/geocode?q=Alpha`)).status, 200); // cached, free
    assert.equal((await fetch(`${base}/api/geocode?q=Beta`)).status, 200); // 2nd credit
    const res = await fetch(`${base}/api/geocode?q=Gamma`);
    assert.equal(res.status, 503);
    assert.match((await res.json()).error, /try again tomorrow/i);
    assert.equal(calls, 2); // the provider was never called for the refused request
  } finally {
    server.close();
  }
});

// ---- Vercel entry point and shared-cache headers ---------------------------------------------

test('the Vercel entry exports the Express app and serves the existing routes under /api', async () => {
  const entry = require('../../api/index');
  assert.equal(typeof entry, 'function'); // an Express app is a (req, res) handler, which is what Vercel invokes
  const server = require('node:http').createServer(entry).listen(0);
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).status, 'ok');
  } finally {
    server.close();
  }
});

test('successful lookups are CDN-cacheable; health checks and errors are not', async () => {
  const fake = { geocode: async () => ({ lat: 1, lon: 2, label: 'X' }) };
  await withServer(fake, async (base) => {
    const ok = await fetch(`${base}/api/geocode?q=Austin`);
    assert.match(ok.headers.get('cache-control'), /public, s-maxage=86400/);
    assert.equal((await fetch(`${base}/api/health`)).headers.get('cache-control'), null);
    const bad = await fetch(`${base}/api/geocode?q=a`);
    assert.equal(bad.status, 400);
    assert.equal(bad.headers.get('cache-control'), null);
  });
});
