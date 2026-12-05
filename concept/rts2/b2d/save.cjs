// node save.cjs [ids]  -> saves canvases to the output folder
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = '/tmp/claude-0/s/158573741181/scratchpad/ages-rts2/b2d/';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 1200 } });
  p.on('console', (m) => console.log('[page]', m.text()));
  p.on('pageerror', (e) => console.log('[err]', String(e)));
  const only = process.argv[2] ? '?only=' + process.argv[2] : '';
  await p.goto('http://localhost:5197/concept/rts2/b2d/index.html' + only);
  await p.waitForFunction(() => window.__done === true, null, { timeout: 180000 });
  const ids = await p.$$eval('canvas', (cs) => cs.map((c) => c.id));
  for (const id of ids) {
    const data = await p.$eval('#' + id, (c) => c.toDataURL('image/png'));
    fs.writeFileSync(OUT + id + '.png', Buffer.from(data.split(',')[1], 'base64'));
  }
  await b.close();
  console.log('saved', ids.join(' '));
})();
