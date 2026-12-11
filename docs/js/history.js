/* History page: season champions, records, activity and archive. */
(function () {
  "use strict";
  const { loadJSON, num, dec, date, esc, profileUrl, siteUrl } = window.UTB;
  const $ = (id) => document.getElementById(id);

  function link(type, id, name) {
    return id ? '<a href="' + esc(profileUrl(type, id)) + '">' + esc(name) + "</a>" : "<span>" + esc(name || "–") + "</span>";
  }

  // Top-three finishes per season, collapsed so the grid stays easy to scan.
  function podium(s) {
    const list = (rows, type) => (rows || []).slice(0, 3).map((r, i) =>
      '<li><span class="num">' + (i + 1) + "</span>" + link(type, r.id || r.name, r.name) + '<span class="num">' + num(r.points) + "</span></li>").join("");
    const teams = list(s.team_podium, "team"), players = list(s.player_podium, "player");
    if (!teams && !players) return "";
    return '<details class="podium-details"><summary>Top three</summary>' +
      (teams ? '<p class="meta">Teams</p><ol>' + teams + "</ol>" : "") +
      (players ? '<p class="meta">Players</p><ol>' + players + "</ol>" : "") + "</details>";
  }

  async function seasons() {
    const hof = await loadJSON("hall_of_fame.json");
    // A running season has no champion yet: its current leaders are the head of the podium lists.
    hof.seasons.forEach((s) => {
      if (!(s.team_champion && s.team_champion.name) && s.team_podium && s.team_podium.length) s.team_champion = s.team_podium[0];
      if (!(s.player_champion && s.player_champion.name) && s.player_podium && s.player_podium.length) s.player_champion = s.player_podium[0];
    });
    // Newest season first.
    const ordered = hof.seasons.slice().sort((a, b) => b.season_number - a.season_number);
    $("seasons").innerHTML = ordered.map((s) => {
      const t = s.team_champion || {}, p = s.player_champion || {};
      const status = s.in_progress
        ? '<span class="chip live">Running · ' + s.battle_count + "/" + s.expected_battles + "</span>"
        : '<span class="chip">Battles ' + s.first_battle + "–" + s.last_battle + "</span>";
      const lead = s.in_progress ? "Leads" : "Champion";
      return '<article class="card season"><div class="season-head"><strong>Season ' + s.season_number + "</strong>" + status + "</div>" +
        '<div class="champ"><span>Team</span>' + link("team", t.id || t.name, t.name) + '<span class="num">' + num(t.points) + "</span></div>" +
        '<div class="champ"><span>Player</span>' + link("player", p.id || p.name, p.name) + '<span class="num">' + num(p.points) + "</span></div>" +
        podium(s) +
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
  async function activityStats() {
    const o = await loadJSON("analytics/overview.json");
    const t = o.totals || {}, m = o.current_month || {}, peak = t.highest_participation_battle || {};
    $("as-avg").textContent = dec(t.avg_participants_per_battle);
    $("as-peak").textContent = num(t.highest_participation);
    $("as-peak-sub").innerHTML = peak.id
      ? '<a href="' + esc(siteUrl("battle.html?id=" + encodeURIComponent(peak.id))) + '">Battle #' + esc(peak.battle_number) + "</a>"
      : "";
    $("as-teams").textContent = num(m.active_teams);
    $("as-players").textContent = num(m.active_players);
    $("as-month-1").textContent = $("as-month-2").textContent = m.label ? "in " + m.label : "";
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
    $("archive-list").innerHTML = list.slice(0, shown).map((b) =>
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
    guard(activityStats(), "activity-stats");
    guard(archiveInit(), "archive-list");
  });
})();
