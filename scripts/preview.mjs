import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';

const root = resolve('public');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = resolve(root, '.' + (path.endsWith('/') ? path + 'index.html' : path));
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
      assert.equal(await page.getByRole('link', { name: 'InfernoOS' }).getAttribute('href'), '/infernoos/');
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
      const shape = page.locator('#contours');
      for (let click = 0; click < 6; click++) {
        const oldSeed = await page.locator('#seed').innerText();
        const oldFamily = await shape.getAttribute('data-family');
        const oldPath = await shape.locator('path').first().getAttribute('d');
        await page.locator('#regenerate').click();
        assert.notEqual(await page.locator('#seed').innerText(), oldSeed);
        assert.notEqual(await shape.getAttribute('data-family'), oldFamily);
        assert.notEqual(await shape.locator('path').first().getAttribute('d'), oldPath);
      }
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
  // Cover every structural family deterministically, capture the artwork,
  // and verify geometry remains inside its viewBox.
  const gallery = await browser.newPage({ viewport: { width: 1440, height: 1000 }, colorScheme: 'light', reducedMotion: 'reduce' });
  const familyNames = new Set();
  const firstPaths = new Set();
  for (let i = 0; i < 5; i++) {
    const seed = 873420 + i;
    await gallery.goto(base + '/?seed=' + seed);
    await gallery.locator('#regenerate').waitFor({ state: 'visible' });
    const shape = gallery.locator('#contours');
    const family = await shape.getAttribute('data-family');
    const path = await shape.locator('path').first().getAttribute('d');
    assert.ok(!familyNames.has(family));
    assert.ok(!firstPaths.has(path));
    familyNames.add(family);
    firstPaths.add(path);
    const box = await shape.evaluate(el => {
      const b = el.getBBox(); return { x: b.x, y: b.y, w: b.width, h: b.height };
    });
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= 640 && box.y + box.h <= 620);
    await gallery.locator('.art').screenshot({ path: 'screenshots/form-' + family.toLowerCase() + '.png' });
    await gallery.reload();
    await gallery.locator('#regenerate').waitFor({ state: 'visible' });
    assert.equal(await shape.locator('path').first().getAttribute('d'), path);
    console.log('PASS deterministic ' + family + ' geometry');
  }
  await gallery.close();
  // /infernoos/: the flasher page and the guide, light and dark, desktop and
  // mobile. The flasher shows the release built into public/ or, with none
  // yet, says so; either way the form works and nothing fails in the console.
  const firmware = JSON.parse(await readFile(resolve(root, 'infernoos/firmware/manifest.json'), 'utf8'));
  for (const [device, viewport] of Object.entries({ desktop: { width: 1440, height: 1000 }, mobile: { width: 390, height: 844 } })) {
    for (const colorScheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport, colorScheme, reducedMotion: 'reduce', deviceScaleFactor: 1 });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      await page.goto(base + '/infernoos/');
      assert.equal(await page.locator('h1').innerText(), 'InfernoOS');
      await page.locator('#flash-form').waitFor({ state: 'visible' });
      if (firmware.available) {
        await page.locator('#fw-release dl').waitFor();
        assert.ok((await page.locator('#fw-release').innerText()).includes(firmware.version));
        const button = page.locator('#flash-button');
        assert.ok(await button.isDisabled());
        await page.locator('input[name=mode][value=install]').check();
        assert.ok(await page.locator('#confirm-erase-row').isVisible());
        assert.ok(await button.isDisabled(), 'install needs the erase confirmation');
        await page.locator('#confirm-erase').check();
        assert.ok(await button.isEnabled());
        await page.locator('input[name=mode][value=update]').check();
        assert.ok(!(await page.locator('#confirm-erase-row').isVisible()));
        assert.equal(await button.innerText(), 'Connect and update');
      } else {
        await page.getByText('No release has been published yet').waitFor();
        assert.ok(await page.locator('#flash-button').isDisabled());
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'overflow on /infernoos/');
      await page.screenshot({ path: 'screenshots/infernoos-' + device + '-' + colorScheme + '.png', fullPage: true });
      await page.goto(base + '/infernoos/guide/');
      assert.equal(await page.locator('h1').innerText(), 'Guide');
      for (const id of ['first-boot', 'wifi', 'settings', 'mac', 'updates', 'esptool']) {
        assert.equal(await page.locator('#' + id).count(), 1, 'guide section #' + id);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'overflow on the guide');
      await page.screenshot({ path: 'screenshots/infernoos-guide-' + device + '-' + colorScheme + '.png', fullPage: true });
      assert.deepEqual(errors, []);
      await context.close();
      console.log('PASS infernoos ' + device + ' / ' + colorScheme);
    }
  }
  // The images the flasher writes, rebuilt in Node from the parts, must be the
  // ones the release recorded (install: flash.bin; update: up to /data).
  if (firmware.available) {
    const { assemble, md5 } = await import('../src/infernoos/image.js');
    const { createHash } = await import('node:crypto');
    const parts = {};
    for (const part of firmware.parts) parts[part.name] = new Uint8Array(await readFile(resolve(root, 'infernoos/firmware', part.file)));
    for (const mode of ['install', 'update']) {
      const image = assemble(firmware, parts, mode);
      assert.equal(createHash('sha256').update(image).digest('hex'), firmware[mode].sha256, mode + ' image');
      assert.equal(md5(image), createHash('md5').update(image).digest('hex'), mode + ' md5');
    }
    assert.equal(assemble(firmware, parts, 'update').length, firmware.data.offset);
    console.log('PASS flasher images match the release');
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
