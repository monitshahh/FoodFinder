// Captures real screenshots of the running app (live backend + Geoapify). Usage: node e2e/screenshots.mjs <outDir> [tag]
// Not part of the test suite: it spends a few live API credits per run.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const outDir = process.argv[2] || 'screenshots';
const tag = process.argv[3] || '';
mkdirSync(outDir, { recursive: true });

const sizes = [
  { name: '375', width: 375, height: 812 },
  { name: '768', width: 768, height: 1024 },
  { name: '1024', width: 1024, height: 768 },
  { name: '1440', width: 1440, height: 900 },
];

const browser = await chromium.launch();
const problems = [];

for (const size of sizes) {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height } });
  const page = await context.newPage();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(`${size.name} console ${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`${size.name} pageerror: ${e.message}`));

  await page.goto('http://localhost:3000');
  await page.screenshot({ path: `${outDir}/${tag}home-${size.name}.png` });

  await page.getByLabel('City, ZIP code or address').fill('New Brunswick, NJ');
  await page.getByRole('button', { name: 'Find restaurants' }).click();
  await page.getByText(/restaurants near/).waitFor();
  await page.waitForTimeout(1500); // let map tiles load
  await page.screenshot({ path: `${outDir}/${tag}results-${size.name}.png` });
  if (size.width < 800) {
    await page.getByRole('button', { name: 'Map', exact: true }).click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${outDir}/${tag}map-${size.name}.png` });
    await page.getByRole('button', { name: 'List', exact: true }).click();
  }

  await page.getByRole('button', { name: /Details for/ }).first().click();
  await page.getByRole('dialog').waitFor();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${outDir}/${tag}details-${size.name}.png` });
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: /^Save / }).first().click();
  await page.getByRole('button', { name: /^Saved/ }).first().click().catch(() => {});
  await page.getByRole('navigation').getByRole('button', { name: /^Saved/ }).click();
  await page.screenshot({ path: `${outDir}/${tag}saved-${size.name}.png` });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 0) problems.push(`${size.name}: horizontal overflow of ${overflow}px`);
  await context.close();
}

await browser.close();
console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'no console errors or horizontal overflow');
