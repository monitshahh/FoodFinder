# Deploying FoodFinder on Vercel (free Hobby plan)

One Vercel project serves everything: the React build as static files and the existing Express app as a Vercel Function. The browser calls `/api/...` on the same origin, so there is no CORS setup and no second host. Cost: $0 on the Hobby plan. Limits below were checked on 2026-12-03; hosts change them, so re-check before relying on them.

```
Browser ──> Vercel project
             ├─ static files  (frontend/dist)
             └─ /api/*  ──rewrite──>  api/index.js  ──>  backend/app.js (Express)  ──> Geoapify
```

## How it is wired

| File | Role |
|---|---|
| `vercel.json` | Install and build commands, output directory `frontend/dist`, the `/api/*` rewrite, and security headers for the static files |
| `api/index.js` | Vercel Function entry. Exports the same Express app that `backend/server.js` runs locally |
| `backend/` | Unchanged API code; `npm run dev` still starts it with `server.js` |

I used the long-standing Functions pattern, not Vercel **Services**. Services (a `services` block in `vercel.json` with `frontend/` and `backend/` roots) would suit this layout, but Vercel lists it as **Beta**, and I preferred a stable path for a public demo. Switching later means moving config into `vercel.json`, not changing application code.

## Checked against the docs (2026-12-06)

Read: Vercel's Express, Node.js runtime, `vercel.json` and project-configuration pages.

| Point | Finding |
|---|---|
| A root `api/` file becomes a function | Documented. Related routes should share one function behind rewrites, which is what this repo does |
| An Express app as the export | Documented: an Express app is a standard Node `(req, res)` handler; the Express page describes the whole app becoming one function |
| Static files win over rewrites | Documented: the filesystem is checked before rewrites. The repo has no static file under `/api` and no catch-all SPA rewrite, so `/api/*` cannot be served by the frontend |
| `installCommand` installs both apps | `npm --prefix backend ci && npm --prefix frontend ci` installs the API's and the frontend's dependencies; both lockfiles are committed |
| `express.static()` is ignored on Vercel | Not used here; the frontend is served from `frontend/dist` by Vercel's CDN |

