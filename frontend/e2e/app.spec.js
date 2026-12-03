// End-to-end tests. The API is mocked with FIXTURE restaurants (made up, not live data); OSM map tiles are blocked
// so tests are fast and don't hit the public tile server.
import { test, expect } from '@playwright/test';

const CENTER = { lat: 40.4936, lon: -74.4436 };
const fixtures = [
  { id: 'fx-aaaa-0001', name: 'Alpha Pizza', cuisines: ['Pizza'], address: '1 Fixture St, Testville', lat: 40.494, lon: -74.444, distanceMeters: 300, vegetarian: true, vegan: null },
  { id: 'fx-aaaa-0002', name: 'Zed Noodle Bar', cuisines: ['Japanese'], address: '2 Fixture St, Testville', lat: 40.495, lon: -74.445, distanceMeters: 900, vegetarian: null, vegan: null },
  { id: 'fx-aaaa-0003', name: 'Mid Tacos', cuisines: ['Mexican'], address: null, lat: 40.492, lon: -74.442, distanceMeters: 1500, vegetarian: null, vegan: null },
];

// Installs mocks and returns the list of search requests the app made.
async function mockApi(page, { restaurants = fixtures, searchStatus = 200, searchError } = {}) {
  const searches = [];
  await page.route(/tile\.openstreetmap\.org/, (route) => route.abort());
  await page.route((url) => url.pathname === '/api/geocode', (route) =>
    route.fulfill({ json: { ...CENTER, label: 'Testville, NJ' } })
  );
  await page.route((url) => url.pathname === '/api/restaurants', (route) => {
    searches.push(new URL(route.request().url()).searchParams);
    if (searchError === 'network') return route.abort();
    if (searchStatus !== 200) return route.fulfill({ status: searchStatus, json: { error: 'The restaurant data service is busy. Try again in a moment.' } });
    return route.fulfill({ json: { restaurants } });
  });
  await page.route(/\/api\/restaurants\/fx-/, (route) =>
    route.fulfill(
      route.request().url().endsWith('0003')
        ? { status: 404, json: { error: 'none' } }
        : { json: { phone: '+1 555 0100', website: 'https://example.com', openingHours: 'Mo-Su 09:00-17:00', takeaway: true } }
    )
  );
  return searches;
}

async function search(page, text = 'Testville') {
  await page.goto('/');
  await page.getByLabel('City, ZIP code or address').fill(text);
  await page.getByRole('button', { name: 'Find restaurants' }).click();
  await expect(page.getByText(/restaurants? near/)).toBeVisible();
}

const names = (page) => page.getByRole('list', { name: 'Restaurants' }).getByRole('heading', { level: 3 }).allTextContents();

test('search shows a sorted list, a count and one map marker per restaurant', async ({ page }) => {
  await mockApi(page);
  await search(page);
  await expect(page.getByText('3 restaurants near Testville, NJ')).toBeVisible();
  expect(await names(page)).toEqual(['Alpha Pizza', 'Zed Noodle Bar', 'Mid Tacos']);
  // 3 restaurant markers + 1 non-interactive search-center marker
  await expect(page.locator('path.leaflet-interactive')).toHaveCount(3);
});

test('filters are sent to the API together; name and sort work in the browser', async ({ page }) => {
  const searches = await mockApi(page);
  await search(page);

  await page.getByLabel('Cuisine').selectOption('italian');
  await page.getByLabel('Diet').selectOption('vegetarian');
  await page.getByLabel('Within').selectOption('5');
  await expect.poll(() => searches.at(-1)?.get('cuisine')).toBe('italian');
  const last = searches.at(-1);
  expect(last.get('diet')).toBe('vegetarian');
  expect(last.get('radius')).toBe('8047');

  await page.getByLabel('Sort by').selectOption('name');
  expect(await names(page)).toEqual(['Alpha Pizza', 'Mid Tacos', 'Zed Noodle Bar']);
  await page.getByLabel('Name contains').fill('taco');
  expect(await names(page)).toEqual(['Mid Tacos']);

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect.poll(() => searches.at(-1)?.get('cuisine') ?? '').toBe('');
  expect(await names(page)).toHaveLength(3);
});

