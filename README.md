# Winnica Lidla × Vivino

Scrapes dry wines from winnicalidla.pl, looks up each wine's Vivino average
rating with a confidence-scored matcher, and publishes a sortable site to
GitHub Pages.

## Develop

```bash
nvm use          # Node 22
npm install
npm run build    # scrape -> match -> build site
npm run dev      # serve site/ locally
npm test         # fixture-based tests, no network
```

Individual steps: `npm run scrape`, `npm run match`, `npm run site`.

## How matching works

For each Lidl wine, the matcher normalizes the name, generates query variants
(reorder, + grape, + country), scores every Vivino candidate by token overlap
(plus grape/country bonuses), and accepts the best one only if it clears the
confidence threshold. Wines below the threshold are **flagged** (no rating
shown) and listed in `site/review.html`; fix them by hand in
`data/overrides.json`.

## Run in CI

Actions → **Update wines** → **Run workflow**. The run commits refreshed data
and redeploys the site. Already-matched wines are skipped, so reruns are fast.

Confirm in repo Settings → Pages → "Build and deployment" → Source is set to **GitHub Actions**.

## Manual overrides

Edit `data/overrides.json` (array of `{ id, rating, matchName, vivinoUrl, notes }`).
Overrides always win over scraped ratings.
