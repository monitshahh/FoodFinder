# Deploying FoodFinder (zero cost)

Nothing has been deployed yet. This is the plan and the exact steps. Limits below were checked on 2026-12-03 and hosts change them, so re-check before relying on them.

## Architecture

```
Browser ──> Cloudflare Pages (static React build)
   │
   └──────> Render free web service (Express API) ──> Geoapify
```

| Part | Host | Why |
|---|---|---|
| Frontend (`frontend/dist`) | Cloudflare Pages | Static files, unlimited bandwidth and requests, 500 builds a month on the free plan ([limits](https://developers.cloudflare.com/pages/platform/limits)). The page loads instantly and never sleeps. |
| Backend (`backend/`) | Render free web service | Runs plain Node with no changes. 750 free instance hours a month per workspace, which covers one always-on service ([docs](https://render.com/docs/free)). |

Netlify also works for the frontend; it reads the same `public/_headers` file.

I chose two hosts over serving everything from Express because a sleeping Render service would then delay the whole page, not just the first search.

## Limits that matter

- **Cold start.** Render spins a free service down after 15 minutes without traffic, and waking it takes up to about a minute. The app mitigates this: when `VITE_API_URL` is set, `warmUpServer()` pings `/api/health` as soon as the page opens, so the server wakes while the visitor types. The first search after a long idle can still be slow. This is acceptable for a portfolio demo, not for a product.
- **Do not keep it awake with a pinger.** The 750 hour pool is shared by the whole workspace; a second always-on service would exhaust it and Render then suspends all free services until the next month.
- **Geoapify free plan:** 3,000 credits a day and 5 requests a second ([pricing](https://www.geoapify.com/pricing/)). Geocoding costs 1 credit, Places costs 1 per 20 results (we ask for up to 60, so 3), Place Details costs 1 ([details](https://www.geoapify.com/pricing-details/)). One fresh search is about 4 credits, so the free plan covers roughly 700 uncached searches a day. Caching makes repeats free.
- **Quota protection in the app:** a per-IP limit of 60 requests a minute, plus `DAILY_CREDIT_BUDGET` (default 2,500), which stops the server from calling Geoapify once the day's budget is spent and returns "try again tomorrow". **The budget, the rate-limit counters and the response cache all live in the server's memory and reset whenever the backend restarts or wakes from sleep** (on Render's free tier that happens after every idle period and every deploy). They reduce risk but do not guarantee the quota: the real limit is Geoapify's own 3,000 credits a day, and the dashboard at myprojects.geoapify.com is the source of truth. A durable budget would need a shared store such as Redis.
- **Terms.** Geoapify's [terms and conditions](https://www.geoapify.com/terms-and-conditions/) (version 5, February 2024) say commercial use of the free plan is allowed in development and, "with some limitations", in production, and to contact them for details; the limitations are not listed. Attribution to OpenStreetMap and to Geoapify is mandatory on the free plan, and the app footer provides both. The terms say nothing either way about caching results, proxying through your own server, or showing results on OpenStreetMap tiles. A single-key backend proxy with caching is the normal pattern, but if this ever becomes more than a portfolio demo, ask Geoapify to confirm in writing.
- **Map tiles** come from OpenStreetMap's public server, which is for light use ([policy](https://operations.osmfoundation.org/policies/tiles/)). Move to a tile provider if traffic grows.
- **Key restrictions.** Render's free outbound IPs are not fixed, so you cannot lock the Geoapify key to an IP. The key stays server-side only, and the per-IP limit and daily budget are the controls.

## Steps

### 0. Before you start
1. Revoke the old Yelp key found in git history (see the README).
2. Commit and push the project to GitHub (your decision; not done).
3. Have your Geoapify key ready. It goes only into Render's environment settings, never into a file in the repo.

### 1. Backend on Render
1. Render dashboard → New → Web Service → connect the GitHub repo.
2. Settings: Root Directory `backend`, Runtime Node, Build Command `npm install`, Start Command `npm start`, Instance Type Free, Health Check Path `/api/health`.
3. Environment variables:

   | Name | Value |
   |---|---|
   | `GEOAPIFY_API_KEY` | your key (mark as secret) |
   | `TRUST_PROXY` | `1` as the starting value; see "Check the proxy setting" below. Without it every visitor shares one rate-limit bucket. |
   | `DAILY_CREDIT_BUDGET` | `2500` |
   | `NODE_VERSION` | `22` (the backend runs on Node 18 or newer; 22 keeps it in line with the frontend toolchain) |
   | `CORS_ORIGINS` | set in step 3, once the frontend URL exists |

   Do not set `PORT`; Render provides it.
4. Deploy, then open `https://<service>.onrender.com/api/health`. Expect `{"status":"ok","providerConfigured":true}`.

### 2. Frontend on Cloudflare Pages
1. Workers & Pages → Create → Pages → connect the same repo.
2. Settings: Root directory `frontend`, Build command `npm run build`, Build output directory `dist`.
3. Environment variables: `VITE_API_URL` = `https://<service>.onrender.com` (no trailing slash), `NODE_VERSION` = `22.12` or newer. The build uses Vite 8, which needs Node 20.19+ or 22.12+; the project declares `>=22.12.0` in `frontend/package.json`.
4. Deploy. Note the URL, for example `https://foodfinder.pages.dev`.

### 3. Connect them
1. In Render, set `CORS_ORIGINS` to the exact Pages origin, with no path or trailing slash. Render redeploys.
2. Open the Pages URL and search a city. Browser dev tools should show requests only to the Pages host, the Render host and `tile.openstreetmap.org`, and never to `geoapify.com`.

### 4. Verify
```bash
curl -s https://<service>.onrender.com/api/health
curl -si -H "Origin: https://evil.example" https://<service>.onrender.com/api/health | grep -i access-control   # prints nothing
curl -si -H "Origin: https://<your-pages-host>" https://<service>.onrender.com/api/health | grep -i access-control   # echoes your origin
```

### 5. Check the proxy setting
Render's documentation does not state how many proxies sit in front of a service, and community reports disagree, so verify instead of assuming. The rate limiter should count each visitor separately:

1. From your computer, run `curl -si https://<service>.onrender.com/api/health | grep -i ratelimit-remaining` a few times. The number should drop by one each time.
2. From a different network (a phone on mobile data), run the same request. If it **continues from your computer's count** instead of starting at 59, all visitors share one bucket: the server is seeing a proxy's address.
3. Fix: change `TRUST_PROXY` to `2` (or `0`) and repeat the check. Stop when each network has its own count. Never use `true`, which would let clients forge their IP with a header.

## Optional: Content-Security-Policy (untested)
Add this line to `frontend/public/_headers` after the URLs are known, and test it on a preview deployment first, since a wrong CSP blocks the map or the API:

```
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self' https://<service>.onrender.com; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```

`style-src 'unsafe-inline'` is needed because Leaflet positions the map with inline styles.

## Rollback and cost
- Both hosts redeploy from Git; roll back by redeploying a previous commit.
- Total cost: $0 on the free tiers. If Render's free tier changes, the fallback is any host that runs Node (the backend has no host-specific code).