test('clicking a map marker selects the matching row', async ({ page }) => {
  await mockApi(page);
  await search(page);
  await page.locator('path.leaflet-interactive').first().dispatchEvent('click');
  await expect(page.locator('li[aria-current="true"]')).toHaveCount(1);
});

test('"Search this area" appears after panning and searches the new center', async ({ page }) => {
  const searches = await mockApi(page);
  await search(page);
  await expect(page.getByRole('button', { name: 'Search this area' })).toHaveCount(0);

  const box = await page.locator('.map').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 250, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();

  await page.getByRole('button', { name: 'Search this area' }).click();
  await expect.poll(() => searches.length).toBe(2);
  expect(Number(searches[1].get('lon'))).toBeGreaterThan(CENTER.lon); // panned east of the original center
  await expect(page.getByText(/near the map area/)).toBeVisible();
});

test('details dialog shows fetched info, valid links, and returns focus on Escape', async ({ page }) => {
  await mockApi(page);
  await search(page);
  const trigger = page.getByRole('button', { name: 'Details for Alpha Pizza' });
  await trigger.click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('+1 555 0100')).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'example.com' })).toHaveAttribute('href', 'https://example.com/');
  await expect(dialog.getByText('Takeaway')).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Get directions' })).toHaveAttribute('href', /destination=40\.494,-74\.444/);

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('details explain when a place has no extra data', async ({ page }) => {
  await mockApi(page);
  await search(page);
  await page.getByRole('button', { name: 'Details for Mid Tacos' }).click();
  await expect(page.getByText(/No phone, website or hours are listed/)).toBeVisible();
});

