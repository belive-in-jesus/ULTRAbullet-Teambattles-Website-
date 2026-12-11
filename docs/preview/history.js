/* History page: season champions, records, activity and archive. */
(function () {
  "use strict";
  const { loadJSON, num, dec, date, esc, profileUrl, siteUrl } = window.UTB;
  const $ = (id) => document.getElementById(id);

  function link(type, id, name) {
    return id ? '<a href="' + esc(profileUrl(type, id)) + '">' + esc(name) + "</a>" : "<span>" + esc(name || "–") + "</span>";
  }

  async function seasons() {
    const hof = await loadJSON("hall_of_fame.json");
    // A running season has no champion yet: show the current leaders from its period file.
    const running = hof.seasons.find((s) => s.in_progress && !(s.team_champion && s.team_champion.name));
    if (running) {
      try {
        const idx = await loadJSON("periods_index.json");
        const meta = idx.seasons.find((s) => s.key === running.key);
        const data = meta ? await loadJSON(meta.data_file) : null;
        const top = (list, nameKey) => {
          const r = (list || []).slice().sort((a, b) => b.points - a.points)[0];
          return r ? { name: r[nameKey], id: r.team_id || r.profile_key || r[nameKey], points: r.points } : null;
        };
        if (data) { running.team_champion = top(data.teams, "team_name"); running.player_champion = top(data.players, "username"); }
      } catch (e) { /* keep placeholders */ }
    }
    $("seasons").innerHTML = hof.seasons.slice().reverse().map((s) => {
      const t = s.team_champion || {}, p = s.player_champion || {};
      const status = s.in_progress
        ? '<span class="chip live">Running · ' + s.battle_count + "/" + s.expected_battles + "</span>"
        : '<span class="chip">Battles ' + s.first_battle + "–" + s.last_battle + "</span>";
      const lead = s.in_progress ? "Leads" : "Champion";
      return '<article class="card season"><div class="season-head"><strong>Season ' + s.season_number + "</strong>" + status + "</div>" +
        '<div class="champ"><span>Team</span>' + link("team", t.id || t.name, t.name) + '<span class="num">' + num(t.points) + "</span></div>" +
        '<div class="champ"><span>Player</span>' + link("player", p.id || p.name, p.name) + '<span class="num">' + num(p.points) + "</span></div>" +
        '<div class="meta" style="margin-top:6px">' + lead + " by points</div></article>";
    }).join("");

    const rec = (type) => (hof.records[type] || []).map((r) => {
      const unit = r.unit === "points" ? "pts" : r.unit;
      const val = Number.isInteger(Number(r.value)) ? num(r.value) : dec(r.value);
      return '<li><span class="label">' + esc(r.label) + "</span>" +
        '<a class="holder" href="' + esc(profileUrl(type === "teams" ? "team" : "player", r.holder_id || r.holder)) + '">' + esc(r.holder) + "</a>" +
        '<span class="val num">' + val + "<small>" + esc(unit) + "</small></span></li>";
    }).join("");
    $("records-teams").innerHTML = rec("teams");
    $("records-players").innerHTML = rec("players");
  }

  let months = [];
  function chart(measure) {
    const list = months.slice(-18);
    const max = Math.max(1, ...list.map((m) => m[measure] || 0));
    $("chart").innerHTML = list.map((m) =>
      '<div class="bar" style="height:' + ((m[measure] || 0) / max) * 100 + '%" title="' + esc(m.label) + ": " + num(m[measure]) + '"></div>').join("");
    $("chart-axis").innerHTML = list.map((m, i) =>
      "<span>" + (i % 3 === 0 || i === list.length - 1 ? esc(m.label.replace(/ 20(\d\d)$/, " ’$1")) : "") + "</span>").join("");
    const words = { battle_count: "Numbered battles", active_teams: "Teams with at least one result", active_players: "Players with at least one result" };
    $("activity-sub").textContent = words[measure] + " per UTC month, last " + list.length + " months.";
    document.querySelectorAll("[data-measure]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.measure === measure)));
  }
  async function activity() {
    const ts = await loadJSON("analytics/timeseries.json");
    months = ts.months || [];
    chart("battle_count");
    document.querySelectorAll("[data-measure]").forEach((b) => b.addEventListener("click", () => chart(b.dataset.measure)));
  }

  let battles = [], shown = 20;
  function archive() {
    const q = $("archive-search").value.trim().toLowerCase();
    const list = q ? battles.filter((b) => b._search.includes(q)) : battles;
    $("archive").innerHTML = list.slice(0, shown).map((b) =>
      '<li><span class="no num">#' + esc(b.battle_number) + "</span>" +
      '<a class="title" href="' + esc(siteUrl("battle.html?id=" + encodeURIComponent(b.id))) + '">' + esc(b.name) + "</a>" +
      '<span class="date">' + esc(date(b.startsAt)) + " · " + num(b.nbPlayers) + " players</span>" +
      '<a class="ext" href="' + esc(b.url) + '" rel="noopener">Lichess ↗</a></li>').join("") ||
      '<li><span></span><span class="meta">No battle matches “' + esc(q) + "”.</span></li>";
    $("archive-count").textContent = "Showing " + Math.min(shown, list.length) + " of " + num(list.length);
    $("archive-more").hidden = shown >= list.length;
  }
  async function archiveInit() {
    battles = (await loadJSON("battle_history.json")).map((b) =>
      Object.assign({}, b, { _search: (b.battle_number + " " + b.name + " " + date(b.startsAt, { day: "numeric", month: "long", year: "numeric" }) + " " + date(b.startsAt)).toLowerCase() }));
    archive();
    $("archive-search").addEventListener("input", () => { shown = 20; archive(); });
    $("archive-more").addEventListener("click", () => { shown += 40; archive(); });
  }

  function guard(p, el) { p.catch((e) => { if ($(el)) $(el).innerHTML = '<p class="empty">Could not load data. ' + esc(e.message) + "</p>"; }); }
  document.addEventListener("DOMContentLoaded", () => {
    guard(seasons(), "seasons");
    guard(activity(), "chart");
    guard(archiveInit(), "archive");
  });
})();
