# Winnica Lidla × Vivino — TypeScript rewrite

**Date:** 2026-06-24
**Status:** Approved design, ready for implementation plan

## Summary

Rebuild the existing Python wine-scraping pipeline from scratch in TypeScript as a
single self-contained, public GitHub repository. On a **manual** GitHub Actions
trigger, it scrapes dry wines from winnicalidla.pl, looks up each wine's average
Vivino rating using a smarter matching mechanism (not just a 1:1 title match),
commits the results back to the repo, and publishes a static website to GitHub
Pages.

The primary goals are: **better Vivino matching** than today's "first search
result" approach, and being **stupid easy to develop** (no build step in dev, one
command runs everything, deterministic fixture-based tests).

## Decisions (locked)

| Decision | Choice | Rationale |
|---|---|---|
| Website host | GitHub Pages, **this repo** | One repo does scrape → match → publish. Fully self-contained. |
| Wine scope | **Dry only**, 3 categories (white / red / sparkling) | Same scope as the Python version. |
| Low-confidence matches | **Flag, don't guess** | No rating shown rather than a wrong one. Keeps the site trustworthy. Manual-override flow retained. |
| Persistence | **Commit data back to repo** | Incremental + resumable, versioned, human-visible. Site reads committed JSON. |
| Vivino data | **Average rating only**, lightweight HTTP | Fast, reliable in CI, easy to develop. No headless browser. Rating count omitted. |
| Trigger | `workflow_dispatch` only (manual button) | Per request: "by manual run". |

## Non-goals

- No rating **count** (would require a headless browser; explicitly out of scope).
- No non-dry wines (sweet / semi-dry / rosé / dessert).
- No scheduled/cron runs — manual trigger only.
- No site framework (Astro/Next) — a zero-build static page is sufficient.
- No live-network tests in CI.

## Architecture

Plain Node 20 + TypeScript, executed with `tsx` (no transpile step in dev).
`cheerio` for HTML parsing. The website is a zero-build static `index.html` that
loads a generated `wines.json`; the existing Python-version UI is ported as-is.
A single CLI orchestrates the pipeline. One GitHub Action runs it on manual
trigger, commits `data/`, and deploys `site/` to Pages.

### Modules

Seven focused, independently testable modules:

| Module | Responsibility | Depends on |
|---|---|---|
| `src/lidl/scraper.ts` | Fetch the 3 Magento category pages, parse → `Wine[]` | `http`, `cheerio` |
| `src/vivino/client.ts` | Run a search query, parse **all** candidate results → `Candidate[]` | `http`, `cheerio` |
| `src/vivino/matcher.ts` | Normalize a Lidl name, generate query variants, score candidates, decide accept/flag | `vivino/client` |
| `src/core/throttle.ts` | Rate-limit gate: batch pause + 429/503 backoff | — |
| `src/core/store.ts` | Read/write JSON in `data/`; merge overrides; compute incremental to-look-up set | `fs` |
| `src/site/build.ts` | Render static `index.html` + `wines.json` + `review.html` | `core/store` |
| `src/cli.ts` | Orchestrate `scrape → match → build`, plus per-step subcommands | all |

### Data model

```ts
type Category = "white" | "red" | "sparkling";

interface Wine {
  id: number;
  category: Category;
  name: string;        // cleaned (volume/%/vintage stripped)
  pricePln: number | null;
  grape: string;
  country: string;
  lidlUrl: string;
}

interface Candidate {
  name: string;
  rating: number | null;
  vivinoUrl: string;
}

type RatingStatus = "matched" | "flagged";

interface Rating {
  id: number;          // wine id
  status: RatingStatus;
  rating: number | null;
  matchName: string;   // Vivino candidate name (best), or "" when flagged
  vivinoUrl: string;
  confidence: number;  // best score [0..1]
  query: string;       // the variant that produced the best candidate
}

interface Override {
  id: number;
  rating?: number;
  matchName?: string;
  vivinoUrl?: string;
  notes?: string;
}
```

### Data files (committed under `data/`)

- `data/wines.json` — raw Lidl catalog (`Wine[]`).
- `data/ratings.json` — Vivino results keyed by wine id (`Rating[]`).
- `data/overrides.json` — hand-filled fixes (`Override[]`); **never** overwritten by the bot.

### Generated site (under `site/`, deployed to Pages)

- `site/index.html` — ported sortable/filterable UI.
- `site/wines.json` — merged display data (wines + ratings + overrides).
- `site/review.html` — flagged wines with ready-made Vivino/Google/Bing search links.

## Matching mechanism (the core new feature)

Today's Python takes Vivino's **first** search result for the **raw** Lidl title,
which misses wines whose Lidl name doesn't match Vivino's phrasing. The rewrite
replaces this with a normalize → variants → score → decide pipeline:

1. **Normalize** the Lidl name: strip volume (`0,75L`, `750ml`), `%`, vintage year,
   and "wytrawne" noise → a clean name and a token set.
2. **Generate query variants** (deduped, capped at 4):
   - base normalized name
   - comma-reorder (e.g. `"Rioja, Tempranillo"` → `"Tempranillo Rioja"`)
   - name + grape (unless grape is generic, e.g. "wieloszczepowe")
   - name + country
