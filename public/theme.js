// Light/dark theme: follows the system unless a choice is stored locally.
// Shared by every page of the site.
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
})();
