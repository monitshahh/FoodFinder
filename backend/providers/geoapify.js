// Geoapify provider. This is the ONLY file that knows Geoapify's request and response formats.
// Every function returns the app's provider-neutral shapes (see normalizeRestaurant), so a different
// provider can replace this file without touching routes or the frontend.
const config = require('../config');
const { ApiError } = require('../lib/errors');

const BASE_URL = 'https://api.geoapify.com';
const RESTAURANT_CATEGORY = 'catering.restaurant';

async function request(path, params) {
  if (!config.geoapifyKey) {
    throw new ApiError(503, 'Restaurant search is not configured on the server (missing API key).');
  }
  const url = new URL(path, BASE_URL);
  Object.entries({ ...params, apiKey: config.geoapifyKey }).forEach(([key, value]) => {
    if (value !== undefined && value !== '') url.searchParams.set(key, value);
  });

  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(config.upstreamTimeoutMs) });
  } catch (err) {
    const timedOut = err.name === 'TimeoutError';
    throw new ApiError(
      504,
      timedOut ? 'The restaurant data service took too long to respond.' : 'Could not reach the restaurant data service.'
    );
  }

  if (response.status === 429) throw new ApiError(429, 'The restaurant data service is busy. Try again in a moment.');
  if (response.status === 401 || response.status === 403) {
    throw new ApiError(502, "The server's API key was rejected by the data provider.");
  }
  if (!response.ok) throw new ApiError(502, 'The restaurant data service returned an error.');
  return response.json();
}

// ---- Normalization (pure functions, unit tested with fixtures) -------------------------------

function haversineMeters(lat1, lon1, lat2, lon2) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return Math.round(6371000 * 2 * Math.asin(Math.sqrt(a)));
}

function titleCase(key) {
  return key
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

// "catering.restaurant.italian" -> "Italian". The generic "catering.restaurant" key is skipped.
function cuisinesFromCategories(categories = []) {
  const prefix = `${RESTAURANT_CATEGORY}.`;
  return categories
    .filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length).split('.')[0])
    .filter((key, index, all) => all.indexOf(key) === index)
    .map(titleCase);
}

// Diet info is true only when the data says so. null means "unknown", never "no".
function dietFlag(categories, name) {
  return categories.includes(name) ? true : null;
}

// Geoapify's address_line2 is the street address without the restaurant name; drop the country suffix.
const stripCountry = (text) => (text ? text.replace(/, United States of America$/, '') : null);

function normalizeRestaurant(feature, origin) {
  const p = feature?.properties || {};
  const coords = feature?.geometry?.coordinates;
  const lon = p.lon ?? coords?.[0];
  const lat = p.lat ?? coords?.[1];
  if (!p.place_id || !p.name || typeof lat !== 'number' || typeof lon !== 'number') return null; // unusable record

  const categories = p.categories || [];
  const distanceMeters =
    typeof p.distance === 'number'
      ? Math.round(p.distance)
      : origin
        ? haversineMeters(origin.lat, origin.lon, lat, lon)
        : null;

  return {
    id: p.place_id,
    name: p.name,
    cuisines: cuisinesFromCategories(categories),
    address: stripCountry(p.address_line2) || stripCountry(p.formatted),
    lat,
    lon,
    distanceMeters,
    vegetarian: dietFlag(categories, 'vegetarian'),
    vegan: dietFlag(categories, 'vegan'),
  };
}

function normalizeSearchResponse(data, origin) {
  const seen = new Set();
  const restaurants = [];
  (data?.features || []).forEach((feature) => {
    const restaurant = normalizeRestaurant(feature, origin);
    if (restaurant && !seen.has(restaurant.id)) {
      seen.add(restaurant.id);
      restaurants.push(restaurant);
    }
  });
  return restaurants;
}

// Place Details adds contact info and hours, but only where OpenStreetMap contributors entered it.
function normalizeDetails(data) {
  const features = data?.features || [];
  const p = (features.find((f) => f.properties?.feature_type === 'details') || features[0])?.properties;
  if (!p) return null;
  // Only an explicit "yes" counts. false or missing both become null: we never claim a service is absent.
  const yes = (value) => (value === true || value === 'yes' ? true : null);
  const facilities = p.facilities || {}; // live responses nest takeaway, delivery, etc. here

  return {
    id: p.place_id || null,
    phone: p.contact?.phone || p.phone || null,
    website: p.website || p.contact?.website || null,
    openingHours: p.opening_hours || null, // raw OpenStreetMap syntax, shown as-is
    outdoorSeating: yes(facilities.outdoor_seating),
    takeaway: yes(facilities.takeaway),
    delivery: yes(facilities.delivery),
    wheelchair: yes(facilities.wheelchair),
  };
}

function normalizeGeocode(data) {
  const first = data?.results?.[0] || data?.features?.[0]?.properties;
  if (!first || typeof first.lat !== 'number' || typeof first.lon !== 'number') return null;
  return {
    lat: first.lat,
    lon: first.lon,
    // "New Brunswick, NJ, United States of America" -> "New Brunswick, NJ"
    label: (first.formatted || first.city || first.postcode || 'Selected location').replace(/, United States of America$/, ''),
  };
}

// ---- Public provider API ---------------------------------------------------------------------

async function geocode(text) {
  const data = await request('/v1/geocode/search', {
    text,
    limit: 1,
    format: 'json',
    bias: `countrycode:${config.defaultCountry}`,
  });
  return normalizeGeocode(data);
}

async function searchRestaurants({ lat, lon, radius, cuisine, diet }) {
  const data = await request('/v2/places', {
    categories: cuisine ? `${RESTAURANT_CATEGORY}.${cuisine}` : RESTAURANT_CATEGORY,
    conditions: diet || undefined,
    filter: `circle:${lon},${lat},${radius}`,
    bias: `proximity:${lon},${lat}`, // makes Geoapify return `distance` and rank nearest first
    limit: 60,
  });
  return normalizeSearchResponse(data, { lat, lon });
}

async function getRestaurantDetails(id) {
  const data = await request('/v2/place-details', { id });
  return normalizeDetails(data);
}

module.exports = {
  geocode,
  searchRestaurants,
  getRestaurantDetails,
  // exported for tests
  normalizeRestaurant,
  normalizeSearchResponse,
  normalizeDetails,
  normalizeGeocode,
  haversineMeters,
};
