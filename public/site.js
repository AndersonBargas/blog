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
  const families = ["Petal", "Orbit", "Ribbon", "Vortex", "Wave"];
  const familyOutput = document.getElementById("family");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  function familyFor(seed) { return seed % families.length; }
  function render(seed, animate = false) {
    const random = randomGenerator(seed);
    const phase = (random() - .5) * .38;
    const skew = .10 + random() * .12;
    const tilt = -.48 + random() * .20;
    const spread = .94 + random() * .12;
    const family = familyFor(seed);
    const fragment = document.createDocumentFragment();
    const curves = [];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    // Nested, rotated closed contours form a three-lobed orbital ribbon.
    // Fit the complete family as one object so every seed has safe margins.
    for (let k = 0; k < 68; k++) {
      const u = k / 67;
      // Orbit is the original signature. The other families vary topology,
      // aspect, winding and the path followed by the contour centers.
      const profiles = [
        {angle: -.4 + u * 1.2, orbit: .94, rx: 160, ry: 159, dx: 103, dy: 104, lobes: 5, amplitude: .27, twist: .65},
        {angle: -1.05 + u * 2.32, orbit: .86, rx: 222, ry: 126, dx: 71, dy: 78, lobes: 3, amplitude: .16, twist: 1.35},
        {angle: -.9 + u * 3.15, orbit: .54, rx: 244, ry: 57 + 22 * Math.sin(Math.PI * u), dx: 95, dy: 102, lobes: 2, amplitude: .13, twist: 1.9},
        {angle: u * 4.9, orbit: 1.24, rx: 173 + 68 * u, ry: 77 + 24 * u, dx: 46 + 51 * u, dy: 54 + 47 * u, lobes: 1, amplitude: .26, twist: 1.25},
        {angle: -.54 + .82 * Math.sin(tau * u), orbit: .5, rx: 232, ry: 75 + 17 * Math.cos(tau * u), dx: 54, dy: 135, lobes: 3, amplitude: .34, twist: 2.1}
      ];
      const profile = profiles[family];
      const a = profile.angle + phase;
      const cx = 320 + profile.dx * Math.cos(tau * u * profile.orbit + 1.55);
      const cy = 282 + profile.dy * Math.sin(tau * u * profile.orbit + 1.55);
      const points = [];
      for (let i = 0; i <= 360; i++) {
        const t = tau * i / 360;
        const r = 1 + profile.amplitude * Math.cos(profile.lobes * t + a * profile.twist) + skew * .23 * Math.sin(2 * t);
        const x = profile.rx * spread * r * Math.cos(t);
        const y = profile.ry * r * Math.sin(t);
        const X = x * Math.cos(a) - y * Math.sin(a);
        const Y = x * Math.sin(a) + y * Math.cos(a);
        const px = cx + X * Math.cos(tilt) - Y * Math.sin(tilt);
        const py = cy + X * Math.sin(tilt) + Y * Math.cos(tilt);
        points.push([px, py]);
        minX = Math.min(minX, px); maxX = Math.max(maxX, px);
        minY = Math.min(minY, py); maxY = Math.max(maxY, py);
      }
      curves.push(points);
    }
    const scale = Math.min(544 / (maxX - minX), 532 / (maxY - minY));
    const offsetX = 320 - (minX + maxX) * scale / 2;
    const offsetY = 275 - (minY + maxY) * scale / 2;
    for (const curve of curves) {
      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("d", curve.map(([x, y], i) =>
        (i ? "L" : "M") + (x * scale + offsetX).toFixed(2) + " " +
        (y * scale + offsetY).toFixed(2)).join("") + "Z");
      fragment.append(path);
    }
    contours.getAnimations().forEach(animation => animation.cancel());
    contours.replaceChildren(fragment);
    contours.dataset.family = families[family];
    familyOutput.textContent = families[family].toUpperCase();
    if (animate && !reducedMotion.matches) {
      contours.animate([{opacity: .18}, {opacity: 1}], {duration: 420, easing: "ease-out"});
    }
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
    // Every click selects a different structural family, not just a nearby seed.
    do { next = freshSeed(); } while (familyFor(next) === familyFor(seed));
    seed = next;
    render(seed, true);
  });
})();
