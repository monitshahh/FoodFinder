# FoodFinder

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

The Geoapify key lives only on the server. The server also validates input, caches responses, rate-limits per IP, caps daily Geoapify spending, and times out slow upstream calls. Because only `providers/geoapify.js` knows the provider's formats, another provider means writing one module with the same three functions.

## Getting started

Requires Node 22.12 or newer (the frontend toolchain needs it; the backend runs on 18+).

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
cd frontend && npm test                             # 25 tests: filter/sort/pick logic, API error messages, full app flow
cd frontend && npx playwright install               # once: Chromium, Firefox and WebKit
cd frontend && npm run test:e2e                     # 22 browser tests in each of the 3 engines (API mocked)
cd frontend && npm run build
```

Unit, component and end-to-end tests use made-up fixtures, not live data, so they spend no Geoapify credits.

## Verification

Last run 2026-12-03, on this machine.

| Check | Result |
|---|---|
| Backend tests | 14 of 14 pass |
| Frontend unit and component tests | 25 of 25 pass |
| Playwright, Chromium / Firefox / WebKit | 22 / 22 / 22 pass |
| Production build | succeeds; initial JavaScript 53.5 kB gzip (98.8 kB before the map was code-split) |
| Lighthouse, production build, home page | performance 100, accessibility 100, best practices 100, SEO 100 on mobile and desktop |
| axe-core (WCAG 2 A/AA) | 0 violations on home, results, details dialog and Saved, at desktop and phone width |
| Live Geoapify | geocode, search with filters and details verified against the real API |
| Gitleaks 8.30.1, working tree | no leaks |
| `npm audit` | 0 vulnerabilities in both projects |

Semgrep could not be installed here (the download failed twice and it has no official native-Windows support), so there is no Semgrep result; security was checked with Gitleaks and a manual review of CORS, validation, error handling, headers and rate limiting.

## Deployment

Not deployed yet. [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) has the plan and exact steps for one Vercel Hobby project ($0): the React build as static files and the Express app as a Vercel Function, on the same origin (`vercel.json` and `api/index.js`).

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
- Lighthouse covered the home page only; other states were checked with axe-core.
- Not tested on real phones or on macOS/iOS Safari, only in Playwright's WebKit engine.
