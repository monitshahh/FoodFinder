const { ApiError } = require('./errors');

const MAX_RADIUS_M = 25000;
// Cuisine keys verified against the live Geoapify Places API (each returned HTTP 200).
const CUISINES = ['american','burger','chinese','indian','italian','japanese','korean','mediterranean','mexican','pizza','seafood','steak_house','sushi','thai','vietnamese'];
const PLACE_ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

function parseNumber(value, name, min, max) {
  const num = Number(value);
  if (value === undefined || value === '' || !Number.isFinite(num) || num < min || num > max) {
    throw new ApiError(400, `${name} must be a number between ${min} and ${max}.`);
  }
  return num;
}

function parseGeocodeQuery(query) {
  const text = String(query.q || '').trim();
  if (text.length < 2 || text.length > 120) {
    throw new ApiError(400, 'Enter a city, ZIP code or address (2-120 characters).');
  }
  return { text };
}

function parseSearchQuery(query) {
  const lat = parseNumber(query.lat, 'lat', -90, 90);
  const lon = parseNumber(query.lon, 'lon', -180, 180);
  const radius = query.radius === undefined ? 5000 : parseNumber(query.radius, 'radius', 100, MAX_RADIUS_M);

  let cuisine = '';
  if (query.cuisine) {
    cuisine = String(query.cuisine).toLowerCase();
    if (!CUISINES.includes(cuisine)) throw new ApiError(400, 'Unknown cuisine.');
  }

  const diet = query.diet === undefined || query.diet === '' ? '' : String(query.diet);
  if (diet && !['vegetarian', 'vegan'].includes(diet)) throw new ApiError(400, 'diet must be vegetarian or vegan.');

  return { lat, lon, radius: Math.round(radius), cuisine, diet };
}

function parsePlaceId(id) {
  if (!PLACE_ID_PATTERN.test(String(id))) throw new ApiError(400, 'Invalid restaurant id.');
  return String(id);
}

module.exports = { parseGeocodeQuery, parseSearchQuery, parsePlaceId, MAX_RADIUS_M };
