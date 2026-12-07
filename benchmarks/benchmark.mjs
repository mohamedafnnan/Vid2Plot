import { chromium } from 'playwright';
import fs from 'node:fs/promises';

const clipPath = '/tmp/vid2plot-benchmark/matched-96f.mp4';
const baseUrl = 'http://127.0.0.1:4173/';
const results = [];

async function run(label, query) {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const logs = [];
  const failedRequests = [];
  page.on('console', msg => { if (msg.type() === 'error' || msg.type() === 'warning') logs.push(`${msg.type()}: ${msg.text()}`); });
  page.on('requestfailed', req => failedRequests.push({ url: req.url(), failure: req.failure()?.errorText ?? 'unknown' }));
  page.on('crash', () => logs.push('page crashed'));
  const startedAt = Date.now();
  try {
    await page.goto(`${baseUrl}${query}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.locator('#file').setInputFiles(clipPath);
    await page.waitForFunction(() => document.querySelector('#fileInfo')?.textContent?.includes('400 × 300'), null, { timeout: 30000 });
    await page.locator('#videoPreset').selectOption('fidelity');
    await page.locator('#exportPreset').selectOption('custom');
    for (const [id, value] of Object.entries({ frames: '96', fps: '24', width: '400', budget: '9000', slots: '96', ppf: '1500', curveTolerance: '0.3' })) {
      await page.locator(`#${id}`).fill(value);
    }
    await page.locator('#convert').click();
    await page.waitForFunction(() => !document.querySelector('#preview')?.hasAttribute('hidden'), null, { timeout: 240000 });
    await page.waitForFunction(() => Boolean(window.__vid2plotDesmosMetrics?.formulaCount), null, { timeout: 240000 });
    const initial = await page.evaluate(() => ({
      metrics: structuredClone(window.__vid2plotDesmosMetrics),
      dom: {
        descendants: document.querySelector('#desmosCalculator')?.getElementsByTagName('*').length ?? 0,
        expressionItems: document.querySelectorAll('.dcg-expression-item').length,
        expressionClasses: document.querySelectorAll('.dcg-expression-class').length,
      },
      status: document.querySelector('#embeddedCalculatorStatus')?.textContent ?? '',
    }));
    const playStarted = performance.now();
    await page.locator('#play').click();
    await page.waitForTimeout(6500);
    await page.locator('#play').click();
    const final = await page.evaluate(() => ({
      metrics: structuredClone(window.__vid2plotDesmosMetrics),
      playback: structuredClone(window.__vid2plotPlaybackMetrics ?? null),
      dom: {
        descendants: document.querySelector('#desmosCalculator')?.getElementsByTagName('*').length ?? 0,
        expressionItems: document.querySelectorAll('.dcg-expression-item').length,
        expressionClasses: document.querySelectorAll('.dcg-expression-class').length,
      },
      status: document.querySelector('#embeddedCalculatorStatus')?.textContent ?? '',
    }));
    results.push({ label, query, elapsedMs: Date.now() - startedAt, playElapsedMs: performance.now() - playStarted, initial, final, logs, failedRequests });
    console.log(JSON.stringify(results.at(-1)));
  } catch (error) {
    const state = await page.evaluate(() => ({
      fileInfo: document.querySelector('#fileInfo')?.textContent ?? '',
      notice: document.querySelector('#notice')?.textContent ?? '',
      status: document.querySelector('#embeddedCalculatorStatus')?.textContent ?? '',
      metrics: window.__vid2plotDesmosMetrics ?? null,
      playback: window.__vid2plotPlaybackMetrics ?? null,
    })).catch(() => ({}));
    console.error(JSON.stringify({ label, error: String(error), state, logs, failedRequests }));
    process.exitCode = 1;
  } finally {
    await context.close();
    await browser.close();
  }
}

await run('collapsed', '?desmosExpressions=collapsed');
await run('expanded', '');
await fs.writeFile('/tmp/vid2plot-benchmark/results.json', JSON.stringify(results, null, 2));
