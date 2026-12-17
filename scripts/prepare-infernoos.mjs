// Build step for /infernoos/:
//
//  1. bundle src/infernoos/flasher.js (esptool-js and its stubs included) into
//     public/infernoos/flasher.js, so the page loads nothing from another origin;
//  2. put the latest inferno-sticky release in public/infernoos/firmware/:
//     manifest.json and the parts it lists, each checked against its SHA-256.
//
// The firmware is never committed here. It comes from
//   https://github.com/AndersonBargas/inferno-sticky/releases/latest/download/
// (INFERNO_RELEASE_URL overrides the base), or from a local directory with the
// output of the repo's scripts/mkrelease.py (INFERNO_FIRMWARE_DIR). With no
// release yet the build still succeeds and the page says so.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = new URL('../', import.meta.url).pathname;
const out = join(root, 'public/infernoos');
const fwOut = join(out, 'firmware');
const REPO = 'AndersonBargas/inferno-sticky';
const base = (process.env.INFERNO_RELEASE_URL || `https://github.com/${REPO}/releases/latest/download/`).replace(/\/?$/, '/');
const localDir = process.env.INFERNO_FIRMWARE_DIR;

await build({
  entryPoints: [join(root, 'src/infernoos/flasher.js')],
  outfile: join(out, 'flasher.js'),
  bundle: true,
  format: 'iife',
  target: ['chrome89', 'edge89', 'opera75'],
  minify: true,
  legalComments: 'linked',
  logLevel: 'warning',
  // the Sticky is an ESP32-S3: leave the other chips' flasher stubs out
  plugins: [{
    name: 'only-esp32s3-stub',
    setup(b) {
      b.onResolve({ filter: /stub_flasher\/[\w-]+\.json$/ }, args =>
        /\/esp32s3\.json$/.test(args.path) ? undefined : { path: args.path, namespace: 'no-stub' });
      b.onLoad({ filter: /.*/, namespace: 'no-stub' }, () => ({ contents: '{}', loader: 'json' }));
    },
  }],
});
// esptool-js is Apache-2.0: ship its notice next to the bundle
await writeFile(join(out, 'flasher.js.LEGAL.txt'),
  (await readFile(join(out, 'flasher.js.LEGAL.txt'), 'utf8').catch(() => '')) +
  '\nesptool-js ' + JSON.parse(await readFile(join(root, 'node_modules/esptool-js/package.json'), 'utf8')).version +
  ' https://github.com/espressif/esptool-js @license Apache-2.0\n');

const sha256 = data => createHash('sha256').update(data).digest('hex');

async function get(name) {
  if (localDir) {
    try { return await readFile(join(localDir, name)); } catch { return null; }
  }
  const response = await fetch(base + name, { redirect: 'follow' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${base}${name}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

await rm(fwOut, { recursive: true, force: true });
await mkdir(fwOut, { recursive: true });

const raw = await get('manifest.json');
if (!raw) {
  await writeFile(join(fwOut, 'manifest.json'), JSON.stringify({ available: false }) + '\n');
  console.log('infernoos: no release found (' + (localDir || base) + '); the flasher will say so');
} else {
  const manifest = JSON.parse(raw);
  if (manifest.chip !== 'ESP32-S3' || !Array.isArray(manifest.parts) || !manifest.data || !manifest.install) {
    throw new Error('infernoos: unexpected manifest.json');
  }
  for (const part of manifest.parts) {
    if (!/^[\w.-]+$/.test(part.file)) throw new Error('infernoos: bad file name ' + part.file);
    const data = await get(part.file);
    if (!data) throw new Error('infernoos: the release has no ' + part.file);
    if (data.length !== part.size || sha256(data) !== part.sha256) {
      throw new Error('infernoos: ' + part.file + ' does not match its manifest entry');
    }
    await writeFile(join(fwOut, part.file), data);
  }
  manifest.available = true;
  if (!localDir && manifest.version) {
    manifest.release_url = `https://github.com/${REPO}/releases/tag/${encodeURIComponent(manifest.version)}`;
  }
  await writeFile(join(fwOut, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('infernoos: firmware ' + manifest.version + ' (' + manifest.parts.map(p => p.file).join(', ') + ')');
}
