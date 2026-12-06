// The only module that talks to the backend. Components never call fetch directly.
// Every function accepts an AbortSignal so a newer request can cancel an older one.
const BASE_URL = import.meta.env.VITE_API_URL || ''; // empty = same origin (Vite proxies /api in development)

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function getJson(path, params, signal) {
  const query = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== '')
  ).toString();

  let response;
  try {
    response = await fetch(`${BASE_URL}${path}${query ? `?${query}` : ''}`, { signal });
  } catch (err) {
    if (err.name === 'AbortError') throw err; // callers use this to ignore cancelled requests
    throw new ApiError('Could not reach FoodFinder. Check your connection and try again.', 0);
  }

  let body = null;
  try {
    body = await response.json();
  } catch (err) {
    if (err.name === 'AbortError') throw err; // cancelled while the body was downloading
    // non-JSON body (for example an HTML page from a proxy or a missing route); handled below
  }

  if (!response.ok) {
    // A 5xx without our JSON error shape comes from a proxy or gateway, not from the API itself.
    // In development that means the Express server is not running.
    const apiDown = !body && response.status >= 500;
    const message =
      body?.error ||
      (apiDown
        ? "FoodFinder's server isn't responding. If you are running it locally, start it with `npm run dev`."
        : response.status === 429
          ? 'Too many requests. Please wait a moment.'
          : 'Something went wrong. Please try again.');
    throw new ApiError(message, response.status);
  }
  // A successful response must be a JSON object. Anything else (an HTML page served with 200, malformed JSON, a bare
  // string) means the request never reached the API, so fail with a clear message instead of returning null.
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(
      'FoodFinder received an unexpected response from the server. Please try again, or check that the API is deployed.',
      response.status
    );
  }
  return body;
}

const unexpected = () => new ApiError('FoodFinder received an unexpected response from the server.', 200);

export async function geocode(text, signal) {
  const place = await getJson('/api/geocode', { q: text }, signal);
  if (!Number.isFinite(place.lat) || !Number.isFinite(place.lon)) throw unexpected();
  return place;
}

export async function searchRestaurants({ lat, lon, radiusMeters, cuisine, diet }, signal) {
  const data = await getJson('/api/restaurants', { lat, lon, radius: radiusMeters, cuisine, diet }, signal);
  if (!Array.isArray(data.restaurants)) throw unexpected();
  return data.restaurants;
}

export const getRestaurantDetails = (id, signal) => getJson(`/api/restaurants/${encodeURIComponent(id)}`, {}, signal);
