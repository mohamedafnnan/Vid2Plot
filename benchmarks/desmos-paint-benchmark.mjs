import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const playwrightModule = process.env.PLAYWRIGHT_MODULE ?? 'playwright';
const { chromium } = await import(playwrightModule);
const baseUrl = process.env.VID2PLOT_URL ?? 'http://127.0.0.1:4173/';
const clipPath = process.env.VID2PLOT_CLIP;
const outputPath = process.env.VID2PLOT_BENCHMARK_OUTPUT ?? '/tmp/vid2plot-paint-benchmark.json';
if (!clipPath) throw new Error('Set VID2PLOT_CLIP to a matched 96-frame, 24-FPS video.');
const benchmarkConfig = {
  frames: process.env.VID2PLOT_FRAMES ?? '96',
  fps: process.env.VID2PLOT_FPS ?? '24',
  width: process.env.VID2PLOT_WIDTH ?? '400',
  budget: process.env.VID2PLOT_BUDGET ?? '9000',
  slots: process.env.VID2PLOT_SLOTS ?? '96',
  ppf: process.env.VID2PLOT_PPF ?? '1500',
  curveTolerance: process.env.VID2PLOT_CURVE_TOLERANCE ?? '0.3',
};

async function run(mode) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH ?? undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const compositorFrames = [];
  let collecting = false;
  let previousHash = '';
  let changedBitmaps = 0;
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    if (!collecting) return;
    const hash = createHash('sha256').update(data).digest('hex');
    if (hash !== previousHash) changedBitmaps++;
    previousHash = hash;
    compositorFrames.push({ timestamp: metadata.timestamp ?? null, hash });
  });
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('requestfailed', req => errors.push(`request failed: ${req.url()}`));

  try {
    await page.goto(`${baseUrl}?desmosExpressions=collapsed&desmosUpdate=${mode}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.locator('#file').setInputFiles(clipPath);
    await page.waitForFunction(() => document.querySelector('#fileInfo')?.textContent?.includes('400 × 300'), null, { timeout: 30000 });
    await page.locator('#videoPreset').selectOption('fidelity');
    await page.locator('#exportPreset').selectOption('custom');
    await page.evaluate((values) => {
      for (const [id, value] of Object.entries(values)) {
        const control = document.getElementById(id);
        if (!control) throw new Error(`missing ${id}`);
        control.value = value;
        control.dispatchEvent(new Event('input', { bubbles: true }));
        control.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, benchmarkConfig);
    await page.locator('#convert').click();
    await page.waitForFunction(() => !document.querySelector('#preview')?.hasAttribute('hidden'), null, { timeout: 240000 });
    await page.waitForFunction(() => Boolean(window.__vid2plotDesmosMetrics?.formulaCount), null, { timeout: 240000 });

    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, everyNthFrame: 1 });
    collecting = true;
    const startedWall = Date.now();
    await page.locator('#play').click();
    await page.waitForTimeout(6500);
    await page.locator('#play').click();
    const elapsedMs = Date.now() - startedWall;
    collecting = false;
    await cdp.send('Page.stopScreencast').catch(() => {});

    return {
      mode,
      elapsedMs,
      compositorFrameCount: compositorFrames.length,
      changedBitmapCount: changedBitmaps,
      compositorTimestamps: compositorFrames.map(frame => frame.timestamp),
      metrics: await page.evaluate(() => structuredClone(window.__vid2plotDesmosMetrics)),
      playback: await page.evaluate(() => structuredClone(window.__vid2plotPlaybackMetrics ?? null)),
      errors,
    };
  } finally {
    await context.close();
    await browser.close();
  }
}

await mkdir(new URL('.', `file://${outputPath}`).pathname, { recursive: true }).catch(() => {});
const results = [await run('single'), await run('batch')];
await writeFile(outputPath, JSON.stringify({
  config: benchmarkConfig,
  method: 'Chrome Page.screencastFrame compositor timestamps; changedBitmapCount is a visible-page proxy, not a Desmos-only paint counter.',
  results,
}, null, 2));
console.log(JSON.stringify(results.map(result => ({
  mode: result.mode,
  elapsedMs: result.elapsedMs,
  compositorFrameCount: result.compositorFrameCount,
  changedBitmapCount: result.changedBitmapCount,
  completedUpdates: result.metrics.completedUpdates,
  settledUpdates: result.metrics.settledUpdates,
  updateMode: result.metrics.updateMode,
}))));
