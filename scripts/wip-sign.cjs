// Takes the README's picture of the "work in progress" plate from the landing page's own component
// (src/site/home/wip.tsx), so the two never differ: a still (no animation), without the build line, at twice
// the size, with see-through corners.
//
//   bun run site                                   # or any assembled site-out/
//   <serve site-out/ somewhere>                    # e.g. bunx vite preview --outDir site-out --port 4173
//   NODE_PATH=<folder with playwright>/node_modules node scripts/wip-sign.cjs http://localhost:4173/ [out.png]
//
// Playwright is not a dependency of this project (see tests/e2e/README.md). The picture is written as PNG;
// the repository keeps it as src/site/assets/rpg/wip-sign.png.
const { chromium } = require('playwright');

(async () => {
  const url = process.argv[2];
  const out = process.argv[3] || 'src/site/assets/rpg/wip-sign.png';
  if (!url) { console.error('usage: node scripts/wip-sign.cjs <address of the landing page> [out.png]'); process.exit(1); }
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 940, height: 700 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(url);
  await page.waitForSelector('#wip-sign');
  await page.addStyleTag({ content: 'html, body, .s-main, .wip-sec { background: transparent !important; } .wip-build { display: none !important; } .wip { box-shadow: none !important; }' });
  // the tower's pictures and the font must be in before the still is taken
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('#wip-sign img')].map((i) => { i.loading = 'eager'; return i.complete && i.naturalWidth ? null : new Promise((r) => { i.onload = i.onerror = r; }); }));
  });
  await page.waitForTimeout(300);
  await page.locator('#wip-sign').screenshot({ path: out, omitBackground: true });
  await browser.close();
  console.log('wrote', out);
})();
