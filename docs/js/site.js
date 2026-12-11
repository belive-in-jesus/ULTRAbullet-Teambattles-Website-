/* Shared helpers for every page: data loading, formatting, navigation, data freshness. */
(function () {
  "use strict";

  // Both bases can be overridden before this script loads (used for standalone snapshots).
  const DATA = window.UTB_DATA_BASE || "./data/";
  const SITE = window.UTB_SITE_BASE || "./";
  // Data is refreshed twice a day; flag it when the last successful refresh is clearly overdue.
  const DATA_STALE_AFTER_MS = 36 * 60 * 60 * 1000;
  const cache = new Map();

  function loadJSON(path) {
    if (!cache.has(path)) {
      cache.set(path, fetch(DATA + path, { cache: "no-cache" }).then((res) => {
        if (!res.ok) throw new Error("Could not load " + path + " (" + res.status + ")");
        return res.json();
      }).catch((err) => { cache.delete(path); throw err; }));
    }
    return cache.get(path);
  }

  const nf = new Intl.NumberFormat("en-US");
  const nf1 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  function num(v) { const n = Number(v); return Number.isFinite(n) ? nf.format(Math.round(n)) : "–"; }
  function dec(v) { const n = Number(v); return Number.isFinite(n) ? nf1.format(n) : "–"; }
  function date(ms, opts) {
    const n = Number(ms);
    if (!Number.isFinite(n)) return "–";
    return new Date(n).toLocaleDateString("en-GB", opts || { day: "numeric", month: "short", year: "numeric" });
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function profileUrl(type, id) {
    return id ? SITE + "profile.html?type=" + type + "&id=" + encodeURIComponent(id) : "#";
  }

  function initNav() {
    document.querySelectorAll("a[data-site]").forEach((a) => { a.href = siteUrl(a.getAttribute("data-site")); });
    const btn = document.querySelector(".nav-toggle");
    const nav = document.getElementById("site-nav");
    if (!btn || !nav) return;
    btn.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", String(open));
    });
  }

  async function initUpdated() {
    const el = document.getElementById("updated");
    if (!el) return;
    try {
      const meta = await loadJSON("meta.json");
      const generated = Date.parse(meta.generated_at);
      const stale = Number.isFinite(generated) && Date.now() - generated > DATA_STALE_AFTER_MS;
      el.innerHTML = stale
        ? '<span class="stale">DATA STALE</span> · last update ' + esc(date(generated))
        : "Data updated " + esc(date(generated)) + " · refreshed twice daily";
    } catch (e) { el.textContent = ""; }
  }

  function siteUrl(path) { return SITE + path; }

  window.UTB = { loadJSON, num, dec, date, esc, profileUrl, siteUrl };
  document.addEventListener("DOMContentLoaded", () => { initNav(); initUpdated(); });
})();
