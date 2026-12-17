# Anderson Bargas

A small, independent point of presence on the internet: people, systems, and curiosity.

The site is static HTML, CSS and JavaScript. No third-party browser requests, analytics or CMS. The build copies self-hosted Inter and IBM Plex Mono webfonts and their licenses from pinned npm packages. Rainstorm is the initial exploration. The procedural illustration is generated from a deterministic seed, and a visitor can generate another form without reloading. Every click selects a different one of five mathematical families (Petal, Orbit, Ribbon, Vortex, Wave). Light and dark themes follow system preferences by default; an explicit selection is stored locally.

## InfernoOS

`/infernoos/` is the home of [inferno-sticky](https://github.com/AndersonBargas/inferno-sticky), Inferno on the Seeed reTerminal Sticky: a browser flasher and a usage guide (`/infernoos/guide/`).

The flasher writes the latest release over Web Serial. `scripts/prepare-infernoos.mjs`, part of `npm run build`, does two things:

- bundles `src/infernoos/flasher.js` with [esptool-js](https://github.com/espressif/esptool-js) (Apache-2.0, ESP32-S3 stub only) into `public/infernoos/flasher.js`, so the page still loads nothing from another origin;
- downloads `manifest.json` and the parts it lists from `releases/latest/download/` of inferno-sticky into `public/infernoos/firmware/`, checking each SHA-256. Firmware is never committed here. With no release yet the build succeeds and the page says so.

`INFERNO_FIRMWARE_DIR=<dir>` uses a local `scripts/mkrelease.py` output instead. A new release needs a site deploy to show up; the release workflow calls a Netlify build hook when the `NETLIFY_BUILD_HOOK` secret is set in inferno-sticky.

Install writes the full 16 MB (erases `/data`); update writes up to the `data` partition at `0xE10000` and keeps it. Both are the bytes of the repository's `flash.sh` / `KEEPDATA=1 flash.sh` (`src/infernoos/image.js`, checked by the preview script).

## Local preview

```sh
npm install --package-lock=false
npm run build
python3 -m http.server 8000 --directory public
```

Open http://localhost:8000. Add `?seed=873421` for a reproducible illustration.

## Validation

```sh
npm install --package-lock=false
npm run build
npx playwright install chromium
node scripts/preview.mjs
```

The preview script checks browser errors, overflow, theme switching and persistence, the illustration, the Rainstorm and InfernoOS links, the InfernoOS flasher and guide, and that the flasher's images match the release. It captures light and dark desktop and mobile screenshots under `screenshots/`. CI publishes those images as artifacts.

Netlify runs the font preparation step and serves `public/` directly. The previous Hugo blog remains in Git history. Review the PR and deploy preview before merging.
