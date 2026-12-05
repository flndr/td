// Driver: node run.cjs <job> [arg-json]. Opens the page, calls window.jobs[job](arg), writes the returned PNGs.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = '/tmp/claude-0/s/158573741181/scratchpad/ages-rts2/a3d';
(async () => {
  const job = process.argv[2] || 'test';
  const arg = process.argv[3] ? JSON.parse(process.argv[3]) : {};
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  page.on('console', (m) => console.log('[page]', m.text()));
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto('http://localhost:5196/concept/rts2/a3d/index.html');
  await page.waitForFunction(() => window.jobs, null, { timeout: 60000 });
  const t0 = Date.now();
  const res = await page.evaluate(async ([j, a]) => {
    const r = await window.jobs[j](a);
    return r;
  }, [job, arg]);
  for (const [name, url] of Object.entries(res || {})) {
    if (typeof url !== 'string' || !url.startsWith('data:')) { console.log(name, url); continue; }
    const f = path.join(OUT, name);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', f);
  }
  console.log('time', (Date.now() - t0) / 1000, 's');
  await browser.close();
})();
