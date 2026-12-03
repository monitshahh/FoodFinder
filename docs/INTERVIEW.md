# FoodFinder: interview preparation

Personal notes. Everything below was checked against the final code and a live Geoapify key.

## 60-second explanation

FoodFinder is a full-stack restaurant discovery app. You search a city, ZIP code or your location and get nearby restaurants as a list and on a Leaflet map. You can filter by cuisine, distance and diet, save favorites, and pick a random restaurant from whatever the filters leave. I built it because choosing where to eat is a real group-decision problem, and I wanted to practice a React frontend talking to my own REST API. The Express backend wraps the Geoapify Places and Geocoding APIs, so the API key never reaches the browser. It also validates input, caches results, rate-limits clients and normalizes the data into one provider-neutral shape.

## Files to know well

| File | Why |
|---|---|
| `backend/providers/geoapify.js` | API calls, error mapping, `normalizeRestaurant`, `haversineMeters` |
| `backend/app.js` | routes, `cached()` helper, rate limit, CORS, error middleware |
| `backend/lib/validate.js` | input validation rules |
| `frontend/src/hooks/useRestaurantSearch.js` | debounce, AbortController, status state machine |
| `frontend/src/utils/restaurants.js` | `filterAndSort`, `pickRandom`, `safeWebsite` |
| `frontend/src/hooks/useSavedRestaurants.js` | localStorage persistence |
| `frontend/src/App.jsx` | how state flows between hooks and components |
| `frontend/src/test/App.test.jsx` | integration tests and what is mocked |
| `frontend/src/services/api.js` | the one place that turns failures into user-readable errors (including "server isn't responding") |
| `frontend/src/components/MenuBoard.jsx` | the menu-card empty state; the dot leader motif is shared with result rows |
| `scripts/dev.js` | starts API and app together |

## Ten questions

1. **Why an Express backend instead of calling Geoapify from React?** A key in frontend code is visible to anyone. The proxy keeps it server-side, and also gives one place for validation, caching, rate limiting and timeouts. Geoapify says browser keys can't be treated as secret, which is why I didn't use one.
2. **How do you handle stale responses?** In `useRestaurantSearch`, the effect creates an `AbortController`. Its cleanup function aborts the previous request and clears the debounce timer whenever the center or filters change, and aborted requests are ignored in the catch block, so an old response can't overwrite a newer one.
3. **How does caching work and why?** `backend/lib/cache.js` is a Map with expiry times. Searches are keyed by location rounded to three decimals (about 110 m), radius, cuisine and diet, so tiny map nudges hit the cache. Geocoding and details live 24 hours. It protects the free daily credit limit. The limitation is that it's per-process and resets on restart.
4. **What is the "provider-neutral model" and why?** `normalizeRestaurant` converts Geoapify's GeoJSON into `{id, name, cuisines, address, lat, lon, distanceMeters, vegetarian, vegan}`. Routes and the UI never see provider fields, so replacing Geoapify means writing one new module with `geocode`, `searchRestaurants` and `getRestaurantDetails`.
5. **Why does unknown data use `null` instead of `false`?** OpenStreetMap only has tags where someone entered them. "No vegan tag" doesn't mean "no vegan food", so the UI shows a tag only when the value is `true`.
6. **How do filters and sorting work?** Cuisine, distance and diet change which places exist, so they go to the server as one request. Name search and sorting only rearrange loaded results, so they run in the browser in `filterAndSort` (a pure function with unit tests). Restaurants with no distance sort last rather than first.
7. **How does the random pick respect filters?** It picks from the already filtered and sorted `visible` list in `App.jsx`, never from the raw results. A test confirms a name filter limits the pick. When the list is empty, it shows a message instead of failing silently.
8. **How are saved restaurants stored?** `useSavedRestaurants` loads from localStorage with a lazy `useState` initializer and writes in an effect. Reads and writes are wrapped in try/catch because storage can be unavailable. I store the whole restaurant object so the Saved page works without searching, and drop `distanceMeters` because it was relative to one search.
9. **What security measures are in place?** Server-side key, an allowlisted CORS origin, validated and range-checked parameters, a cuisine allowlist (15 keys, each checked live) so user input can't reach the provider URL unchecked, a rate limit of 60 requests a minute per IP, an 8 s timeout, generic 500 messages, and website links limited to http(s) because the data is community-edited.
10. **What would you improve next?** Add opening-hours parsing with the restaurant's timezone to support "open now", move cache and rate limiting to Redis if it ever ran on more than one server, and add a screen-reader pass on the details dialog and a real tile provider for production.

