# Anderson Bargas

A small, independent point of presence on the internet: people, systems, and curiosity.

The site is static HTML, CSS and JavaScript. No runtime JavaScript dependencies, third-party browser requests, analytics or CMS. The build copies self-hosted Inter and IBM Plex Mono webfonts and their licenses from pinned npm packages. Rainstorm is the initial exploration. The procedural illustration is generated from a deterministic seed, and a visitor can generate another form without reloading. Every click selects a different one of five mathematical families (Petal, Orbit, Ribbon, Vortex, Wave). Light and dark themes follow system preferences by default; an explicit selection is stored locally.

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

The preview script checks browser errors, overflow, theme switching and persistence, the illustration, and Rainstorm's link. It captures light and dark desktop and mobile screenshots under `screenshots/`. CI publishes those images as artifacts.

Netlify runs the font preparation step and serves `public/` directly. The previous Hugo blog remains in Git history. Review the PR and deploy preview before merging.
