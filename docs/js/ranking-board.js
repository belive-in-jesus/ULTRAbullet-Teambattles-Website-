/* Homepage: the ranking board (teams/players × points/PI/contributions × period). */
(function () {
  "use strict";
  const { loadJSON, num, dec, date, esc, profileUrl, siteUrl } = window.UTB;
  const $ = (id) => document.getElementById(id);

  const PAGE_SIZE = 50;
  const state = { entity: "team", metric: "points", period: "all", q: "", min: 0, sort: null, page: 1 };
  let periodsIndex = null;
  let rows = [];        // normalised, ranked rows for the current source
  let loadToken = 0;

  /* ---------- Column definitions per metric ---------- */
  const COLS = {
    points: [
      { key: "points", label: "Points", fmt: num, main: true },
      { key: "battles", label: "Battles", fmt: num },
      { key: "avg", label: "Avg / battle", fmt: dec, sm: true },
      { key: "podiums", label: "Podiums", fmt: num, sm: true },
      { key: "wins", label: "Wins", fmt: num, sm: true },
    ],
    pi: [
      { key: "pi", label: "PI", fmt: piCell, main: true },
      { key: "piBattles", label: "Battles", fmt: num },
      { key: "avgFinish", label: "Avg finish", fmt: dec, asc: true, sm: true },
      { key: "points", label: "Points", fmt: num, sm: true },
    ],
    contrib: [
      { key: "contrib", label: "Contribution", fmt: num, main: true },
      { key: "battles", label: "Battles", fmt: num },
      { key: "teams", label: "Teams", fmt: num, sm: true },
      { key: "avg", label: "Avg", fmt: dec, sm: true },
      { key: "best", label: "Best", fmt: num, sm: true },
    ],
  };
  const PRIMARY = { points: "points", pi: "pi", contrib: "contrib" };

  function piCell(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return "–";
    return '<span class="pi-bar" aria-hidden="true"><span style="width:' + Math.max(0, Math.min(100, n)) + '%"></span></span>' + dec(n);
  }

  /* ---------- Normalisation ---------- */
  function fromLeaderboard(r, entity) {
    const isTeam = entity === "team";
    const name = isTeam ? r.team_name : r.username;
    return {
      name,
      id: isTeam ? (r.team_id || r.profile_key || name) : (r.username || r.profile_key),
      type: entity,
      points: Number(r.points),
      battles: Number(r.tournaments_played),
      avg: Number(r.avg_points),
      podiums: Number(r.podiums),
      wins: Number(r.first_places),
      pi: r.performance_index_eligible && r.performance_index != null ? Number(r.performance_index) : null,
      piBattles: Number(r.performance_index_battles != null ? r.performance_index_battles : r.tournaments_played),
      avgFinish: Number(r.avg_finish),
      lower: String(name || "").toLowerCase(),
    };
  }
  function fromContributor(r) {
    return {
      name: r.name,
      id: r.profile_available ? (r.player_id || r.lichess_id) : null,
      type: "player",
      contrib: Number(r.contribution_points),
      battles: Number(r.battles_listed),
      teams: Number(r.teams_count),
      avg: Number(r.avg_contribution),
      best: Number(r.best_contribution),
      lower: String(r.name || "").toLowerCase(),
    };
  }

  /* ---------- Data source ---------- */
  async function loadSource() {
    const token = ++loadToken;
    showLoading();
    let list;
    if (state.metric === "contrib") {
      const data = await loadJSON("contributors.json");
      list = (data.contributors || []).map(fromContributor);
    } else if (state.period === "all") {
      const data = await loadJSON(state.entity === "team" ? "leaderboard_teams.json" : "leaderboard_players.json");
      list = data.map((r) => fromLeaderboard(r, state.entity));
    } else {
      const meta = findPeriod(state.period);
      const data = meta ? await loadJSON(meta.data_file) : { teams: [], players: [] };
      list = (state.entity === "team" ? data.teams : data.players || []).map((r) => fromLeaderboard(r, state.entity));
    }
    if (token !== loadToken) return; // a newer request superseded this one

    const key = PRIMARY[state.metric];
    if (state.metric === "pi") list = list.filter((r) => r.pi != null);
    list.sort((a, b) => (b[key] - a[key]) || a.lower.localeCompare(b.lower));
    // Competition ranking: equal values share a rank.
    let prev = null;
    list.forEach((r, i) => { r.rank = prev && prev[key] === r[key] ? prev.rank : i + 1; prev = r; });
    rows = list;
    render();
  }

  function findPeriod(key) {
    if (!periodsIndex) return null;
    return periodsIndex.seasons.find((s) => s.key === key) || periodsIndex.months.find((m) => m.key === key) || null;
  }

  /* ---------- Filtering / sorting ---------- */
  function view() {
    const q = state.q.trim().toLowerCase();
    let list = rows;
    if (q) list = list.filter((r) => r.lower.includes(q));
    if (state.min > 0) list = list.filter((r) => (r.battles || 0) >= state.min);
    if (state.sort) {
      const { key, dir } = state.sort;
      const m = dir === "asc" ? 1 : -1;
      list = list.slice().sort((a, b) => {
        if (key === "name") return m * a.lower.localeCompare(b.lower);
        const av = a[key], bv = b[key];
        const an = Number.isFinite(av), bn = Number.isFinite(bv);
        if (an !== bn) return an ? -1 : 1; // missing values last
        return m * (av - bv) || a.rank - b.rank;
      });
    }
    return list;
  }

  function isDefaultView() {
    return !state.q.trim() && !state.min && !state.sort && state.page === 1;
  }

  /* ---------- Rendering ---------- */
  function showLoading() {
    $("podium").hidden = true;
    $("board-body").innerHTML = '<tr><td class="loading" colspan="8">Loading ranking…</td></tr>';
    $("board-count").textContent = "–";
  }

  function render() {
    const cols = COLS[state.metric];
    const list = view();
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    state.page = Math.min(state.page, pages);
    const start = (state.page - 1) * PAGE_SIZE;
    let pageRows = list.slice(start, start + PAGE_SIZE);

    // Podium for the top three on the untouched first page.
    const podium = $("podium");
    if (isDefaultView() && list.length >= 3) {
      podium.innerHTML = list.slice(0, 3).map((r) => podiumCard(r, cols[0])).join("");
      podium.hidden = false;
      pageRows = pageRows.slice(3);
    } else {
      podium.hidden = true;
    }

    renderHead(cols);
    const q = state.q.trim();
    $("board-body").innerHTML = pageRows.length || !podium.hidden
      ? pageRows.map((r) => rowHtml(r, cols, q)).join("")
      : '<tr><td class="empty" colspan="' + (cols.length + 2) + '">No ' + (state.entity === "team" ? "teams" : "players") + " match these filters.</td></tr>";

    const total = list.length;
    $("board-count").textContent = total
      ? "Showing " + num(start + 1) + "–" + num(Math.min(start + PAGE_SIZE, total)) + " of " + num(total)
      : "No results";
    $("page-info").textContent = state.page + " / " + pages;
    $("prev").disabled = state.page <= 1;
    $("next").disabled = state.page >= pages;
    renderTitles();
    syncUrl();
  }

  function renderHead(cols) {
    const sortAttr = (key) => {
      if (state.sort && state.sort.key === key) return ' aria-sort="' + (state.sort.dir === "asc" ? "ascending" : "descending") + '"';
      if (!state.sort && key === "rank") return ' aria-sort="ascending"';
      return "";
    };
    const nameLabel = state.entity === "team" ? "Team" : "Player";
    $("board-head").innerHTML = "<tr>" +
      '<th class="l"' + sortAttr("rank") + '><button type="button" data-sort="rank">#</button></th>' +
      '<th class="l"' + sortAttr("name") + '><button type="button" data-sort="name">' + nameLabel + "</button></th>" +
      cols.map((c) => '<th class="' + (c.sm ? "hide-sm" : "") + '"' + sortAttr(c.key) + '><button type="button" data-sort="' + c.key + '">' + c.label + "</button></th>").join("") +
      "</tr>";
  }

  function highlight(text, q) {
    const safe = esc(text);
    if (!q) return safe;
    const i = String(text).toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return safe;
    return esc(text.slice(0, i)) + "<mark>" + esc(text.slice(i, i + q.length)) + "</mark>" + esc(text.slice(i + q.length));
  }

  function rowHtml(r, cols, q) {
    const href = r.id ? profileUrl(r.type, r.id) : null;
    const name = href ? '<a href="' + esc(href) + '">' + highlight(r.name, q) + "</a>" : highlight(r.name, q);
    return '<tr data-top="' + (r.rank <= 3 ? r.rank : "") + '"' + (href ? ' data-href="' + esc(href) + '"' : "") + ">" +
      '<td class="pos num">' + r.rank + "</td>" +
      '<td class="l name">' + name + "</td>" +
      cols.map((c) => '<td class="num' + (c.main ? " main" : "") + (c.sm ? " hide-sm" : "") + '">' + c.fmt(r[c.key]) + "</td>").join("") +
      "</tr>";
  }

  function podiumCard(r, col) {
    const unit = state.metric === "pi" ? "PI" : "pts";
    const value = state.metric === "pi" ? dec(r[col.key]) : num(r[col.key]);
    const sub = state.metric === "contrib"
      ? num(r.battles) + " battles · " + num(r.teams) + " teams"
      : num(r.battles || r.piBattles) + " battles" + (Number.isFinite(r.wins) ? " · " + num(r.wins) + (r.wins === 1 ? " win" : " wins") : "");
    const tag = r.id ? "a" : "div";
    return "<" + tag + ' class="podium-card" data-place="' + r.rank + '"' + (r.id ? ' href="' + esc(profileUrl(r.type, r.id)) + '"' : "") + ">" +
      '<div class="podium-rank"><span class="medal">' + r.rank + "</span><span>" + ["Leader", "Second", "Third"][r.rank - 1] + "</span></div>" +
      '<div class="podium-name">' + esc(r.name) + "</div>" +
      '<div class="podium-value num">' + value + "<small>" + unit + "</small></div>" +
      '<div class="podium-sub">' + sub + "</div></" + tag + ">";
  }

  function renderTitles() {
    const meta = state.period === "all" ? null : findPeriod(state.period);
    const periodLabel = meta ? meta.label.replace(/\s·.*$/, "") : "All-time";
    const who = state.entity === "team" ? "team" : "player";
    const titles = {
      points: periodLabel + " " + who + " ranking",
      pi: periodLabel + " Performance Index",
      contrib: "Player contributions",
    };
    const ledes = {
      points: meta
        ? "Points from the battles in " + meta.label + "."
        : "Cumulative points from every numbered ULTRAbullet Team Battle on Lichess.",
      pi: "A 0–100 score combining average result, consistency, recent form and participation. Separate from total points; needs at least 10 battles.",
      contrib: "Points each player scored for the teams they represented, summed over their career.",
    };
    $("board-title").textContent = titles[state.metric].replace(/^./, (c) => c.toUpperCase());
    $("board-lede").textContent = ledes[state.metric];
    $("search").placeholder = state.entity === "team" ? "Find a team…" : "Find a player…";
    document.title = $("board-title").textContent + " — UltraBullet Team Battles";
  }

  function syncControls() {
    document.querySelectorAll("[data-entity]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.entity === state.entity));
      b.disabled = state.metric === "contrib" && b.dataset.entity === "team";
    });
    document.querySelectorAll("[data-metric]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.metric === state.metric)));
    const period = $("period");
    period.disabled = state.metric === "contrib";
    period.value = state.metric === "contrib" ? "all" : state.period;
    $("search").value = state.q;
    $("min-battles").value = String(state.min);
  }

  /* ---------- URL state (shareable links) ---------- */
  function syncUrl() {
    const p = new URLSearchParams();
    if (state.entity !== "team") p.set("show", "players");
    if (state.metric !== "points") p.set("by", state.metric);
    if (state.period !== "all") p.set("period", state.period);
    if (state.q) p.set("q", state.q);
    if (state.page > 1) p.set("page", state.page);
    const qs = p.toString();
    try { history.replaceState(null, "", (qs ? "?" + qs : location.pathname) + (location.hash === "#leaderboard" ? location.hash : "")); } catch (e) { /* sandboxed viewer */ }
  }
  function readUrl() {
    const p = new URLSearchParams(location.search);
    if (p.get("show") === "players") state.entity = "player";
    if (["pi", "contrib"].includes(p.get("by"))) state.metric = p.get("by");
    if (state.metric === "contrib") state.entity = "player";
    if (p.get("period")) state.period = p.get("period");
    state.q = p.get("q") || "";
    state.page = Math.max(1, parseInt(p.get("page"), 10) || 1);
  }

  /* ---------- CSV ---------- */
  function exportCsv() {
    const cols = COLS[state.metric];
    const header = ["rank", state.entity === "team" ? "team" : "player"].concat(cols.map((c) => c.label.toLowerCase().replace(/\W+/g, "_")));
    const lines = [header.join(",")].concat(view().map((r) =>
      [r.rank, '"' + String(r.name).replace(/"/g, '""') + '"'].concat(cols.map((c) => (Number.isFinite(r[c.key]) ? r[c.key] : ""))).join(",")));
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ultrabullet-" + state.entity + "s-" + state.metric + "-" + state.period + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ---------- Status strip ---------- */
  async function renderStatus() {
    try {
      const o = await loadJSON("analytics/overview.json");
      const s = o.current_season || {};
      const pct = s.expected_battles ? Math.round((s.battle_count / s.expected_battles) * 100) : 0;
      $("st-season").innerHTML = "Season " + esc(s.season_number) + ' <span id="st-season-full">· ' + esc(s.battle_count) + " of " + esc(s.expected_battles) + " battles</span>";
      $("st-season-bar").style.width = pct + "%";
      const b = o.latest_battle || {};
      $("st-latest").innerHTML = '<a href="' + esc(siteUrl("battle.html?id=" + encodeURIComponent(b.id || ""))) + '">Battle #' + esc(b.battle_number) + "</a>";
      $("st-latest-sub").textContent = date(b.startsAt) + " · " + num(b.nbPlayers) + " participants";
      const t = o.totals || {};
      $("st-archive").textContent = num(t.numbered_battles) + " battles";
      $("st-archive-sub").textContent = num(t.teams) + " teams · " + num(t.players) + " players";
    } catch (e) {
      $("status").hidden = true;
    }
  }

  async function renderPeriods() {
    try {
      periodsIndex = await loadJSON("periods_index.json");
      const seasons = periodsIndex.seasons.slice().reverse()
        .map((s) => '<option value="' + esc(s.key) + '">' + esc(s.label.replace(/\s·.*$/, "")) + (s.in_progress ? " (running)" : "") + "</option>").join("");
      const months = periodsIndex.months.slice().reverse()
        .map((m) => '<option value="' + esc(m.key) + '">' + esc(m.label) + "</option>").join("");
      $("period").innerHTML = '<option value="all">All-time</option><optgroup label="Seasons (50 battles)">' + seasons + '</optgroup><optgroup label="Months">' + months + "</optgroup>";
      if (!findPeriod(state.period)) state.period = "all";
    } catch (e) {
      state.period = "all";
    }
  }

  /* ---------- Events ---------- */
  function bind() {
    document.querySelectorAll("[data-entity]").forEach((b) => b.addEventListener("click", () => {
      if (state.entity === b.dataset.entity) return;
      state.entity = b.dataset.entity; state.page = 1; state.sort = null; syncControls(); loadSource().catch(fail);
    }));
    document.querySelectorAll("[data-metric]").forEach((b) => b.addEventListener("click", () => {
      if (state.metric === b.dataset.metric) return;
      state.metric = b.dataset.metric; state.page = 1; state.sort = null;
      if (state.metric === "contrib") { state.entity = "player"; state.period = "all"; }
      syncControls(); loadSource().catch(fail);
    }));
    $("period").addEventListener("change", (e) => { state.period = e.target.value; state.page = 1; loadSource().catch(fail); });
    let t;
    $("search").addEventListener("input", (e) => {
      clearTimeout(t);
      t = setTimeout(() => { state.q = e.target.value; state.page = 1; render(); }, 120);
    });
    $("min-battles").addEventListener("change", (e) => { state.min = Number(e.target.value); state.page = 1; render(); });
    $("prev").addEventListener("click", () => { state.page--; render(); $("board-title").scrollIntoView({ behavior: "smooth" }); });
    $("next").addEventListener("click", () => { state.page++; render(); $("board-title").scrollIntoView({ behavior: "smooth" }); });
    $("csv").addEventListener("click", exportCsv);
    $("board-head").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-sort]");
      if (!btn) return;
      const key = btn.dataset.sort;
      const col = COLS[state.metric].find((c) => c.key === key);
      if (key === "rank") state.sort = null;
      else if (state.sort && state.sort.key === key) state.sort = { key, dir: state.sort.dir === "asc" ? "desc" : "asc" };
      else state.sort = { key, dir: key === "name" || (col && col.asc) ? "asc" : "desc" };
      state.page = 1;
      render();
    });
    // Whole row is clickable; the name link stays the accessible target.
    $("board-body").addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      const tr = e.target.closest("tr[data-href]");
      if (tr) location.href = tr.dataset.href;
    });
  }

  function fail(err) {
    $("board-body").innerHTML = '<tr><td class="empty" colspan="8">The ranking could not be loaded. ' + esc(err.message) + "</td></tr>";
  }

  // Links into the previous single-page homepage still arrive with these anchors.
  const LEGACY_HASHES = {
    "#official-community": "./information.html#join",
    "#battle-history": "./history.html#archive",
    "#analytics": "./history.html#activity",
    "#compare": "./compare.html",
  };
  if (LEGACY_HASHES[location.hash]) location.replace(LEGACY_HASHES[location.hash]);

  document.addEventListener("DOMContentLoaded", async () => {
    readUrl();
    bind();
    renderStatus();
    await renderPeriods();
    syncControls();
    loadSource().catch(fail);
  });
})();
