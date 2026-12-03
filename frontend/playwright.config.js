import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run the real frontend in Chromium. API responses are mocked inside the tests,
// so they are repeatable and never spend Geoapify credits.
export default defineConfig({
  testDir: './e2e',
  testMatch: '*.spec.js',
  timeout: 30000,
  retries: 0,
  reporter: 'list',
  use: { baseURL: 'http://localhost:3000', viewport: { width: 1280, height: 800 } },
  // Run the same suite in all three engines: `npm run test:e2e` (or `npx playwright test --project=firefox`).
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: true,
    timeout: 60000,
  },
});
