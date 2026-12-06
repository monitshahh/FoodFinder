# FoodFinder

[Live demo](https://foodfinder-rho.vercel.app/) · [Deployment guide](docs/DEPLOYMENT.md)

Originally developed in a three-person Rutgers Blueprint frontend fellowship team; the current version uses a React frontend and an Express API backed by Geoapify.

FoodFinder answers "where should I eat?". Search a city, ZIP code, address or your current location, filter by cuisine, distance and diet, explore the results on a map, save favorites, or let the app pick a restaurant for you.

![Home screen with the sample-city menu card](docs/screenshots/home.png)

![Desktop search with filters, results list and map](docs/screenshots/desktop-search.png)

<table>
  <tr>
    <td><img src="docs/screenshots/mobile-list.png" alt="Mobile results list" width="260"></td>
    <td><img src="docs/screenshots/mobile-map.png" alt="Mobile map view" width="260"></td>
    <td><img src="docs/screenshots/restaurant-details.png" alt="Restaurant details dialog" width="420"></td>
  </tr>
</table>

The screenshots are captures of the running app using live Geoapify data (New Brunswick, NJ). A capture of the Saved page is in [docs/screenshots/saved-restaurants.png](docs/screenshots/saved-restaurants.png).

## Features

- Search by city, ZIP code, address or device location, or start from the sample-city card on the home screen
- Filters: cuisine (15 categories), distance (0.5 to 10 miles), vegetarian or vegan options, name search, and sort by distance or name
- Leaflet map with a marker per restaurant, linked to the list, and "Search this area" after panning
- Details on demand: address, phone, website, opening hours and services when OpenStreetMap has them, plus a directions link
- Saved restaurants kept in the browser's localStorage
- "Can't decide?" picks at random from the restaurants currently shown, so every active filter applies
- Loading, empty, error and retry states; denied location permission is handled; the phone layout switches between list and map
- Keyboard accessible, with a focus-managed details dialog

## What the data does not include

Data comes from OpenStreetMap through Geoapify. It has no ratings, reviews, prices or photos, so the app shows none. Phone numbers, websites and hours exist only where contributors entered them, and opening hours are shown as raw text; the app never claims a place is "open now".

## Tech stack

React 18, Vite 8, Leaflet and React Leaflet, Express 4, Geoapify (Places, Place Details, Geocoding). Plain JavaScript and CSS custom properties; no UI framework. The map is code-split and loads after the first search.

## Architecture

```
Browser (React)  ->  Express API (backend/)  ->  Geoapify
```

Locally, `backend/server.js` runs the API. On Vercel, `api/index.js` exports the same Express app as a Function, so there is one implementation.

```
backend/
  app.js                 routes, CORS allowlist, rate limiting, credit budget, CDN cache headers, error handling
  config.js              all environment variables in one place
  providers/geoapify.js  the only file that knows Geoapify's formats; returns a provider-neutral model
  lib/                   input validation, TTL cache, daily credit budget, ApiError
  test/                  node:test suite with fixtures
frontend/
  src/services/api.js    the only module that calls the backend (fetch + AbortSignal)
  src/hooks/             useRestaurantSearch (search lifecycle), useSavedRestaurants (localStorage)
  src/utils/             pure filter, sort, random-pick and formatting functions
  src/components/        SearchForm, Filters, ResultsList, RestaurantMap, DetailsPanel, SavedList, ...
  src/styles/            tokens.css (design tokens), base.css, main.css
  e2e/                   Playwright tests (API mocked)
```

The Geoapify key lives only on the server. The server also validates input, caches responses, rate-limits per IP, tracks a per-instance daily Geoapify credit budget, and times out slow upstream calls. Because only `providers/geoapify.js` knows the provider's formats, another provider means writing one module with the same three functions.

## Getting started

Use Node.js 24.x, as pinned in the root `package.json` and used for the latest local verification.

```bash
(cd backend && npm install)
(cd frontend && npm install)
cp backend/.env.example backend/.env   # set GEOAPIFY_API_KEY (free key: https://myprojects.geoapify.com)

npm run dev    # API on http://localhost:5000, app on http://localhost:3000
```

| File | Variable | Purpose |
|---|---|---|
| `backend/.env` | `GEOAPIFY_API_KEY` | Geoapify key. Server-side only; never commit it. |
| `backend/.env` | `CORS_ORIGINS` | Browser origins allowed to call the API. Only needed when the app and API are on different origins (not on Vercel) |
| `backend/.env` | `DEFAULT_COUNTRY` | Country code that ranks geocoding results first (default `us`) |
| `backend/.env` | `TRUST_PROXY` | Reverse proxies in front of the server (default `0`; see the deployment guide) |
| `backend/.env` | `DAILY_CREDIT_BUDGET` | Geoapify credits the server may spend per UTC day (default 2500; the free plan allows 3000) |
| `frontend/.env` | `VITE_API_URL` | Backend URL when it is on another origin. Leave empty in development and on Vercel |

## Tests

```bash
cd backend && npm test                              # 14 tests: normalization, validation, caching, headers, credit budget, Vercel entry, errors
cd frontend && npm test                             # 30 tests: filter/sort/pick logic, API error and unexpected-response handling, full app flow
cd frontend && npx playwright install               # once: Chromium, Firefox and WebKit
cd frontend && npm run test:e2e                     # 22 browser tests in each of the 3 engines (API mocked)
cd frontend && npm run build
```

Unit, component and end-to-end tests use made-up fixtures, not live data, so they spend no Geoapify credits.

## Verification

Re-run 2026-12-06 on this machine (Windows, Node 24) after the Vercel changes:

| Check | Result |
|---|---|
| Backend tests | 14 of 14 pass |
| Frontend unit and component tests | 30 of 30 pass (25 existing plus 5 new tests for HTML, malformed or mis-shaped responses and 429) |
| Playwright, Chromium | 22 of 22 pass |
| Playwright, Firefox / WebKit | not re-run on 2026-12-06 (browsers not installed here); 22 / 22 each on 2026-12-03 |
| Production build | succeeds |
| API through `api/index.js` (the Vercel entry), live Geoapify | health, geocode (city, ZIP, address), invalid-place 404, bad-parameter 400, search (58 results), vegetarian / vegan / cuisine filters, restaurant details, and `Cache-Control: s-maxage` on geocode all pass |
| `npm audit` | 0 vulnerabilities in both projects |
| Geoapify key | not in any tracked file, the Git history, or the built `dist/` files; `backend/.env` is git-ignored and untracked |
| Live Vercel deployment | Owner reported successful deployment on 2026-12-06; independent production endpoint verification not recorded |

Results from 2026-12-03, not repeated because the later changes touch only the API service module and the deploy files: Lighthouse on the production build, home page, 100 / 100 / 100 / 100 (performance, accessibility, best practices, SEO) on mobile and desktop; axe-core (WCAG 2 A/AA) 0 violations on home, results, details dialog and Saved at desktop and phone width; Gitleaks 8.30.1 on the working tree, no leaks.

The first Vitest run on a cold file cache can fail with "Timeout waiting for worker" when the project sits in a OneDrive folder, because importing jsdom took about 48 s the first time and under 2 s once cached. Re-running the command passes; nothing in the tests needed changing.

Semgrep could not be installed here (the download failed twice and it has no official native-Windows support), so there is no Semgrep result; security was checked with Gitleaks and a manual review of CORS, validation, error handling, headers and rate limiting.

## Deployment

The current demo is at **[foodfinder-rho.vercel.app](https://foodfinder-rho.vercel.app/)**. The owner reported the new Vercel deployment working on December 6, 2026. The React build is served as static files and the Express API runs as a Vercel Function on the same origin. Production API and end-to-end checks have not been independently recorded in this repository.

[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) describes the architecture and deployment procedure. Use Node.js 24.x (the root package pins it), keep the repository root as the Vercel root directory, and let `vercel.json` define the install, build and output settings. Configure `GEOAPIFY_API_KEY` server-side; leave `VITE_API_URL` unset for same-origin calls. The guide contains historical pre-deployment verification notes.

## Data and map attribution

- Restaurant data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), served by [Geoapify](https://www.geoapify.com/). Both are credited in the app footer.
- Map tiles come from OpenStreetMap's public tile server, which suits light use. A busy deployment should use a tile provider with a service agreement ([policy](https://operations.osmfoundation.org/policies/tiles/)).
- Geoapify's free plan is 3,000 credits a day and 5 requests a second. Their [terms](https://www.geoapify.com/terms-and-conditions/) allow free-plan production use with unlisted limitations and require attribution; confirm with them before any real launch.

## Known limitations

- Results are capped at the nearest 60 places per search, and the app says so at the cap.
- OpenStreetMap coverage varies; many places have no phone or hours.
- No "open now" status: parsing OpenStreetMap hours safely needs a library and the place's timezone.
- Saved restaurants live in one browser, with no accounts or sync.
- The rate limiter, response cache and daily credit budget are in memory. They reset when the backend restarts, which happens on every deploy and, on a free host, after every idle period. They reduce risk but are not a guaranteed quota; Geoapify's own limit is the real one.
- On Vercel the API runs as serverless functions, so the cache, rate limiter and daily credit budget are per instance. A shared CDN cache (`Cache-Control: s-maxage`) is the only cross-instance control; Geoapify's own limit remains the real quota.
- A key for Yelp (the original data source) was committed early in the project and is still in Git history. It should be revoked in Yelp's dashboard; history was not rewritten.
- Lighthouse covered the home page only; other states were checked with axe-core.
- Not tested on real phones or on macOS/iOS Safari, only in Playwright's WebKit engine.
