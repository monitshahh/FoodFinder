// Central place for environment configuration so the rest of the code never reads process.env directly.
require('dotenv').config();

module.exports = {
  port: Number(process.env.PORT) || 5000,
  geoapifyKey: process.env.GEOAPIFY_API_KEY || '',
  // Comma-separated list of browser origins allowed to call this API.
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  // Used only to rank geocoding results (a bias, not a filter), so travelers can still search abroad.
  defaultCountry: (process.env.DEFAULT_COUNTRY || 'us').toLowerCase(),
  // Number of reverse proxies in front of this server (1 on Render, Railway, Fly). Needed so the rate limiter sees each
  // visitor's real IP instead of the proxy's. Leave 0 when the server is reached directly.
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
  // Geoapify's free plan is 3,000 credits/day. Stay below it. Costs per call are in app.js.
  dailyCreditBudget: Number(process.env.DAILY_CREDIT_BUDGET) || 2500,
  upstreamTimeoutMs: 8000,
  // Cache lifetimes. Search results change slowly; place details even more so.
  cacheTtl: { geocode: 24 * 3600e3, search: 10 * 60e3, details: 24 * 3600e3 },
  rateLimit: { windowMs: 60e3, max: 60 },
};
