# Redesign preview (v3)

A ranking-first redesign of the website, built on the existing published data in `docs/data/`.
It does not change the production pages, the data pipeline or any JSON format.

## Structure

| Page | Purpose |
| --- | --- |
| `index.html` | **Rankings** – the all-time ranking is the main element and is visible immediately. A compact status strip (current season, latest battle, archive size) sits above it. One control bar switches Teams/Players, Points/PI/Contributions, period (all-time, season, month), search and minimum battles. Top 3 are shown as a podium; the table is sortable, paginated, exportable as CSV, and its state is kept in the URL. |
| `history.html` | **History** – season champions (incl. the current season leader), all-time records, monthly activity chart and the searchable battle archive. |
| `about.html` | **About** – how to join, typical format, how the ranking works, credits. |

Profiles, Compare and battle reports still link to the existing production pages.

## Navigation

Rankings · Compare · History · About (previously 8 top-level items and a ~10,000 px homepage).

## Files

- `preview.css` – single stylesheet (replaces the stack of 7 stylesheets on the current homepage)
- `common.js` – data loading, formatting, navigation; `window.UTB_DATA_BASE` / `window.UTB_SITE_BASE` can override paths for standalone snapshots
- `rankings.js`, `history.js` – page logic
