import { mkdir, copyFile } from 'node:fs/promises';
const dest = new URL('../public/fonts/', import.meta.url);
await mkdir(dest, { recursive: true });
for (const [pkg, name, target] of [
  ['@fontsource-variable/inter', 'inter-latin-wght-normal.woff2', 'inter.woff2'],
  ['@fontsource/ibm-plex-mono', 'ibm-plex-mono-latin-400-normal.woff2', 'plex-mono.woff2']
]) {
  const source = new URL('../node_modules/' + pkg + '/', import.meta.url);
  await copyFile(new URL('files/' + name, source), new URL(target, dest));
  await copyFile(new URL('LICENSE', source), new URL(target.replace('.woff2', '-LICENSE.txt'), dest));
}
