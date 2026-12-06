// Screenshots and frame timing of the runtime preview (needs the vite dev server running).
//   bun art/preview/shot.ts [age] [port] [outdir]
import { chromium } from 'playwright';
const age = process.argv[2] || 'modern', port = process.argv[3] || '5196';
const out = process.argv[4] || '/tmp/claude-0/s/158573741181/scratchpad/art-lead';
const browser = await chromium.launch();
const shots: [string, number, number, number, number][] = [[`preview-${age}-780.png`, 780, 1170, 1, 780], [`preview-${age}-390.png`, 390, 585, 1, 390], [`preview-${age}-390@2x.png`, 390, 585, 2, 390]];
for (const [name, vw, vh, dpr, w] of shots) {
  const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(`http://localhost:${port}/art/preview/index.html?age=${age}&n=400&w=${w}&freeze=1`);
  await page.waitForFunction(() => (window as any).previewReady, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => { const h = document.getElementById('hud'); if (h) h.style.display = 'none'; });
  await page.screenshot({ path: `${out}/${name}` });
  console.log('wrote', `${out}/${name}`);
  await page.close();
}
const page = await browser.newPage({ viewport: { width: 390, height: 585 }, deviceScaleFactor: 2 });
await page.goto(`http://localhost:${port}/art/preview/index.html?age=${age}&n=400&w=390&bench=120`);
await page.waitForFunction(() => (window as any).previewStats, null, { timeout: 120000 });
console.log('frame time (draw only, 400 units + champion + boss, software 2D canvas):', JSON.stringify(await page.evaluate(() => (window as any).previewStats)));
await browser.close();
