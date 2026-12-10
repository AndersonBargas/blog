# Anderson Bargas

A small, independent point of presence on the internet: people, systems, and curiosity.

The site is static HTML, CSS and JavaScript. No runtime dependencies, external fonts, analytics, build step or CMS. Rainstorm is the initial exploration. The procedural illustration is generated from a deterministic seed, and a visitor can generate another form without reloading. Light and dark themes follow system preferences by default; an explicit selection is stored locally.

## Local preview

```sh
python3 -m http.server 8000 --directory public
```

Open http://localhost:8000. Add `?seed=873421` for a reproducible illustration.

## Validation

```sh
npm install --no-save --package-lock=false playwright@1.56.1
npx playwright install chromium
node scripts/preview.mjs
```

The preview script checks browser errors, overflow, theme switching and persistence, the illustration, and Rainstorm's link. It captures light and dark desktop and mobile screenshots under `screenshots/`. CI publishes those images as artifacts.

Netlify serves `public/` directly. The previous Hugo blog remains in Git history. Review the PR and deploy preview before merging.