test('saved restaurants persist after a reload and can be removed', async ({ page }) => {
  await mockApi(page);
  await search(page);
  await page.getByRole('button', { name: 'Save Alpha Pizza' }).click();
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Saved (1)' })).toBeVisible();

  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Saved (1)' }).click();
  const saved = page.getByRole('list', { name: 'Saved restaurants' });
  await expect(saved.getByRole('heading', { name: 'Alpha Pizza' })).toBeVisible();

  await saved.getByRole('button', { name: /Remove Alpha Pizza/ }).click();
  await expect(page.getByText(/haven't saved any restaurants yet/)).toBeVisible();
});

test('random pick chooses only from the filtered list', async ({ page }) => {
  await mockApi(page);
  await search(page);
  await page.getByLabel('Name contains').fill('noodle');
  for (let i = 0; i < 3; i += 1) {
    await page.getByRole('button', { name: /Pick a restaurant/ }).click();
    await expect(page.getByRole('dialog')).toContainText('Zed Noodle Bar');
    await page.keyboard.press('Escape');
  }
  await page.getByLabel('Name contains').fill('nothing matches');
  await page.getByRole('button', { name: /Pick a restaurant/ }).click();
  await expect(page.getByRole('alert')).toContainText('no restaurants to pick from');
});

test('empty results, API errors and network failures give a way to recover', async ({ page }) => {
  await mockApi(page, { restaurants: [] });
  await search(page);
  await expect(page.getByText(/No restaurants found within 2 miles/)).toBeVisible();

  const errorPage = await page.context().newPage();
  await mockApi(errorPage, { searchStatus: 429 });
  await errorPage.goto('/');
  await errorPage.getByLabel('City, ZIP code or address').fill('Testville');
  await errorPage.getByRole('button', { name: 'Find restaurants' }).click();
  await expect(errorPage.getByRole('alert')).toContainText('busy');
  await expect(errorPage.getByRole('button', { name: 'Try again' })).toBeVisible();

  const offlinePage = await page.context().newPage();
  await mockApi(offlinePage, { searchError: 'network' });
  await offlinePage.goto('/');
  await offlinePage.getByLabel('City, ZIP code or address').fill('Testville');
  await offlinePage.getByRole('button', { name: 'Find restaurants' }).click();
  await expect(offlinePage.getByRole('alert')).toContainText('Could not reach FoodFinder');
});

test('empty input is rejected without calling the API', async ({ page }) => {
  const searches = await mockApi(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Find restaurants' }).click();
  await expect(page.getByText('Enter a city, ZIP code or address.')).toBeVisible();
  expect(searches).toHaveLength(0);
});

test('denied location permission shows guidance', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (success, failure) => failure({ code: 1, PERMISSION_DENIED: 1 });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Use my location' }).click();
  await expect(page.getByText(/Location access was blocked/)).toBeVisible();
});

test('granted location searches around the device position', async ({ page, context }) => {
  const searches = await mockApi(page);
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 40.7, longitude: -74.0 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Use my location' }).click();
  await expect(page.getByText('3 restaurants near Your location')).toBeVisible();
  expect(searches[0].get('lat')).toBe('40.7');
});

test('keyboard only: type a place, press Enter, tab to a row action and open details', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await page.getByLabel('City, ZIP code or address').focus();
  await page.keyboard.type('Testville');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/restaurants? near/)).toBeVisible();
  await page.getByRole('button', { name: 'Details for Alpha Pizza' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeFocused();
});

test.describe('phone layout', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('list and map toggle, filters start collapsed, no horizontal scroll', async ({ page }) => {
    await mockApi(page);
    await search(page);
    await expect(page.locator('details.filters')).not.toHaveAttribute('open', '');
    await expect(page.locator('.map')).toBeHidden();
    await page.getByRole('button', { name: 'Map', exact: true }).click();
    await expect(page.locator('.map')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Restaurants' })).toBeHidden();
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await expect(page.getByRole('list', { name: 'Restaurants' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
});

for (const width of [375, 768, 1024, 1440]) {
  test(`no horizontal overflow at ${width}px on any page`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await mockApi(page);
    await search(page);
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBe(0);
    await page.getByRole('button', { name: 'Details for Alpha Pizza' }).click();
    expect(await overflow()).toBe(0);
    await page.keyboard.press('Escape');
    await page.getByRole('navigation').getByRole('button', { name: 'Saved' }).click();
    expect(await overflow()).toBe(0);
  });
}

test('sample-city card runs a search and fills the input', async ({ page }) => {
  const searches = await mockApi(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Austin/ }).click();
  await expect(page.getByText(/restaurants? near/)).toBeVisible();
  await expect(page.getByLabel('City, ZIP code or address')).toHaveValue('Austin, TX');
  expect(searches).toHaveLength(1);
  await expect(page.getByRole('heading', { name: 'Not sure where to start?' })).toHaveCount(0);
});

test('Tab stays inside the open details dialog', async ({ page }) => {
  await mockApi(page);
  await search(page);
  await page.getByRole('button', { name: 'Details for Alpha Pizza' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('+1 555 0100')).toBeVisible();
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press('Shift+Tab');
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
});

test('a dead backend (empty 5xx from the proxy) tells the user the server is not responding', async ({ page }) => {
  await page.route(/tile\.openstreetmap\.org/, (route) => route.abort());
  await page.route((url) => url.pathname === '/api/geocode', (route) =>
    route.fulfill({ status: 500, contentType: 'text/plain', body: '' })
  );
  await page.goto('/');
  await page.getByLabel('City, ZIP code or address').fill('Testville');
  await page.getByRole('button', { name: 'Find restaurants' }).click();
  await expect(page.getByText(/server isn't responding/i)).toBeVisible();
});

test('validation error moves focus back to the location field', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Find restaurants' }).click();
  await expect(page.getByLabel('City, ZIP code or address')).toBeFocused();
});
