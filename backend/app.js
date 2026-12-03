const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const config = require('./config');
const { ApiError } = require('./lib/errors');
const { createCache } = require('./lib/cache');
const { parseGeocodeQuery, parseSearchQuery, parsePlaceId } = require('./lib/validate');
const { createBudget } = require('./lib/budget');
const defaultProvider = require('./providers/geoapify');

// The provider is injected so tests can run the whole API without network access.
// Geoapify credits per upstream call: geocoding 1, Places 1 per 20 results (we ask for up to 60), details 1.
const COST = { geocode: 1, search: 3, details: 1 };

function createApp(provider = defaultProvider, { dailyCreditBudget = config.dailyCreditBudget } = {}) {
  const app = express();
  const cache = createCache();
  const budget = createBudget(dailyCreditBudget);

  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); // the API only returns JSON; never let a browser guess otherwise
    next();
  });
  app.use(cors({ origin: config.corsOrigins }));
  app.use(
    '/api',
    rateLimit({
      windowMs: config.rateLimit.windowMs,
      max: config.rateLimit.max,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Too many requests. Please wait a minute and try again.' },
    })
  );

  // Lets a shared CDN (Vercel's edge cache) keep successful responses. Unlike the in-memory cache below, that cache
  // is shared by every server instance, so repeats are answered without waking a function or spending credits.
  const shareable = (res, ttlMs) => {
    const seconds = Math.floor(ttlMs / 1000);
    res.set('Cache-Control', `public, s-maxage=${seconds}, stale-while-revalidate=${Math.min(seconds, 3600)}`);
  };

  // Look in the cache first so repeated searches don't spend provider credits.
  // Only cache misses spend provider credits, so the daily budget is charged here.
  async function cached(key, ttl, cost, load) {
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    budget.spend(cost);
    const value = await load();
    cache.set(key, value, ttl);
    return value;
  }

  // Wraps async handlers so thrown ApiErrors reach the error middleware.
  const route = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);

  app.get('/api/health', (req, res) => res.json({ status: 'ok', providerConfigured: Boolean(config.geoapifyKey) }));

  // City, ZIP code or address -> coordinates
  app.get(
    '/api/geocode',
    route(async (req, res) => {
      const { text } = parseGeocodeQuery(req.query);
      const place = await cached(`geo:${text.toLowerCase()}`, config.cacheTtl.geocode, COST.geocode, () => provider.geocode(text));
      if (!place) throw new ApiError(404, `We couldn't find "${text}". Check the spelling or try a ZIP code.`);
      shareable(res, config.cacheTtl.geocode);
      res.json(place);
    })
  );

  // Restaurants around a point
  app.get(
    '/api/restaurants',
    route(async (req, res) => {
      const params = parseSearchQuery(req.query);
      // Rounding to ~110 m means tiny map nudges reuse the cached result.
      const key = `search:${params.lat.toFixed(3)},${params.lon.toFixed(3)},${params.radius},${params.cuisine},${params.diet}`;
      const restaurants = await cached(key, config.cacheTtl.search, COST.search, () => provider.searchRestaurants(params));
      shareable(res, config.cacheTtl.search);
      res.json({ restaurants });
    })
  );

  // Extra details (phone, website, hours) for one restaurant, fetched only when the user opens it
  app.get(
    '/api/restaurants/:id',
    route(async (req, res) => {
      const id = parsePlaceId(req.params.id);
      const details = await cached(`details:${id}`, config.cacheTtl.details, COST.details, () => provider.getRestaurantDetails(id));
      if (!details) throw new ApiError(404, 'No extra details are available for this restaurant.');
      shareable(res, config.cacheTtl.details);
      res.json(details);
    })
  );

  // Any other path gets a JSON 404 instead of Express's default HTML error page.
  app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof ApiError) return res.status(err.status).json({ error: err.message });
    console.error('Unexpected server error:', err.message);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  });

  return app;
}

module.exports = { createApp };