## Two more questions worth preparing

11. **What did you do about bundle size?** Leaflet is the heaviest dependency but is needed only after the first search, so `App.jsx` loads `RestaurantMap` with `React.lazy`. Initial JavaScript went from 98.8 kB to 53.5 kB gzip, and the home page no longer downloads map code. A Suspense fallback shows "Loading map…".
12. **What is the design idea?** A printed menu. A dot leader joins each restaurant to its distance, the way a menu joins a dish to its price, and the home screen offers a menu card of sample cities instead of an empty page. Paper tones, a serif for names and ruled lines are shared with my AD Accounting site (a ledger there, a menu here), but the colors and layout are different.

13. **How do you protect the API quota?** A per-IP rate limit cannot protect a daily quota on its own, so `lib/budget.js` counts the credits the server spends (geocode 1, search 3, details 1; only cache misses cost) and returns a friendly 503 once the day's budget is gone, before Geoapify would cut the key off. It is in memory, which I call out as a limit.
14. **What did you learn deploying behind a proxy?** Without `trust proxy`, an Express rate limiter sees the proxy's IP for everyone, so all visitors share one bucket. `TRUST_PROXY=1` fixes it.

## Honest limits to mention

- No ratings, prices or photos: OpenStreetMap doesn't have them.
- Results are capped at the nearest 60 places per search.
- In-memory cache, rate limit and credit budget.
- Browser coverage is Playwright's Chromium, Firefox and WebKit engines, not real devices; Semgrep could not be installed on this machine.
- Map tiles use the public OpenStreetMap server, which suits light portfolio use only.

## A bug only WebKit found

Running the Playwright suite in WebKit failed two tests that passed in Chromium and Firefox. Safari does not give a button focus when you click it, so the details dialog had nothing to return focus to on close, and Safari's Tab order skips links, so my first/last-control focus trap let Shift+Tab escape. Fixes: the opener now passes the clicked button to the dialog explicitly, and a `focusin` guard pulls focus back if it ever lands outside the dialog. Good example of why I test more than one engine.

## A second bug found the same way

With the backend stopped, Vite's proxy answered with an empty 500, and the app showed only "Something went wrong". `api.js` now treats a 5xx with no JSON body as "the server isn't responding" and points to `npm run dev`. A unit test and a Playwright test cover it.

## A real bug the live check caught

The docs suggested takeaway and delivery were top-level fields. A live Place Details response nests them under `facilities`, so the first parser would have silently shown no services. I fixed `normalizeDetails`, and the test now uses the real shape. Good example for "tell me about debugging".

## Resume bullets

- Built FoodFinder, a full-stack restaurant search app (React, Vite, Leaflet, Express) with an API that proxies Geoapify so the key stays server-side, and added input validation, TTL caching, per-IP rate limiting and a daily credit budget to protect the free-tier quota.
- Cut initial JavaScript from 98.8 kB to 53.5 kB gzip (46 percent) by lazy-loading the map, and measured Lighthouse scores of 100 for performance, accessibility, best practices and SEO on a production build, with 0 axe-core violations across the interactive states.
- Wrote 61 automated tests (Node test runner, Vitest, React Testing Library, Playwright), ran the 22 end-to-end tests in Chromium, Firefox and WebKit (which caught a Safari-only focus bug), and verified the API against live Geoapify; Gitleaks and `npm audit` finished clean after upgrading the dev toolchain to Vite 8 and Vitest 5.
