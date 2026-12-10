import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';

const root = resolve('public');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = resolve(root, '.' + (path === '/' ? '/index.html' : path));
    if (!file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    const bytes = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' }).end(bytes);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch();
  await mkdir('screenshots', { recursive: true });
  for (const [device, viewport] of Object.entries({ desktop: { width: 1440, height: 1000 }, mobile: { width: 390, height: 844 } })) {
    for (const colorScheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport, colorScheme, reducedMotion: 'reduce', deviceScaleFactor: 1 });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      await page.goto(base + '/?seed=873421');
      await page.locator('#regenerate').waitFor({ state: 'visible' });
      assert.equal(await page.locator('h1').innerText(), 'Anderson\nBargas');
      await page.evaluate(() => document.fonts.ready);
      assert.ok(await page.evaluate(() => document.fonts.check('800 48px Inter') && document.fonts.check('400 16px "IBM Plex Mono"')));
      assert.equal(await page.locator('#contours path').count(), 68);
      assert.equal(await page.locator('#seed').innerText(), '873421');
      assert.equal(await page.getByRole('link', { name: 'Rainstorm' }).getAttribute('href'), 'https://github.com/AndersonBargas/rainstorm');
      const bounds = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        viewport: innerWidth,
        scheme: getComputedStyle(document.documentElement).colorScheme,
        title: document.querySelector('h1').getBoundingClientRect().right,
        titleOverflow: document.querySelector('h1').scrollWidth > document.querySelector('h1').clientWidth + 1,
      }));
      assert.ok(bounds.scroll <= bounds.viewport + 1, 'Horizontal overflow: ' + JSON.stringify(bounds));
      assert.equal(bounds.scheme, colorScheme);
      assert.ok(!bounds.titleOverflow, 'Name overflows its column: ' + JSON.stringify(bounds));
      await page.screenshot({ path: 'screenshots/' + device + '-' + colorScheme + '.png', fullPage: true });
      const oldPath = await page.locator('#contours path').first().getAttribute('d');
      await page.locator('#regenerate').click();
      assert.notEqual(await page.locator('#seed').innerText(), '873421');
      assert.notEqual(await page.locator('#contours path').first().getAttribute('d'), oldPath);
      const opposite = colorScheme === 'light' ? 'dark' : 'light';
      await page.getByRole('button', { name: 'Switch to ' + opposite + ' theme' }).click();
      assert.equal(await page.locator('html').getAttribute('data-theme'), opposite);
      await page.reload();
      assert.equal(await page.locator('html').getAttribute('data-theme'), opposite);
      assert.deepEqual(errors, []);
      await context.close();
      console.log('PASS ' + device + ' / ' + colorScheme);
    }
  }
  // A narrower handset and a no-JS browser retain readable content.
  const context = await browser.newContext({ viewport: { width: 320, height: 700 }, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(base);
  assert.ok(await page.getByRole('heading', { level: 1 }).isVisible());
  assert.ok(await page.getByRole('link', { name: 'Rainstorm' }).isVisible());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await context.close();
  console.log('PASS narrow mobile without JavaScript');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
