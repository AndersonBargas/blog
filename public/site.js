(() => {
  "use strict";
  const root = document.documentElement;
  const theme = document.querySelector(".theme-toggle");
  const preference = window.matchMedia("(prefers-color-scheme: dark)");
  function readTheme() {
    try { return localStorage.getItem("ab-theme"); } catch { return null; }
  }
  function currentTheme() {
    return root.dataset.theme || (preference.matches ? "dark" : "light");
  }
  function updateThemeLabel() {
    theme.setAttribute("aria-label", "Switch to " + (currentTheme() === "dark" ? "light" : "dark") + " theme");
  }
  const saved = readTheme();
  if (saved === "dark" || saved === "light") root.dataset.theme = saved;
  theme.hidden = false;
  updateThemeLabel();
  preference.addEventListener?.("change", updateThemeLabel);
  theme.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("ab-theme", next); } catch { /* optional persistence */ }
    updateThemeLabel();
  });

  const contours = document.getElementById("contours");
  const seedOutput = document.getElementById("seed");
  const regenerate = document.getElementById("regenerate");
  const svgNS = "http://www.w3.org/2000/svg";
  const tau = Math.PI * 2;
  function randomGenerator(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6D2B79F5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function freshSeed() {
    return 100000 + Math.floor(Math.random() * 900000);
  }
  function render(seed) {
    const random = randomGenerator(seed);
    const phase = (random() - .5) * .55;
    const skew = .08 + random() * .12;
    const tilt = -.56 + random() * .24;
    const spread = .85 + random() * .20;
    const fragment = document.createDocumentFragment();
    // A continuous family of rotated, offset, three-lobed closed curves.
    // The void is the intersection of the lobes, not a raster mask.
    for (let k = 0; k < 76; k++) {
      const u = k / 75;
      const a = -.88 + u * 1.95 + phase;
      const cx = 319 + 57 * Math.cos(tau * u * .82 + 1.6);
      const cy = 290 + 63 * Math.sin(tau * u * .82 + 1.6);
      const points = [];
      for (let i = 0; i <= 280; i++) {
        const t = tau * i / 280;
        const r = 1 + .19 * Math.cos(3 * t + a * 1.4) + skew * .20 * Math.sin(2 * t);
        const x = 211 * spread * r * Math.cos(t);
        const y = 132 * r * Math.sin(t);
        const X = x * Math.cos(a) - y * Math.sin(a);
        const Y = x * Math.sin(a) + y * Math.cos(a);
        const px = cx + X * Math.cos(tilt) - Y * Math.sin(tilt);
        const py = cy + X * Math.sin(tilt) + Y * Math.cos(tilt);
        points.push((i ? "L" : "M") + px.toFixed(2) + " " + py.toFixed(2));
      }
      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("d", points.join("") + "Z");
      fragment.append(path);
    }
    contours.replaceChildren(fragment);
    seedOutput.value = String(seed);
    seedOutput.textContent = String(seed);
  }
  const requested = new URLSearchParams(location.search).get("seed");
  const initial = requested && /^\d{6}$/.test(requested) ? Number(requested) : 873421;
  let seed = initial;
  render(seed);
  regenerate.hidden = false;
  regenerate.addEventListener("click", () => {
    let next;
    do { next = freshSeed(); } while (next === seed);
    seed = next;
    render(seed);
  });
})();
