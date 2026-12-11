from html.parser import HTMLParser
import json
from pathlib import Path
from urllib.parse import urlsplit
import re
import unittest


ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "docs"
PAGES = (
    "index.html",
    "history.html",
    "information.html",
    "profile.html",
    "battle.html",
    "performance-index.html",
    "compare.html",
    "contributors.html",
    "achievements.html",
)
# Retired URLs stay reachable as lightweight redirects.
REDIRECTS = {
    "rankings.html": "./index.html",
    "records.html": "./history.html",
    "hall-of-fame.html": "./history.html",
    "analytics.html": "./history.html#activity",
}
LEGACY_STYLESHEETS = (
    "css/design-system.css",
    "css/design-refresh.css",
    "css/v2-visual-system.css",
    "css/navigation-hubs.css",
    "css/arena-design-system.css",
    "css/site-footer.css",
)
NAV = (
    ("./index.html", "Rankings"),
    ("./compare.html", "Compare"),
    ("./history.html", "History"),
    ("./information.html", "About"),
)
ACTIVE_NAV = {
    "index.html": "./index.html",
    "profile.html": "./index.html",
    "performance-index.html": "./index.html",
    "contributors.html": "./index.html",
    "compare.html": "./compare.html",
    "history.html": "./history.html",
    "battle.html": "./history.html",
    "achievements.html": "./history.html",
    "information.html": "./information.html",
}


class PageAssets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stylesheets = []
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "link" and "stylesheet" in attrs.get("rel", "").split():
            href = attrs.get("href", "")
            if href:
                self.stylesheets.append(href)
        elif tag == "script":
            src = attrs.get("src", "")
            if src:
                self.scripts.append(src)


def local_asset_path(page_name, reference):
    parsed = urlsplit(reference)
    if parsed.scheme or parsed.netloc or not parsed.path:
        return None
    return (DOCS / page_name).parent.joinpath(parsed.path).resolve()


def css_delimiters_are_balanced(source):
    """Check CSS block and function delimiters while ignoring comments and strings."""
    stack = []
    pairs = {")": "(", "]": "["}
    index = 0
    quote = None
    while index < len(source):
        char = source[index]
        following = source[index + 1] if index + 1 < len(source) else ""

        if quote:
            if char == "\\":
                index += 2
                continue
            if char == quote:
                quote = None
            index += 1
            continue

        if char == "/" and following == "*":
            end = source.find("*/", index + 2)
            if end == -1:
                return False
            index = end + 2
            continue

        if char in ("'", '"'):
            quote = char
        elif char in "({[":
            stack.append(char)
        elif char == "}":
            if not stack or stack.pop() != "{":
                return False
        elif char in pairs:
            if not stack or stack.pop() != pairs[char]:
                return False
        index += 1

    return quote is None and not stack