3. For each variant, fetch the Vivino search page and parse **all** candidates
   (name, rating, url) — not just the first.
4. **Score** each candidate against the normalized Lidl wine:
   - token-overlap similarity (Dice coefficient on normalized token sets), plus
   - a bonus when the candidate name contains the grape and/or country tokens.
5. **Decide** using the best candidate across all variants:
   - `score ≥ CONFIDENCE_THRESHOLD` → `status: "matched"` (store rating).
   - otherwise → `status: "flagged"` (no rating shown; added to `review.html` and
     listed for manual override).

`CONFIDENCE_THRESHOLD` is a single tunable constant. Normalization, variant
generation, and scoring are **pure functions** (no network) so they are fully
unit-tested.

## Data flow (one `workflow_dispatch` run)

```
scrape ──► data/wines.json   (full current Lidl catalog)
   │
   ▼
store.diff() ──► lookup set = new ids + previously-flagged ids
   │            (already-matched wines are skipped → incremental)
   ▼
match ──► per wine: variants → throttled Vivino searches → score → decide
   │       write data/ratings.json after EACH wine (resumable)
   ▼
build ──► site/index.html + site/wines.json + site/review.html
   │       (merge ratings + overrides; flagged wines render "brak oceny")
   ▼
commit data/ ──► deploy site/ to GitHub Pages
```

The incremental `store.diff()` is what keeps steady-state runs fast and gentle on
Vivino: only newly-listed wines and previously-flagged wines are looked up. A
wine already `matched` is never re-fetched (unless its override changes). The
first full run is the only one that looks up the entire catalog.

## Rate-limiting (`core/throttle.ts`)

Every Vivino request passes through one gate:

- After `REQUESTS_PER_BATCH` (default **25**, under the ~30 ceiling) requests, sleep
  **120s**.
- Small random jitter between individual requests.
- On HTTP 429/503: exponential backoff (15s → 30s → 60s → cap 120s) and retry.

Because lookups are incremental, the 120s batch pauses mainly bite on the **first**
full run; later runs usually touch only a handful of wines.

## Error handling

- A single wine's failure (network, parse, zero candidates) → log + mark `flagged`;
  never aborts the run.
- `data/ratings.json` is written after **each** wine, so a hard crash or Actions
  timeout loses nothing — a re-run resumes from where it stopped.
- Scraper guard: if a category page yields **0** product cards, fail loudly
  (markup likely changed) rather than silently publishing an empty site.
- Matching/normalization are pure → no network failure modes.

## Testing (Vitest)

- **Fixtures**: real saved HTML snapshots (a Lidl category page, a Vivino search
  page) committed under `test/fixtures/`. Parsers run against these —
  deterministic, zero network, fast.
- **Matcher unit tests**: a table of `(lidl name, candidates) → expected decision`,
  covering cases the 1:1 match misses: reordered names, grape-qualified names,
  accented characters, vintage/volume noise, and below-threshold flagging.
- **Throttle test**: fake timers assert the 120s pause fires after `REQUESTS_PER_BATCH`
  requests and that 429 backoff escalates correctly.
- **Store test**: `diff()` returns exactly new + flagged ids; overrides win over
  bot ratings on merge.
- No live-network tests in CI. A separate `npm run scrape:live` exists for manual
  spot-checks.

## Developer experience ("stupid easy")

- `npm install` → `npm run build` runs the whole pipeline locally; nothing to
  configure.
- `npm run dev` serves `site/` locally to eyeball the page.
- Granular scripts: `npm run scrape`, `npm run match`, `npm run match -- --only-flagged`,
  `npm run site`.
- `npm test` runs the fixture-based suite.
- `.nvmrc` pins Node 20; all code is `tsx`-run TypeScript — **no build/transpile
  step in dev**.
- `README` with a 4-line quickstart.

## CI (`.github/workflows/update.yml`)

- Trigger: `workflow_dispatch` only (manual button).
- Permissions: `contents: write` (commit `data/`) + `pages: write` + `id-token: write`
  (deploy Pages).
- Steps: checkout → setup Node 20 → `npm ci` → `npm run build` → commit `data/`
  changes with a bot message (skip if no diff) → upload `site/` artifact → deploy
  to GitHub Pages.
- GitHub Pages is configured to deploy from the Action (not a branch).

## Repository layout

```
.
├── .github/workflows/update.yml
├── .nvmrc
├── package.json
├── tsconfig.json
├── README.md
├── src/
│   ├── cli.ts
│   ├── core/{throttle.ts,store.ts}
│   ├── lidl/scraper.ts
│   ├── vivino/{client.ts,matcher.ts}
│   └── site/build.ts
├── data/                 # committed: wines.json, ratings.json, overrides.json
├── site/                 # generated + deployed: index.html, wines.json, review.html
└── test/
    ├── fixtures/
    └── *.test.ts
```

## Open items for the implementation plan

- Exact `CONFIDENCE_THRESHOLD` value — start at a reasonable default and tune
  against real fixtures during implementation.
- Confirm current Lidl Magento selectors still hold (port from `scrape_lidl.py`)
  and capture a fresh fixture.
- Confirm Vivino search-result markup for candidate parsing and capture a fixture.
```