**Public deployment check (2026-12-06).** The live demo at [foodfinder-rho.vercel.app](https://foodfinder-rho.vercel.app/) returned restaurants for New Brunswick, rendered map results, loaded the restaurant details dialog and updated results with the vegetarian filter. These checks confirm that the currently deployed app can route those frontend requests through the Express function to Geoapify; they do not test every route, cold start, proxy configuration or cache behavior. The automated-test and build results in the README are the repository's separate dated local verification record and were not rerun for this documentation update.

For deployment troubleshooting: a 500 caused by a missing module can indicate a dependency-bundling problem; the JSON 404 `{"error":"Not found."}` can indicate that a rewritten request reached Express under the wrong path. Neither occurred during the public checks above. Keep the configuration and verification steps below when setting up another deployment.

## Vercel settings

Use the existing Vercel project linked to `monitshahh/FoodFinder` (or import the repo as a new project), then:

| Setting | Value |
|---|---|
| Root Directory | leave empty (repository root) |
| Framework Preset | Other |
| Install / Build / Output | already set by `vercel.json`: `npm --prefix backend ci && npm --prefix frontend ci`, `npm --prefix frontend run build`, `frontend/dist` (the dashboard shows them as overridden; leave them) |
| Production Branch | `main` |
| Deployment Protection | **Off** for Production (Project Settings, Deployment Protection), so visitors need no Vercel login |
| Node.js Version | 22.x (Project Settings, General). The frontend toolchain (Vite 8) needs 22.12 or newer |

Environment variables (Project Settings, Environment Variables, all environments):

| Name | Value | Notes |
|---|---|---|
| `GEOAPIFY_API_KEY` | your key | Server-side only. Mark as Sensitive. Never prefix with `VITE_` |
| `TRUST_PROXY` | `1` | Vercel documents `x-forwarded-for` as the client's public IP. See the check below |
| `DAILY_CREDIT_BUDGET` | `2500` | Per server instance; see "Serverless limits" |

Not needed: `VITE_API_URL` (leave unset so the app calls the same origin) and `CORS_ORIGINS` (same origin).

## Deploy

1. Set the environment variables and settings above in the Vercel dashboard (enter the Geoapify key there; never put it in the repo or a chat).
2. Push `main`. Vercel redeploys automatically; other branches get preview deployments. Check a preview deployment first if you can: it is the only place the items under "Checked against the docs" can be confirmed.
3. Open the project URL. The home page should load, and `https://<project>.vercel.app/api/health` should return `{"status":"ok","providerConfigured":true}`.

## Verify after deploying

```bash
curl -s https://<project>.vercel.app/api/health
curl -si "https://<project>.vercel.app/api/geocode?q=Austin" | grep -iE "^HTTP|cache-control|x-vercel-cache"
curl -s "https://<project>.vercel.app/api/restaurants?lat=30.27&lon=-97.74&radius=2000" | head -c 200
```

- The second request should return `cache-control: public, s-maxage=86400...`; repeating it should show `x-vercel-cache: HIT` once the edge has stored it.
- In the browser's network tab, only your own host and `tile.openstreetmap.org` should appear, never `geoapify.com`, and the key should appear in no page source or request.

### Check the proxy setting
`TRUST_PROXY=1` is right if Vercel's `x-forwarded-for` holds just the visitor's address, which is what its docs describe (it overwrites the header rather than forwarding client-supplied values). Vercel does not document how many entries the header has, so verify:

1. From your computer, run `curl -si https://<project>.vercel.app/api/health | grep -i ratelimit-remaining` a few times; the number should fall by one each time.
2. From a different network (a phone on mobile data), run it too. If it **continues your computer's count** instead of starting near 59, everyone shares one bucket: change `TRUST_PROXY` to `2` (or `0`) and repeat. Never use `true`.

Instances are separate (see below), so counts can also restart between requests; that alone is not a failure. A shared bucket looks like two networks seeing one steadily falling number.

## Serverless limits: what is and is not enforced

On Vercel, requests may be served by different function instances, and instances start and stop as traffic changes. Vercel reuses a warm instance for requests that arrive close together but does not guarantee it.

| Control | Where it lives | What that means |
|---|---|---|
| Response cache (`cache.js`) | instance memory | Lost on cold start; not shared between instances |
| Rate limit (60 per minute per IP) | instance memory | Per instance. A visitor whose requests land on several instances can exceed 60 a minute in total. It reduces abuse; it is not a hard limit |
| Daily credit budget (`DAILY_CREDIT_BUDGET`) | instance memory | **Not a global quota.** Each instance counts separately and restarts at zero, so total spend can exceed the figure. Geoapify's own 3,000 credits a day is the only real limit |
| CDN cache (`Cache-Control: s-maxage`) | Vercel's shared edge cache | **Shared across all instances.** Successful geocode (24 h), search (10 min) and details (24 h) responses are served from the edge for the same URL, without running a function or spending credits. It is the one cross-instance control, and it is keyed by exact URL |

If Geoapify's quota is reached it answers 429 and the app shows "The restaurant data service is busy"; nothing breaks permanently, and credits renew daily. The Geoapify dashboard is the source of truth for usage.

### Is Redis needed?
Not for a portfolio demo. A shared store such as Upstash Redis (free tier) would make the rate limit and budget genuinely global, at the cost of an external account, an extra dependency, a network call per request, and free-tier command limits I have not verified. I have **not** provisioned anything. If you want it, I will check Upstash's current free-tier terms first and ask for approval before creating an account.

## Hobby plan limits (Vercel docs)
- Functions: up to 300 s duration, 2 GB memory, 4.5 MB request and response body.
- Included per month: 1,000,000 function invocations, 4 active CPU hours, 360 GB-hours of provisioned memory, 100 GB fast data transfer, 1,000,000 CDN requests.
- 100 deployments a day, one concurrent build, 45 minute builds.
- Per Vercel, exceeding Hobby limits means waiting until usage resets (30 days) rather than being billed. Watch the Usage tab anyway.
- Vercel's Terms of Service govern acceptable use. I could not read the terms text; Hobby is generally meant for personal, non-commercial projects, which a portfolio demo is. Confirm at vercel.com/legal/terms if the project ever becomes a business.

## Other limits
- **Geoapify free plan:** 3,000 credits a day, 5 requests a second. Geocoding costs 1 credit, Places 1 per 20 results (we request up to 60, so 3), Place Details 1. Geoapify's [terms](https://www.geoapify.com/terms-and-conditions/) allow free-plan production use "with some limitations" that they do not list, and require Geoapify and OpenStreetMap attribution (the footer and map provide both). They say nothing either way about caching or proxying; ask them to confirm before any commercial launch.
- **Map tiles:** OpenStreetMap's public tile server, for light use ([policy](https://operations.osmfoundation.org/policies/tiles/)).
- **Cold starts:** Functions normally start in well under a second, so the page-load wake-up ping used for a sleeping host was removed.

## Optional: Content-Security-Policy (untested)
Add this to the `headers` block in `vercel.json` and test it on a preview deployment first, since a wrong CSP blocks the map:

```
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```

`style-src 'unsafe-inline'` is needed because Leaflet positions the map with inline styles.

## Rollback
In the Vercel dashboard, open Deployments and promote an earlier deployment, or revert the commit and push.