class WebsiteAssetTests(unittest.TestCase):
    def test_every_page_uses_the_single_site_stylesheet_and_shared_script(self):
        for page_name in PAGES:
            with self.subTest(page=page_name):
                parser = PageAssets()
                parser.feed((DOCS / page_name).read_text(encoding="utf-8"))
                self.assertEqual(parser.stylesheets[0], "css/site.css", "site.css must load first.")
                for legacy in LEGACY_STYLESHEETS:
                    self.assertNotIn(legacy, parser.stylesheets)
                for sheet in parser.stylesheets[1:]:
                    self.assertRegex(sheet, r"^css/page-[a-z-]+\.css$", "Only page-specific layers may follow site.css.")
                self.assertEqual(parser.scripts[0], "js/site.js", "The shared site script must load first.")

    def test_every_page_includes_the_shared_credit_footer(self):
        for page_name in PAGES:
            with self.subTest(page=page_name):
                source = (DOCS / page_name).read_text(encoding="utf-8")
                self.assertEqual(source.count('class="site-footer site-credit-footer"'), 1)
                self.assertIn("Website made with AI-assisted vibecoding.", source)
                self.assertIn("https://lichessbotacc.github.io/Gift-For-Nathanael/", source)
                self.assertRegex(source, r'<main class="wrap(?: [a-z-]+)*" id="main">')

    def test_all_pages_share_the_same_four_item_navigation(self):
        for page_name in PAGES:
            with self.subTest(page=page_name):
                source = (DOCS / page_name).read_text(encoding="utf-8")
                nav_match = re.search(r'<nav class="nav" id="site-nav"[\s\S]*?</nav>', source)
                self.assertIsNotNone(nav_match, "Every page must have the shared primary navigation.")
                nav = nav_match.group(0)
                links = re.findall(r'<a class="nav-link(?: active)?" href="([^"]+)"[^>]*>([^<]+)</a>', nav)
                self.assertEqual(tuple(links), NAV)
                active = re.findall(r'<a class="nav-link active" href="([^"]+)" aria-current="page">', nav)
                self.assertEqual(active, [ACTIVE_NAV[page_name]], "Exactly one matching navigation item must be active.")

    def test_retired_pages_redirect_to_their_new_location(self):
        for page_name, target in REDIRECTS.items():
            with self.subTest(page=page_name):
                source = (DOCS / page_name).read_text(encoding="utf-8")
                self.assertIn(f'<meta http-equiv="refresh" content="0; url={target}">', source)
                self.assertIn(f'href="{target}"', source)
                self.assertIn('name="robots" content="noindex"', source)

    def test_homepage_puts_the_ranking_first(self):
        source = (DOCS / "index.html").read_text(encoding="utf-8")
        for element_id in ("leaderboard", "board-title", "period", "search", "min-battles", "podium", "board", "board-body", "board-count", "prev", "next", "csv", "updated"):
            self.assertIn(f'id="{element_id}"', source)
        for attribute in ('data-entity="team"', 'data-entity="player"', 'data-metric="points"', 'data-metric="pi"', 'data-metric="contrib"'):
            self.assertIn(attribute, source)
        # The ranking table must come before every secondary section.
        self.assertLess(source.index('id="board"'), source.index("<section"))
        parser = PageAssets()
        parser.feed(source)
        self.assertEqual(parser.scripts, ["js/site.js", "js/ranking-board.js"])
        ids = re.findall(r'\bid="([^"]+)"', source)
        self.assertEqual(sorted({i for i in ids if ids.count(i) > 1}), [], "Homepage contains duplicate HTML IDs.")

    def test_player_leaderboard_is_loaded_on_demand(self):
        script = (DOCS / "js" / "ranking-board.js").read_text(encoding="utf-8")
        self.assertIn('loadJSON(state.entity === "team" ? "leaderboard_teams.json" : "leaderboard_players.json")', script)
        self.assertEqual(script.count("leaderboard_players.json"), 1)
        self.assertIn('state = { entity: "team"', script)

    def test_homepage_keeps_old_anchor_links_working(self):
        script = (DOCS / "js" / "ranking-board.js").read_text(encoding="utf-8")
        for legacy, target in (
            ("#official-community", "./information.html#join"),
            ("#battle-history", "./history.html#archive"),
            ("#analytics", "./history.html#activity"),
            ("#compare", "./compare.html"),
        ):
            self.assertIn(f'"{legacy}": "{target}"', script)

    def test_pages_flag_stale_published_data(self):
        script = (DOCS / "js" / "site.js").read_text(encoding="utf-8")
        self.assertIn("const DATA_STALE_AFTER_MS = 36 * 60 * 60 * 1000;", script)
        self.assertIn("DATA STALE", script)
        source = (DOCS / "index.html").read_text(encoding="utf-8")
        self.assertIn('id="updated" role="status" aria-live="polite"', source)

    def test_history_page_has_seasons_records_activity_and_archive(self):
        source = (DOCS / "history.html").read_text(encoding="utf-8")
        for element_id in ("seasons-section", "seasons", "records", "records-teams", "records-players", "activity", "activity-stats", "chart", "archive", "archive-list", "archive-search", "archive-more"):
            self.assertIn(f'id="{element_id}"', source)
        self.assertIn('href="./achievements.html"', source)
        ids = re.findall(r'\bid="([^"]+)"', source)
        self.assertEqual(sorted({i for i in ids if ids.count(i) > 1}), [], "History page contains duplicate HTML IDs.")

    def test_about_page_explains_joining_and_scoring(self):
        source = (DOCS / "information.html").read_text(encoding="utf-8")
        for element_id in ("join", "points", "periods", "metrics", "updates", "profiles", "project"):
            self.assertIn(f'id="{element_id}"', source)
        self.assertIn("https://lichess.org/team/official-ultrabullet-teambattles", source)
        self.assertIn('href="./performance-index.html"', source)

    def test_stylesheets_have_balanced_delimiters(self):
        for path in sorted((DOCS / "css").glob("*.css")):
            with self.subTest(stylesheet=path.name):
                self.assertTrue(css_delimiters_are_balanced(path.read_text(encoding="utf-8")), f"{path.name} contains an unbalanced delimiter.")

    def test_contributor_page_shows_dynamic_team_member_data_coverage(self):
        page = (DOCS / "contributors.html").read_text(encoding="utf-8")
        script = (DOCS / "js" / "contributors.js").read_text(encoding="utf-8")
        self.assertIn('id="contributors-coverage-note"', page)
        self.assertIn('fetch("./data/meta.json"', script)
        self.assertIn("teams_with_member_data_count", script)
        self.assertIn("teams_count", script)
        self.assertIn("not full team rosters", script)

    def test_performance_index_explains_the_full_calculation(self):
        source = (DOCS / "performance-index.html").read_text(encoding="utf-8")
        for phrase in (
            "Battle score:",
            "population standard deviation",
            "last 10 ranked battle results",
            "Final PI:",
            "at least 10 ranked results",
        ):
            self.assertIn(phrase, source)

    def test_local_stylesheets_and_scripts_exist(self):
        for page_name in PAGES:
            with self.subTest(page=page_name):
                parser = PageAssets()
                parser.feed((DOCS / page_name).read_text(encoding="utf-8"))
                for reference in parser.stylesheets + parser.scripts:
                    path = local_asset_path(page_name, reference)
                    if path is not None:
                        self.assertTrue(path.is_file(), f"{page_name} references missing asset {reference}")

    def test_profile_analytics_module_loads_before_profile_controller(self):
        page = DOCS / "profile.html"
        parser = PageAssets()
        source = page.read_text(encoding="utf-8")
        parser.feed(source)
        self.assertIn("js/analytics.js", parser.scripts)
        self.assertIn("js/profile.js", parser.scripts)
        self.assertLess(
            parser.scripts.index("js/analytics.js"),
            parser.scripts.index("js/profile.js"),
        )
        for element_id in (
            "profile-initial",
            "trend-range",
            "trend-range-wrap",
            "chart-mode-score",
            "chart-mode-rank",
            "chart-legend-primary",
            "chart-legend-secondary",
            "analytics-recent-average",
            "analytics-recent-podium-rate",
            "analytics-latest-streak",
            "analytics-donut",
            "analytics-monthly-chart",
            "analytics-heatmap",
            "analytics-season-rows",
        ):
            self.assertIn(f'id="{element_id}"', source)



    def test_battle_report_page_has_required_navigation_and_result_controls(self):
        page = DOCS / "battle.html"
        parser = PageAssets()
        source = page.read_text(encoding="utf-8")
        parser.feed(source)
        self.assertIn("js/battle.js", parser.scripts)
        for element_id in (
            "battle-title",
            "battle-status",
            "battle-summary",
            "battle-results-panel",
            "view-teams",
            "view-players",
            "result-search",
            "result-rows",
            "results-more",
        ):
            self.assertIn(f'id="{element_id}"', source)
        ids = re.findall(r'\bid="([^"]+)"', source)
        duplicates = sorted({element_id for element_id in ids if ids.count(element_id) > 1})
        self.assertEqual(duplicates, [], "Battle report page contains duplicate HTML IDs.")

    def test_performance_index_page_has_pagination_and_all_local_assets(self):
        page = DOCS / "performance-index.html"
        parser = PageAssets()
        source = page.read_text(encoding="utf-8")
        parser.feed(source)
        self.assertIn("js/performance-index.js", parser.scripts)
        for element_id in ("pi-count", "pi-search", "pi-rows", "pi-page-summary", "pi-page", "pi-prev", "pi-next"):
            self.assertIn(f'id="{element_id}"', source)
        ids = re.findall(r'\bid="([^"]+)"', source)
        duplicates = sorted({element_id for element_id in ids if ids.count(element_id) > 1})
        self.assertEqual(duplicates, [], "Performance Index page contains duplicate HTML IDs.")

    def test_head_to_head_page_loads_core_before_controller(self):
        page = DOCS / "compare.html"
        parser = PageAssets()
        source = page.read_text(encoding="utf-8")
        parser.feed(source)
        self.assertIn("js/compare-core.js", parser.scripts)
        self.assertIn("js/compare.js", parser.scripts)
        self.assertLess(parser.scripts.index("js/compare-core.js"), parser.scripts.index("js/compare.js"))
        for element_id in ("compare-form", "compare-a", "compare-b", "compare-results", "compare-pi", "compare-pi-history", "pi-history-name-a", "pi-history-name-b", "shared-battles"):
            self.assertIn(f'id="{element_id}"', source)
        ids = re.findall(r'\bid="([^"]+)"', source)
        duplicates = sorted({element_id for element_id in ids if ids.count(element_id) > 1})
        self.assertEqual(duplicates, [], "Head-to-head page contains duplicate HTML IDs.")

    def test_profile_exposes_performance_index_and_history_sections(self):
        source = (DOCS / "profile.html").read_text(encoding="utf-8")
        self.assertIn('id="profile-performance-index"', source)
        self.assertIn('id="profile-pi-card"', source)
        self.assertIn('href="./performance-index.html"', source)


    def test_published_dashboard_analytics_snapshots_are_consistent(self):
        data_dir = DOCS / "data"
        analytics_dir = data_dir / "analytics"
        overview = json.loads((analytics_dir / "overview.json").read_text(encoding="utf-8"))
        timeseries = json.loads((analytics_dir / "timeseries.json").read_text(encoding="utf-8"))
        meta = json.loads((data_dir / "meta.json").read_text(encoding="utf-8"))
        periods = json.loads((data_dir / "periods_index.json").read_text(encoding="utf-8"))

        self.assertEqual(overview["schema_version"], 1)
        self.assertEqual(timeseries["schema_version"], 1)
        self.assertEqual(overview["generated_at"], timeseries["generated_at"])
        self.assertEqual(overview["generated_at"], meta["generated_at"])

        # Published analytics must agree with the metadata produced in the same run.
        self.assertEqual(overview["totals"]["numbered_battles"], meta["tournaments_processed"])
        self.assertEqual(overview["totals"]["teams"], meta["teams_count"])
        self.assertEqual(overview["totals"]["players"], meta["players_count"])
        self.assertEqual(len(timeseries["months"]), meta["month_count"])
        self.assertEqual(len(timeseries["seasons"]), meta["season_count"])
        self.assertEqual(len(timeseries["months"]), len(periods["months"]))
        self.assertEqual(len(timeseries["seasons"]), len(periods["seasons"]))

        month_keys = [row["key"] for row in timeseries["months"]]
        self.assertEqual(month_keys, sorted(set(month_keys)))
        self.assertEqual(timeseries["months"][-1]["key"], overview["current_month"]["key"])
        self.assertEqual(timeseries["months"][-1]["active_players"], overview["current_month"]["active_players"])
        self.assertEqual(timeseries["months"][-1]["active_teams"], overview["current_month"]["active_teams"])

        self.assertEqual(timeseries["seasons"][-1]["season_number"], overview["current_season"]["season_number"])
        self.assertEqual(timeseries["seasons"][-1]["battle_count"], overview["current_season"]["battle_count"])
        self.assertEqual(overview["latest_battle"]["battle_number"], meta["max_battle_number"])

    def test_guide_documents_competitor_initial_marks(self):
        source = (DOCS / "information.html").read_text(encoding="utf-8")
        self.assertIn("first letter of each player or team name", source)
        self.assertIn("Lichess profile or team flair", source)


if __name__ == "__main__":
    unittest.main()
