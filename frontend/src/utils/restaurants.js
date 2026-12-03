// Pure helpers for filtering, sorting and formatting. No React here, so they are easy to unit test.

const METERS_PER_MILE = 1609.34;

export const CUISINES = [
  { value: 'american', label: 'American' },
  { value: 'burger', label: 'Burgers' },
  { value: 'chinese', label: 'Chinese' },
  { value: 'indian', label: 'Indian' },
  { value: 'italian', label: 'Italian' },
  { value: 'japanese', label: 'Japanese' },
  { value: 'korean', label: 'Korean' },
  { value: 'mediterranean', label: 'Mediterranean' },
  { value: 'mexican', label: 'Mexican' },
  { value: 'pizza', label: 'Pizza' },
  { value: 'seafood', label: 'Seafood' },
  { value: 'steak_house', label: 'Steak house' },
  { value: 'sushi', label: 'Sushi' },
  { value: 'thai', label: 'Thai' },
  { value: 'vietnamese', label: 'Vietnamese' },
];

export const RADIUS_OPTIONS_MILES = [0.5, 1, 2, 5, 10];

export const milesToMeters = (miles) => Math.round(miles * METERS_PER_MILE);

export function formatDistance(meters) {
  if (typeof meters !== 'number') return null;
  const miles = meters / METERS_PER_MILE;
  if (miles < 0.1) return `${Math.max(10, Math.round((meters * 3.28084) / 10) * 10)} ft`; // nearest 10 ft
  return `${miles.toFixed(1)} mi`;
}

// Name search is a client-side filter because the provider's results are already loaded.
export function filterAndSort(restaurants, { name = '', sort = 'distance' } = {}) {
  const needle = name.trim().toLowerCase();
  const filtered = needle ? restaurants.filter((r) => r.name.toLowerCase().includes(needle)) : restaurants;

  const sorted = [...filtered];
  if (sort === 'name') {
    sorted.sort((a, b) => a.name.localeCompare(b.name));
  } else {
    // Restaurants without a distance go last instead of being treated as distance 0.
    sorted.sort((a, b) => (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity));
  }
  return sorted;
}

// `random` is injectable so tests don't depend on Math.random.
export function pickRandom(list, random = Math.random) {
  if (list.length === 0) return null;
  return list[Math.floor(random() * list.length)];
}

export const directionsUrl = ({ lat, lon }) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;

// Websites come from community-edited map data, so only allow plain http(s) links.
export function safeWebsite(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

export const phoneHref = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;
