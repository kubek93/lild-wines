# Winnica Lidla × Vivino (TypeScript) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the Python wine pipeline in TypeScript: scrape dry wines from winnicalidla.pl, match each to its Vivino average rating with a confidence-scored matcher, commit results to the repo, and publish a static site to GitHub Pages — all on a manual GitHub Actions trigger.

**Architecture:** Plain Node 20 + TypeScript run with `tsx` (no transpile in dev). Pure functions for normalization/variants/scoring (fully unit-tested), `cheerio` parsers tested against committed HTML fixtures, a request layer with batch-pause + 429 backoff, JSON files committed under `data/` for incremental resumable runs, and a zero-build static site under `site/`.

**Tech Stack:** Node 20, TypeScript, `tsx`, `cheerio`, Vitest. No web framework, no headless browser.

## Global Constraints

- **Node 22** (`.nvmrc`=`22`, CI `node-version: 22`, `engines` floor `>=20`); use native global `fetch`.
- **No headless browser**, no live-network tests in CI — parsers tested against committed fixtures only.
- **Average rating only** — never capture or display rating counts.
- **Scope: dry wines, 3 categories** — `white` (`biale-wytrawne`), `red` (`czerwone-wytrawne`), `sparkling` (`musujace-wytrawne`).
- **Flag, don't guess**: a wine whose best candidate scores below `CONFIDENCE_THRESHOLD` is stored with `status: "flagged"`, `rating: null` — never a guessed rating.
- **Vivino batch limit**: `REQUESTS_PER_BATCH = 25`, then sleep `120_000` ms. Backoff on 429/503: `15s → 30s → 60s → cap 120s`.
- **Incremental**: a wine already `matched` is never re-looked-up unless an override changes; `flagged` wines are retried every run.
- `data/overrides.json` is hand-edited and **never** written by code.
- All source under `src/`, tests under `test/`, fixtures under `test/fixtures/`.
- Vivino search URL: `https://www.vivino.com/search/wines?q=<encoded>`. Lidl base: `https://winnicalidla.pl/kategorie/wszystkie-wina/<slug>`.
- Browser-like `User-Agent` and `Accept-Language` headers on every request (Vivino returns empty body for default UA).

---

### Task 1: Project scaffold, tooling, and domain types

**Files:**
- Create: `package.json`, `tsconfig.json`, `.nvmrc`, `.gitignore`, `vitest.config.ts`
- Create: `src/core/types.ts`
- Test: `test/smoke.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: the domain types every later task imports:
  - `Category = "white" | "red" | "sparkling"`
  - `Wine { id: number; category: Category; name: string; pricePln: number | null; grape: string; country: string; lidlUrl: string }`
  - `Candidate { name: string; rating: number | null; vivinoUrl: string }`
  - `RatingStatus = "matched" | "flagged"`
  - `Rating { id: number; status: RatingStatus; rating: number | null; matchName: string; vivinoUrl: string; confidence: number; query: string }`
  - `Override { id: number; rating?: number; matchName?: string; vivinoUrl?: string; notes?: string }`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "winnica-lidla-vivino",
  "private": true,
  "type": "module",
  "engines": { "node": ">=20" },
  "scripts": {
    "scrape": "tsx src/cli.ts scrape",
    "match": "tsx src/cli.ts match",
    "site": "tsx src/cli.ts site",
    "build": "tsx src/cli.ts build",
    "dev": "tsx src/cli.ts site && npx --yes serve site",
    "scrape:live": "tsx src/cli.ts scrape --live",
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "cheerio": "^1.0.0"
  },
  "devDependencies": {
    "tsx": "^4.19.0",
    "typescript": "^5.6.0",
    "vitest": "^2.1.0",
    "@types/node": "^20.16.0"
  }
}
```

- [ ] **Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "noEmit": true,
    "types": ["node"]
  },
  "include": ["src", "test"]
}
```

- [ ] **Step 3: Create `.nvmrc`, `.gitignore`, `vitest.config.ts`**

`.nvmrc`:
```
22
```

`.gitignore`:
```
node_modules/
site/wines.json
site/review.html
*.log
.DS_Store
```
(Note: `data/*.json` is committed; `site/index.html` is committed as the template, but the generated `wines.json`/`review.html` are not.)

`vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["test/**/*.test.ts"] },
});
```

- [ ] **Step 4: Create `src/core/types.ts`**

```ts
export type Category = "white" | "red" | "sparkling";

export interface Wine {
  id: number;
  category: Category;
  name: string;
  pricePln: number | null;
  grape: string;
  country: string;
  lidlUrl: string;
}

export interface Candidate {
  name: string;
  rating: number | null;
  vivinoUrl: string;
}

export type RatingStatus = "matched" | "flagged";

export interface Rating {
  id: number;
  status: RatingStatus;
  rating: number | null;
  matchName: string;
  vivinoUrl: string;
  confidence: number;
  query: string;
}

export interface Override {
  id: number;
  rating?: number;
  matchName?: string;
  vivinoUrl?: string;
  notes?: string;
}
```

- [ ] **Step 5: Write the smoke test `test/smoke.test.ts`**

```ts
import { test, expect } from "vitest";
import type { Wine } from "../src/core/types.js";

test("types compile and vitest runs", () => {
  const w: Wine = {
    id: 1, category: "white", name: "x",
    pricePln: 10, grape: "", country: "", lidlUrl: "",
  };
  expect(w.id).toBe(1);
});
```

- [ ] **Step 6: Install and verify**

Run: `npm install && npm test && npm run typecheck`
Expected: vitest reports 1 passing test; `tsc` exits 0 with no output.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json tsconfig.json .nvmrc .gitignore vitest.config.ts src/core/types.ts test/smoke.test.ts
git commit -m "chore: scaffold TS project, tooling, and domain types"
```

---

### Task 2: Name normalization (pure)

**Files:**
- Create: `src/vivino/normalize.ts`
- Test: `test/normalize.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `normalizeName(raw: string): string` — lowercased, volume/`%`/4-digit-vintage/"wytrawne" noise stripped, punctuation collapsed to single spaces, trimmed.
  - `tokenize(raw: string): string[]` — `normalizeName` split on whitespace, deduped, stopwords (`wino`, `wytrawne`) removed, empties dropped.

- [ ] **Step 1: Write the failing test `test/normalize.test.ts`**

```ts
import { test, expect } from "vitest";
import { normalizeName, tokenize } from "../src/vivino/normalize.js";

test("strips volume, percent, vintage, and category noise", () => {
  expect(normalizeName("Rioja Reserva 2019 0,75L 13,5% wytrawne"))
    .toBe("rioja reserva");
});

test("collapses commas and pipes to spaces", () => {
  expect(normalizeName("Primitivo | Puglia, 750ml")).toBe("primitivo puglia");
});

test("tokenize dedupes and drops stopwords", () => {
  expect(tokenize("Wino Primitivo Primitivo wytrawne")).toEqual(["primitivo"]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/normalize.test.ts`
Expected: FAIL — cannot find module `normalize.js`.

- [ ] **Step 3: Implement `src/vivino/normalize.ts`**

```ts
const STOPWORDS = new Set(["wino", "wytrawne"]);

export function normalizeName(raw: string): string {
  let s = (raw ?? "").toLowerCase();
  s = s.replace(/\s*[|]\s*/g, " ");
  s = s.replace(/\b0[.,]75\s*l\b/g, " ");
  s = s.replace(/\b\d{3,4}\s*ml\b/g, " ");
  s = s.replace(/\b\d{1,2}(?:[.,]\d)?\s*%\b/g, " ");
  s = s.replace(/\b(19|20)\d{2}\b/g, " ");
  s = s.replace(/\bwytrawne\b/g, " ");
  s = s.replace(/[,.;:]/g, " ");
  s = s.replace(/\s{2,}/g, " ");
  return s.trim();
}

export function tokenize(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tok of normalizeName(raw).split(/\s+/)) {
    if (!tok || STOPWORDS.has(tok) || seen.has(tok)) continue;
    seen.add(tok);
    out.push(tok);
  }
  return out;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/normalize.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/vivino/normalize.ts test/normalize.test.ts
git commit -m "feat: add Lidl name normalization and tokenization"
```

---

### Task 3: Query variant generation (pure)

**Files:**
- Create: `src/vivino/variants.ts`
- Test: `test/variants.test.ts`

**Interfaces:**
- Consumes: `normalizeName` from `src/vivino/normalize.js`; `Wine` type.
- Produces: `queryVariants(wine: Pick<Wine, "name" | "grape" | "country">): string[]` — deduped (case-insensitive), capped at 4, order: base → comma-reorder → name+grape → name+country.

- [ ] **Step 1: Write the failing test `test/variants.test.ts`**

```ts
import { test, expect } from "vitest";
import { queryVariants } from "../src/vivino/variants.js";

test("base name first, then comma-reorder, then grape, then country", () => {
  const v = queryVariants({
    name: "Rioja, Tempranillo 0,75L",
    grape: "Tempranillo",
    country: "Hiszpania",
  });
  expect(v[0]).toBe("rioja tempranillo");
  expect(v).toContain("tempranillo rioja");
  expect(v).toContain("rioja tempranillo hiszpania");
  expect(v.length).toBeLessThanOrEqual(4);
});

test("skips generic grape and dedupes", () => {
  const v = queryVariants({ name: "Primitivo Puglia", grape: "wieloszczepowe", country: "" });
  expect(v).toEqual(["primitivo puglia"]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/variants.test.ts`
Expected: FAIL — cannot find module `variants.js`.

- [ ] **Step 3: Implement `src/vivino/variants.ts`**

```ts
import { normalizeName } from "./normalize.js";
import type { Wine } from "../core/types.js";

const GENERIC_GRAPES = new Set(["wieloszczepowe", ""]);

export function queryVariants(
  wine: Pick<Wine, "name" | "grape" | "country">,
): string[] {
  const base = normalizeName(wine.name);
  const grape = normalizeName(wine.grape);
  const country = normalizeName(wine.country);
  const variants: string[] = [base];

  if (wine.name.includes(",")) {
    const parts = wine.name.split(",").map((p) => normalizeName(p)).filter(Boolean);
    if (parts.length >= 2) variants.push(`${parts[1]} ${parts[0]}`);
  }
  if (grape && !GENERIC_GRAPES.has(grape)) variants.push(`${base} ${grape}`);
  if (country) variants.push(`${base} ${country}`);

  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of variants) {
    const key = v.trim().toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      out.push(v.trim());
    }
  }
  return out.slice(0, 4);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/variants.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/vivino/variants.ts test/variants.test.ts
git commit -m "feat: add Vivino query variant generation"
```

---

### Task 4: Candidate scoring and decision (pure)

**Files:**
- Create: `src/vivino/score.ts`
- Test: `test/score.test.ts`

**Interfaces:**
- Consumes: `tokenize` from `normalize.js`; `Wine`, `Candidate` types.
- Produces:
  - `CONFIDENCE_THRESHOLD = 0.5` (exported const).
  - `scoreCandidate(wine: Wine, candidate: Candidate): number` — Dice coefficient over token sets of normalized wine name vs candidate name, plus `+0.1` if grape token present in candidate, `+0.1` if country token present, clamped to `[0, 1]`.
  - `bestMatch(wine: Wine, candidates: Candidate[]): { candidate: Candidate; score: number } | null` — highest-scoring candidate with a non-null rating, or `null` if none.

- [ ] **Step 1: Write the failing test `test/score.test.ts`**

```ts
import { test, expect } from "vitest";
import { scoreCandidate, bestMatch, CONFIDENCE_THRESHOLD } from "../src/vivino/score.js";
import type { Wine } from "../src/core/types.js";

const wine: Wine = {
  id: 1, category: "red", name: "Rioja Reserva 0,75L",
  pricePln: 30, grape: "Tempranillo", country: "Hiszpania", lidlUrl: "",
};

test("exact-ish name scores high; unrelated scores low", () => {
  expect(scoreCandidate(wine, { name: "Rioja Reserva", rating: 3.8, vivinoUrl: "" }))
    .toBeGreaterThan(CONFIDENCE_THRESHOLD);
  expect(scoreCandidate(wine, { name: "Chianti Classico", rating: 3.5, vivinoUrl: "" }))
    .toBeLessThan(CONFIDENCE_THRESHOLD);
});

test("bestMatch ignores candidates without a rating", () => {
  const r = bestMatch(wine, [
    { name: "Rioja Reserva", rating: null, vivinoUrl: "a" },
    { name: "Rioja Reserva", rating: 3.8, vivinoUrl: "b" },
  ]);
  expect(r?.candidate.vivinoUrl).toBe("b");
});

test("bestMatch returns null when no rated candidates", () => {
  expect(bestMatch(wine, [{ name: "x", rating: null, vivinoUrl: "" }])).toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/score.test.ts`
Expected: FAIL — cannot find module `score.js`.

- [ ] **Step 3: Implement `src/vivino/score.ts`**

```ts
import { tokenize } from "./normalize.js";
import type { Wine, Candidate } from "../core/types.js";

export const CONFIDENCE_THRESHOLD = 0.5;

function dice(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setB = new Set(b);
  let inter = 0;
  for (const t of new Set(a)) if (setB.has(t)) inter++;
  return (2 * inter) / (new Set(a).size + new Set(b).size);
}

export function scoreCandidate(wine: Wine, candidate: Candidate): number {
  const wineTokens = tokenize(wine.name);
  const candTokens = tokenize(candidate.name);
  let score = dice(wineTokens, candTokens);

  const candSet = new Set(candTokens);
  for (const g of tokenize(wine.grape)) if (candSet.has(g)) { score += 0.1; break; }
  for (const c of tokenize(wine.country)) if (candSet.has(c)) { score += 0.1; break; }

  return Math.max(0, Math.min(1, score));
}

export function bestMatch(
  wine: Wine,
  candidates: Candidate[],
): { candidate: Candidate; score: number } | null {
  let best: { candidate: Candidate; score: number } | null = null;
  for (const candidate of candidates) {
    if (candidate.rating == null) continue;
    const score = scoreCandidate(wine, candidate);
    if (!best || score > best.score) best = { candidate, score };
  }
  return best;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/score.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/vivino/score.ts test/score.test.ts
git commit -m "feat: add candidate scoring and best-match selection"
```

---

### Task 5: HTTP helper + Lidl scraper parser

**Files:**
- Create: `src/core/http.ts`, `src/lidl/scraper.ts`
- Create: `test/fixtures/lidl-category.html` (saved real page — see Step 1)
- Test: `test/lidl-scraper.test.ts`

**Interfaces:**
- Consumes: `Wine`, `Category` types; `cheerio`.
- Produces:
  - `fetchText(url: string): Promise<string>` (in `http.ts`) — GET with browser UA + `Accept-Language`, throws on non-200 after 3 attempts on network exceptions. (Rate-limit/429 handling lives in Task 7's throttle, used by the Vivino client, not here.)
  - `parseLidlPage(html: string, category: Category): Omit<Wine, "id">[]` — parse one category page into wines (no id assigned yet).
  - `CATEGORY_SLUGS: Record<Category, string>` and `scrapeLidl(): Promise<Wine[]>` — fetch all 3 categories across pages, assign sequential ids, dedupe by `lidlUrl`.

- [ ] **Step 1: Fixture is pre-staged**

`test/fixtures/lidl-category.html` is already committed (a live capture of the
`czerwone-wytrawne` category, 37 `li.product-item` cards, prices like `49,99 zł`).
Do not re-fetch. The Python selectors (`li.product-item`, `a.product-item-link`,
`.price`) were re-validated against this capture on 2026-06-24.

- [ ] **Step 2: Write the failing test `test/lidl-scraper.test.ts`**

```ts
import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseLidlPage } from "../src/lidl/scraper.js";

const html = readFileSync("test/fixtures/lidl-category.html", "utf-8");

test("parses wine cards into structured wines", () => {
  const wines = parseLidlPage(html, "red");
  expect(wines.length).toBeGreaterThan(0);
  const w = wines[0];
  expect(w.category).toBe("red");
  expect(w.name.length).toBeGreaterThan(0);
  expect(w.lidlUrl).toMatch(/^https?:\/\//);
  // price is either a number or null, never NaN
  expect(w.pricePln === null || Number.isFinite(w.pricePln)).toBe(true);
});
```

- [ ] **Step 3: Implement `src/core/http.ts` and `src/lidl/scraper.ts`**

`src/core/http.ts`:
```ts
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  "Accept-Language": "pl-PL,pl;q=0.9,en;q=0.8",
};

export async function fetchText(url: string): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS });
      if (res.ok) return await res.text();
      throw new Error(`HTTP ${res.status} for ${url}`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
```

`src/lidl/scraper.ts`:
```ts
import * as cheerio from "cheerio";
import { fetchText } from "../core/http.js";
import type { Wine, Category } from "../core/types.js";

const BASE = "https://winnicalidla.pl/kategorie/wszystkie-wina/";
export const CATEGORY_SLUGS: Record<Category, string> = {
  white: "biale-wytrawne",
  red: "czerwone-wytrawne",
  sparkling: "musujace-wytrawne",
};
const MAX_PAGES = 15;
const PAGE_DELAY_MS = 1500;

function cleanName(name: string): string {
  return name
    .replace(/\s*[|]\s*/g, " ")
    .replace(/\b0[.,]75\s*l\b/gi, "")
    .replace(/\b\d{3,4}\s*ml\b/gi, "")
    .replace(/\b\d{1,2}\s*%\b/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,|]+|[\s,|]+$/g, "")
    .trim();
}

function parsePrice(text: string): number | null {
  const m = text.match(/(\d[\d\s ]*[.,]\d{2})\s*zł/);
  if (!m) return null;
  const n = Number(m[1].replace(/[\s ]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function parseLidlPage(html: string, category: Category): Omit<Wine, "id">[] {
  const $ = cheerio.load(html);
  const out: Omit<Wine, "id">[] = [];
  $("li.product-item").each((_, el) => {
    const card = $(el);
    const link = card.find("a.product-item-link").first();
    const lidlUrl = (link.attr("href") ?? "").trim();
    const name = cleanName(link.text());
    if (!lidlUrl || !name) return;
    const pricePln = parsePrice(card.find(".price").first().text() || card.text());
    const grape = card.find('a[href*="wine_strain"], a[href*="/szczep"]').first().text().trim();
    const country = card.find('a[href*="/kraj/"], a[href*="wine_country"]').first().text().trim();
    out.push({ category, name, pricePln, grape, country, lidlUrl });
  });
  return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function scrapeLidl(): Promise<Wine[]> {
  const wines: Wine[] = [];
  const seen = new Set<string>();
  let id = 0;
  for (const category of Object.keys(CATEGORY_SLUGS) as Category[]) {
    const slug = CATEGORY_SLUGS[category];
    for (let p = 1; p <= MAX_PAGES; p++) {
      const url = BASE + slug + (p > 1 ? `?p=${p}` : "");
      const html = await fetchText(url);
      const items = parseLidlPage(html, category);
      const fresh = items.filter((it) => !seen.has(it.lidlUrl));
      if (fresh.length === 0) {
        if (p === 1) throw new Error(`No wine cards on ${url} — markup may have changed`);
        break;
      }
      for (const it of fresh) {
        seen.add(it.lidlUrl);
        wines.push({ id: ++id, ...it });
      }
      await sleep(PAGE_DELAY_MS);
    }
  }
  return wines;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/lidl-scraper.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/http.ts src/lidl/scraper.ts test/lidl-scraper.test.ts test/fixtures/lidl-category.html
git commit -m "feat: add HTTP helper and Lidl category scraper"
```

---

### Task 6: Vivino search-result parser

**Files:**
- Create: `src/vivino/client.ts`
- Create: `test/fixtures/vivino-search.html` (saved real page — see Step 1)
- Test: `test/vivino-client.test.ts`

**Interfaces:**
- Consumes: `Candidate` type; `cheerio`; `fetchText` (only in the live path).
- Produces:
  - `SEARCH_URL = "https://www.vivino.com/search/wines?q="`.
  - `parseCandidates(html: string): Candidate[]` — each `[data-testid="wineCard"]` → `{name, rating, vivinoUrl}`. URL from `[data-testid="vintagePageLink"]` href (absolute, query stripped, deduped by path). Name from the card's `aria-label`/`img[alt]`. Rating from `[class*="averageValue"]` text (`0`/empty → `null`).
  - `searchVivino(query: string, fetcher?: (url: string) => Promise<string>): Promise<Candidate[]>` — builds the URL, fetches (injectable for tests), parses. Default fetcher is `fetchText`.

> **Real-structure note (validated against a live capture 2026-06-24):** Vivino
> search results are server-rendered cards `[data-testid="wineCard"]`. The link
> is `[data-testid="vintagePageLink"]` with href `/en/<slug>/w/<id>?...` (note the
> `/en/` prefix — there is NO bare `https://www.vivino.com/w/...` form). The wine
> **name** lives in the bottle image's `aria-label`/`alt` (the anchor's own text is
> empty), and the **rating** lives in a sibling `[class*="averageValue"]` element,
> NOT in the anchor text. Webpack hashes the full class names (e.g.
> `vivinoRating__averageValue--3bOle`), so match by the stable `data-testid`
> attributes and a `[class*="averageValue"]` substring selector — never the hashed
> suffix.

- [ ] **Step 1: Fixture is pre-staged**

`test/fixtures/vivino-search.html` is already committed (a live capture of
`https://www.vivino.com/search/wines?q=rioja%20reserva`, 24 result cards, ratings
present). Do not re-fetch. Confirm it loads in the test below.

- [ ] **Step 2: Write the failing test `test/vivino-client.test.ts`** (the fixture has 24 cards, several rated)

```ts
import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseCandidates, searchVivino } from "../src/vivino/client.js";

const html = readFileSync("test/fixtures/vivino-search.html", "utf-8");

test("parses search cards into named, rated candidates with /w/ urls", () => {
  const cands = parseCandidates(html);
  expect(cands.length).toBeGreaterThan(0);
  for (const c of cands) {
    expect(c.vivinoUrl.startsWith("https://www.vivino.com/")).toBe(true);
    expect(c.vivinoUrl).toContain("/w/");
    expect(c.name.length).toBeGreaterThan(0);
    expect(c.rating === null || (c.rating > 0 && c.rating <= 5)).toBe(true);
  }
  // the fixture contains at least one rated candidate
  expect(cands.some((c) => c.rating !== null)).toBe(true);
});

test("searchVivino uses the injected fetcher", async () => {
  const cands = await searchVivino("rioja", async () => html);
  expect(cands.length).toBeGreaterThan(0);
});
```

- [ ] **Step 3: Implement `src/vivino/client.ts`**

```ts
import * as cheerio from "cheerio";
import { fetchText } from "../core/http.js";
import type { Candidate } from "../core/types.js";

export const SEARCH_URL = "https://www.vivino.com/search/wines?q=";

export function parseCandidates(html: string): Candidate[] {
  const $ = cheerio.load(html);
  const out: Candidate[] = [];
  const seen = new Set<string>();
  $('[data-testid="wineCard"]').each((_, el) => {
    const card = $(el);
    let href = (card.find('[data-testid="vintagePageLink"]').first().attr("href") ?? "").split("?")[0];
    if (!href || !href.includes("/w/")) return;
    if (href.startsWith("/")) href = "https://www.vivino.com" + href;
    if (seen.has(href)) return;
    seen.add(href);

    const name = (
      card.find("[aria-label]").first().attr("aria-label") ??
      card.find("img[alt]").first().attr("alt") ??
      ""
    ).replace(/\s+/g, " ").trim();

    const avgText = card.find('[class*="averageValue"]').first().text().trim();
    const avg = Number(avgText);
    const rating = Number.isFinite(avg) && avg > 0 ? avg : null;

    if (name) out.push({ name, rating, vivinoUrl: href });
  });
  return out;
}

export async function searchVivino(
  query: string,
  fetcher: (url: string) => Promise<string> = fetchText,
): Promise<Candidate[]> {
  const html = await fetcher(SEARCH_URL + encodeURIComponent(query));
  return parseCandidates(html);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/vivino-client.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/vivino/client.ts test/vivino-client.test.ts test/fixtures/vivino-search.html
git commit -m "feat: add Vivino search-result parser"
```

---

### Task 7: Request throttle (batch pause + 429 backoff)

**Files:**
- Create: `src/core/throttle.ts`
- Test: `test/throttle.test.ts`

**Interfaces:**
- Consumes: nothing (timer-based).
- Produces: `class Throttle` with:
  - `constructor(opts?: { perBatch?: number; batchPauseMs?: number; sleep?: (ms: number) => Promise<void> })` — defaults `perBatch: 25`, `batchPauseMs: 120_000`, real sleep.
  - `run<T>(fn: () => Promise<T>): Promise<T>` — increments a counter; before every `perBatch`-th call sleeps `batchPauseMs`. On a thrown error whose message contains `429` or `503`, sleeps with escalating backoff (`15s → 30s → 60s → cap 120s`) and retries (max 4 attempts), then rethrows.

- [ ] **Step 1: Write the failing test `test/throttle.test.ts`**

```ts
import { test, expect, vi } from "vitest";
import { Throttle } from "../src/core/throttle.js";

test("pauses after perBatch requests", async () => {
  const sleeps: number[] = [];
  const t = new Throttle({ perBatch: 2, batchPauseMs: 120_000, sleep: async (ms) => { sleeps.push(ms); } });
  for (let i = 0; i < 5; i++) await t.run(async () => i);
  // batch pause fires before request #3 and #5 → two 120s sleeps
  expect(sleeps.filter((s) => s === 120_000).length).toBe(2);
});

test("backs off and retries on 429", async () => {
  const sleeps: number[] = [];
  const t = new Throttle({ perBatch: 100, batchPauseMs: 1, sleep: async (ms) => { sleeps.push(ms); } });
  let calls = 0;
  const result = await t.run(async () => {
    calls++;
    if (calls < 3) throw new Error("HTTP 429 rate limited");
    return "ok";
  });
  expect(result).toBe("ok");
  expect(calls).toBe(3);
  expect(sleeps).toContain(15_000);
  expect(sleeps).toContain(30_000);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/throttle.test.ts`
Expected: FAIL — cannot find module `throttle.js`.

- [ ] **Step 3: Implement `src/core/throttle.ts`**

```ts
const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

interface ThrottleOpts {
  perBatch?: number;
  batchPauseMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export class Throttle {
  private count = 0;
  private readonly perBatch: number;
  private readonly batchPauseMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly backoffs = [15_000, 30_000, 60_000, 120_000];

  constructor(opts: ThrottleOpts = {}) {
    this.perBatch = opts.perBatch ?? 25;
    this.batchPauseMs = opts.batchPauseMs ?? 120_000;
    this.sleep = opts.sleep ?? realSleep;
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.count > 0 && this.count % this.perBatch === 0) {
      await this.sleep(this.batchPauseMs);
    }
    this.count++;

    for (let attempt = 0; attempt < this.backoffs.length; attempt++) {
      try {
        return await fn();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const rateLimited = msg.includes("429") || msg.includes("503");
        if (!rateLimited || attempt === this.backoffs.length - 1) throw err;
        await this.sleep(this.backoffs[attempt]);
      }
    }
    throw new Error("unreachable");
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/throttle.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/throttle.ts test/throttle.test.ts
git commit -m "feat: add request throttle with batch pause and 429 backoff"
```

---

### Task 8: Store (read/write JSON, diff, merge overrides)

**Files:**
- Create: `src/core/store.ts`
- Test: `test/store.test.ts`

**Interfaces:**
- Consumes: `Wine`, `Rating`, `Override` types; `node:fs`.
- Produces (all paths relative to a `dir`, default `"data"`):
  - `readWines(dir?): Wine[]`, `writeWines(wines, dir?): void`
  - `readRatings(dir?): Rating[]`, `writeRatings(ratings, dir?): void`
  - `readOverrides(dir?): Override[]`
  - `lookupSet(wines, ratings): Wine[]` — wines whose id has no rating OR whose rating `status === "flagged"`.
  - `upsertRating(ratings, rating): Rating[]` — pure; returns a new array with `rating` replacing any existing entry for that id.
  - `mergeForDisplay(wines, ratings, overrides): DisplayWine[]` where `DisplayWine = Wine & { rating: number | null; matchName: string; vivinoUrl: string; status: RatingStatus }`. Overrides win over bot ratings field-by-field; a wine with an override rating becomes `status: "matched"`.

- [ ] **Step 1: Write the failing test `test/store.test.ts`**

```ts
import { test, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  writeWines, readWines, lookupSet, upsertRating, mergeForDisplay,
} from "../src/core/store.js";
import type { Wine, Rating, Override } from "../src/core/types.js";

const wine = (id: number): Wine => ({
  id, category: "red", name: `w${id}`, pricePln: 10, grape: "", country: "", lidlUrl: `u${id}`,
});

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "store-")); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

test("round-trips wines through disk", () => {
  writeWines([wine(1)], dir);
  expect(readWines(dir)).toEqual([wine(1)]);
});

test("lookupSet returns un-rated and flagged wines only", () => {
  const ratings: Rating[] = [
    { id: 1, status: "matched", rating: 3.8, matchName: "x", vivinoUrl: "", confidence: 0.9, query: "" },
    { id: 2, status: "flagged", rating: null, matchName: "", vivinoUrl: "", confidence: 0.1, query: "" },
  ];
  const ids = lookupSet([wine(1), wine(2), wine(3)], ratings).map((w) => w.id);
  expect(ids).toEqual([2, 3]);
});

test("upsertRating replaces existing id", () => {
  const start: Rating[] = [{ id: 1, status: "flagged", rating: null, matchName: "", vivinoUrl: "", confidence: 0, query: "" }];
  const next = upsertRating(start, { id: 1, status: "matched", rating: 4.1, matchName: "m", vivinoUrl: "v", confidence: 0.8, query: "q" });
  expect(next).toHaveLength(1);
  expect(next[0].rating).toBe(4.1);
});

test("overrides win over bot ratings on display merge", () => {
  const ratings: Rating[] = [{ id: 1, status: "flagged", rating: null, matchName: "", vivinoUrl: "", confidence: 0, query: "" }];
  const overrides: Override[] = [{ id: 1, rating: 4.5, vivinoUrl: "manual" }];
  const merged = mergeForDisplay([wine(1)], ratings, overrides);
  expect(merged[0].rating).toBe(4.5);
  expect(merged[0].status).toBe("matched");
  expect(merged[0].vivinoUrl).toBe("manual");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/store.test.ts`
Expected: FAIL — cannot find module `store.js`.

- [ ] **Step 3: Implement `src/core/store.ts`**

```ts
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Wine, Rating, Override, RatingStatus } from "./types.js";

export interface DisplayWine extends Wine {
  rating: number | null;
  matchName: string;
  vivinoUrl: string;
  status: RatingStatus;
}

function readJson<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf-8")) as T;
}

function writeJson(path: string, data: unknown): void {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n", "utf-8");
}

export function readWines(dir = "data"): Wine[] { return readJson(join(dir, "wines.json"), []); }
export function writeWines(w: Wine[], dir = "data"): void { writeJson(join(dir, "wines.json"), w); }
export function readRatings(dir = "data"): Rating[] { return readJson(join(dir, "ratings.json"), []); }
export function writeRatings(r: Rating[], dir = "data"): void { writeJson(join(dir, "ratings.json"), r); }
export function readOverrides(dir = "data"): Override[] { return readJson(join(dir, "overrides.json"), []); }

export function lookupSet(wines: Wine[], ratings: Rating[]): Wine[] {
  const byId = new Map(ratings.map((r) => [r.id, r]));
  return wines.filter((w) => {
    const r = byId.get(w.id);
    return !r || r.status === "flagged";
  });
}

export function upsertRating(ratings: Rating[], rating: Rating): Rating[] {
  const out = ratings.filter((r) => r.id !== rating.id);
  out.push(rating);
  return out;
}

export function mergeForDisplay(
  wines: Wine[],
  ratings: Rating[],
  overrides: Override[],
): DisplayWine[] {
  const ratingById = new Map(ratings.map((r) => [r.id, r]));
  const overrideById = new Map(overrides.map((o) => [o.id, o]));
  return wines.map((w) => {
    const r = ratingById.get(w.id);
    const o = overrideById.get(w.id);
    let rating = r?.rating ?? null;
    let matchName = r?.matchName ?? "";
    let vivinoUrl = r?.vivinoUrl ?? "";
    let status: RatingStatus = r?.status ?? "flagged";
    if (o) {
      if (o.rating != null) { rating = o.rating; status = "matched"; }
      if (o.matchName) matchName = o.matchName;
      if (o.vivinoUrl) vivinoUrl = o.vivinoUrl;
    }
    return { ...w, rating, matchName, vivinoUrl, status };
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/store.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/store.ts test/store.test.ts
git commit -m "feat: add JSON store with incremental diff and override merge"
```

---

### Task 9: Matcher orchestration

**Files:**
- Create: `src/vivino/matcher.ts`
- Test: `test/matcher.test.ts`

**Interfaces:**
- Consumes: `queryVariants`, `searchVivino`, `bestMatch`, `CONFIDENCE_THRESHOLD`, `Throttle`; `Wine`, `Rating`, `Candidate` types.
- Produces: `matchWine(wine, deps): Promise<Rating>` where `deps = { throttle: Throttle; search?: (query: string) => Promise<Candidate[]> }`. Tries each variant in order (through the throttle); keeps the best candidate across variants; returns a `matched` Rating if best score ≥ threshold, else a `flagged` Rating with `rating: null`. Stops early once a candidate clears the threshold.

- [ ] **Step 1: Write the failing test `test/matcher.test.ts`**

```ts
import { test, expect } from "vitest";
import { matchWine } from "../src/vivino/matcher.js";
import { Throttle } from "../src/core/throttle.js";
import type { Wine, Candidate } from "../src/core/types.js";

const wine: Wine = {
  id: 1, category: "red", name: "Rioja Reserva 0,75L",
  pricePln: 30, grape: "Tempranillo", country: "Hiszpania", lidlUrl: "",
};
const throttle = new Throttle({ perBatch: 100, batchPauseMs: 0, sleep: async () => {} });

test("returns matched rating when a candidate clears the threshold", async () => {
  const search = async (): Promise<Candidate[]> => [
    { name: "Rioja Reserva", rating: 3.9, vivinoUrl: "https://www.vivino.com/w/1" },
  ];
  const r = await matchWine(wine, { throttle, search });
  expect(r.status).toBe("matched");
  expect(r.rating).toBe(3.9);
  expect(r.confidence).toBeGreaterThan(0.5);
});

test("flags when no candidate clears the threshold", async () => {
  const search = async (): Promise<Candidate[]> => [
    { name: "Completely Unrelated Wine", rating: 4.2, vivinoUrl: "https://www.vivino.com/w/2" },
  ];
  const r = await matchWine(wine, { throttle, search });
  expect(r.status).toBe("flagged");
  expect(r.rating).toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/matcher.test.ts`
Expected: FAIL — cannot find module `matcher.js`.

- [ ] **Step 3: Implement `src/vivino/matcher.ts`**

```ts
import { queryVariants } from "./variants.js";
import { searchVivino } from "./client.js";
import { bestMatch, CONFIDENCE_THRESHOLD } from "./score.js";
import type { Throttle } from "../core/throttle.js";
import type { Wine, Rating, Candidate } from "../core/types.js";

interface MatchDeps {
  throttle: Throttle;
  search?: (query: string) => Promise<Candidate[]>;
}

export async function matchWine(wine: Wine, deps: MatchDeps): Promise<Rating> {
  const search = deps.search ?? ((q: string) => searchVivino(q));
  let best: { candidate: Candidate; score: number; query: string } | null = null;

  for (const query of queryVariants(wine)) {
    let candidates: Candidate[] = [];
    try {
      candidates = await deps.throttle.run(() => search(query));
    } catch {
      continue;
    }
    const m = bestMatch(wine, candidates);
    if (m && (!best || m.score > best.score)) best = { ...m, query };
    if (best && best.score >= CONFIDENCE_THRESHOLD) break;
  }

  if (best && best.score >= CONFIDENCE_THRESHOLD) {
    return {
      id: wine.id, status: "matched",
      rating: best.candidate.rating, matchName: best.candidate.name,
      vivinoUrl: best.candidate.vivinoUrl, confidence: best.score, query: best.query,
    };
  }
  return {
    id: wine.id, status: "flagged", rating: null,
    matchName: best?.candidate.name ?? "", vivinoUrl: best?.candidate.vivinoUrl ?? "",
    confidence: best?.score ?? 0, query: best?.query ?? "",
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/matcher.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/vivino/matcher.ts test/matcher.test.ts
git commit -m "feat: add matcher orchestration with confidence gating"
```

---

### Task 10: Site builder

**Files:**
- Create: `src/site/build.ts`, `site/index.html`
- Test: `test/site-build.test.ts`

**Interfaces:**
- Consumes: `mergeForDisplay`, `readWines`, `readRatings`, `readOverrides`, `DisplayWine`; `node:fs`.
- Produces:
  - `buildSiteData(merged: DisplayWine[]): string` — JSON string the site loads as `wines.json`. Each entry: `{ id, category, categoryLabel, name, price, priceStr, grape, country, rating, ratingStr, matchName, vivinoUrl, lidlUrl, status }`.
  - `buildReviewHtml(flagged: DisplayWine[]): string` — review page listing flagged wines with Vivino/Google/Bing search links.
  - `buildSite(dir?, siteDir?): void` — reads data, merges, writes `site/wines.json` and `site/review.html`. (`site/index.html` is a committed static template, not generated.)

`site/index.html` is ported from `python-version/build_html.py`'s template with one change: instead of a `wines-data.js` global, it `fetch`es `./wines.json` on load. Category labels: `white→Białe`, `red→Czerwone`, `sparkling→Musujące`. Flagged wines (`status: "flagged"`, `rating: null`) render "brak oceny".

- [ ] **Step 1: Write the failing test `test/site-build.test.ts`**

```ts
import { test, expect } from "vitest";
import { buildSiteData, buildReviewHtml } from "../src/site/build.js";
import type { DisplayWine } from "../src/core/store.js";

const matched: DisplayWine = {
  id: 1, category: "red", name: "Rioja Reserva", pricePln: 29.99,
  grape: "Tempranillo", country: "Hiszpania", lidlUrl: "https://lidl/x",
  rating: 3.9, matchName: "Rioja Reserva", vivinoUrl: "https://vivino/w/1", status: "matched",
};
const flagged: DisplayWine = {
  ...matched, id: 2, name: "Mystery Wine", rating: null, vivinoUrl: "", status: "flagged",
};

test("buildSiteData emits display fields with labels and formatted strings", () => {
  const data = JSON.parse(buildSiteData([matched]));
  expect(data[0].categoryLabel).toBe("Czerwone");
  expect(data[0].priceStr).toBe("29.99");
  expect(data[0].ratingStr).toBe("3.9");
});

test("buildSiteData represents flagged wines with null rating", () => {
  const data = JSON.parse(buildSiteData([flagged]));
  expect(data[0].rating).toBeNull();
  expect(data[0].status).toBe("flagged");
});

test("buildReviewHtml lists flagged wines with search links", () => {
  const html = buildReviewHtml([flagged]);
  expect(html).toContain("Mystery Wine");
  expect(html).toContain("vivino.com/search");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/site-build.test.ts`
Expected: FAIL — cannot find module `build.js`.

- [ ] **Step 3: Implement `src/site/build.ts`**

```ts
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { readWines, readRatings, readOverrides, mergeForDisplay, type DisplayWine } from "../core/store.js";

const CAT_LABEL: Record<string, string> = { white: "Białe", red: "Czerwone", sparkling: "Musujące" };

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function buildSiteData(merged: DisplayWine[]): string {
  const rows = merged.map((w) => ({
    id: w.id,
    category: w.category,
    categoryLabel: CAT_LABEL[w.category] ?? w.category,
    name: w.name,
    price: w.pricePln,
    priceStr: w.pricePln != null ? w.pricePln.toFixed(2) : "",
    grape: w.grape,
    country: w.country,
    rating: w.rating,
    ratingStr: w.rating != null ? w.rating.toFixed(1) : "",
    matchName: w.matchName,
    vivinoUrl: w.vivinoUrl,
    lidlUrl: w.lidlUrl,
    status: w.status,
  }));
  return JSON.stringify(rows, null, 2) + "\n";
}

export function buildReviewHtml(flagged: DisplayWine[]): string {
  const rows = flagged.map((w) => {
    const q = encodeURIComponent(w.name);
    const vivino = `https://www.vivino.com/search/wines?q=${q}`;
    const google = `https://www.google.com/search?q=${encodeURIComponent(`site:vivino.com ${w.name} wine`)}`;
    const bing = `https://www.bing.com/search?q=${encodeURIComponent(`site:vivino.com ${w.name} wine`)}`;
    return `<tr><td>${w.id}</td><td><strong>${escapeHtml(w.name)}</strong></td>` +
      `<td>${escapeHtml(CAT_LABEL[w.category] ?? w.category)}</td>` +
      `<td><a href="${vivino}" target="_blank" rel="noopener">Vivino</a> ` +
      `<a href="${google}" target="_blank" rel="noopener">Google</a> ` +
      `<a href="${bing}" target="_blank" rel="noopener">Bing</a></td></tr>`;
  }).join("\n");
  return `<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>Brakujące oceny Vivino</title></head><body>` +
    `<h1>Brakujące oceny Vivino (${flagged.length})</h1>` +
    `<p>Uzupełnij ręcznie w <code>data/overrides.json</code>.</p>` +
    `<table border="1" cellpadding="6"><thead><tr><th>ID</th><th>Wino</th><th>Kat.</th><th>Szukaj</th></tr></thead>` +
    `<tbody>${rows}</tbody></table></body></html>\n`;
}

export function buildSite(dir = "data", siteDir = "site"): void {
  const merged = mergeForDisplay(readWines(dir), readRatings(dir), readOverrides(dir));
  mkdirSync(siteDir, { recursive: true });
  writeFileSync(join(siteDir, "wines.json"), buildSiteData(merged), "utf-8");
  const flagged = merged.filter((w) => w.status === "flagged");
  writeFileSync(join(siteDir, "review.html"), buildReviewHtml(flagged), "utf-8");
}
```

- [ ] **Step 4: Create `site/index.html`**

Port the template from `python-version/build_html.py` (the `build_html()` return string) into a standalone `site/index.html`. Apply exactly these changes:
- Remove the `<script src="wines-data.js"></script>` line.
- Replace the data-loading bootstrap so it fetches JSON instead of reading a global. Use this script block in place of the old `const WINES = Array.isArray(window.WINES_DATA) ...` line and the final `if (WINES.length) { render() } else { ... }` block:

```html
<script>
  let WINES = [];
  let category = "all";
  let sortBy = "rating-desc";
  let priceMin = null;
  let priceMax = null;
  // ... keep ratingClass, badgeClass, sortWines, parsePriceInput, filtered,
  //     renderStats, render, escapeHtml, escapeAttr, and the event listeners
  //     EXACTLY as in build_html.py ...
  fetch("./wines.json")
    .then((r) => r.json())
    .then((data) => { WINES = data; render(); })
    .catch(() => {
      document.getElementById("stats").innerHTML =
        '<span class="error">Nie udało się załadować wines.json</span>';
    });
</script>
```
Keep all CSS and the table/toolbar markup identical to the Python template. The field names already match `buildSiteData` output (`categoryLabel`, `priceStr`, `ratingStr`, `vivinoMatch`→ rename references to `matchName`, `vivinoUrl`, `lidlUrl`, `rating`, `category`, `name`, `grape`, `country`). **Note:** the Python template references `w.vivinoMatch`; rename those references to `w.matchName` to match the new data shape.

- [ ] **Step 5: Run tests and verify the page loads**

Run: `npx vitest run test/site-build.test.ts`
Expected: PASS (3 tests).

Manual check: create a tiny `data/` set or run the full pipeline later; for now confirm `npx tsx -e "import('./src/site/build.js').then(m=>m.buildSite())"` writes `site/wines.json` without throwing when `data/*.json` exist.

- [ ] **Step 6: Commit**

```bash
git add src/site/build.ts site/index.html test/site-build.test.ts
git commit -m "feat: add static site builder and port UI template"
```

---

### Task 11: CLI orchestrator

**Files:**
- Create: `src/cli.ts`
- Test: `test/cli.test.ts`

**Interfaces:**
- Consumes: `scrapeLidl`, `writeWines`, `readWines`, `readRatings`, `lookupSet`, `upsertRating`, `writeRatings`, `matchWine`, `Throttle`, `buildSite`.
- Produces a CLI with subcommands:
  - `scrape` → `scrapeLidl()` → `writeWines`.
  - `match` → for each wine in `lookupSet`, `matchWine` through a shared `Throttle`, `upsertRating` + `writeRatings` after **each** wine (resumable).
  - `site` → `buildSite()`.
  - `build` → run `scrape`, then `match`, then `site` in sequence.
  - Exports `runMatch(deps)` so the per-wine loop is testable without network.

- [ ] **Step 1: Write the failing test `test/cli.test.ts`**

```ts
import { test, expect } from "vitest";
import { runMatch } from "../src/cli.js";
import { Throttle } from "../src/core/throttle.js";
import type { Wine, Rating, Candidate } from "../src/core/types.js";

const wines: Wine[] = [{
  id: 1, category: "red", name: "Rioja Reserva", pricePln: 30,
  grape: "Tempranillo", country: "Hiszpania", lidlUrl: "u1",
}];

test("runMatch produces a rating per looked-up wine and persists via callback", async () => {
  const saved: Rating[][] = [];
  const search = async (): Promise<Candidate[]> => [
    { name: "Rioja Reserva", rating: 3.9, vivinoUrl: "https://www.vivino.com/w/1" },
  ];
  const out = await runMatch({
    wines,
    ratings: [],
    throttle: new Throttle({ perBatch: 100, batchPauseMs: 0, sleep: async () => {} }),
    search,
    onProgress: (r) => saved.push(r),
  });
  expect(out).toHaveLength(1);
  expect(out[0].status).toBe("matched");
  expect(saved.length).toBe(1); // persisted after the wine
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/cli.test.ts`
Expected: FAIL — cannot find module `cli.js`.

- [ ] **Step 3: Implement `src/cli.ts`**

```ts
import { scrapeLidl } from "./lidl/scraper.js";
import { matchWine } from "./vivino/matcher.js";
import { Throttle } from "./core/throttle.js";
import { buildSite } from "./site/build.js";
import {
  writeWines, readWines, readRatings, writeRatings, lookupSet, upsertRating,
} from "./core/store.js";
import type { Wine, Rating, Candidate } from "./core/types.js";

interface RunMatchDeps {
  wines: Wine[];
  ratings: Rating[];
  throttle: Throttle;
  search?: (query: string) => Promise<Candidate[]>;
  onProgress?: (ratings: Rating[]) => void;
}

export async function runMatch(deps: RunMatchDeps): Promise<Rating[]> {
  let ratings = deps.ratings;
  const todo = lookupSet(deps.wines, ratings);
  for (const wine of todo) {
    const rating = await matchWine(wine, { throttle: deps.throttle, search: deps.search });
    ratings = upsertRating(ratings, rating);
    deps.onProgress?.(ratings);
  }
  return ratings;
}

async function cmdScrape(): Promise<void> {
  const wines = await scrapeLidl();
  writeWines(wines);
  console.log(`Scraped ${wines.length} wines -> data/wines.json`);
}

async function cmdMatch(): Promise<void> {
  const wines = readWines();
  const throttle = new Throttle();
  const todo = lookupSet(wines, readRatings());
  console.log(`Looking up ${todo.length} wines (new + flagged)`);
  await runMatch({
    wines,
    ratings: readRatings(),
    throttle,
    onProgress: (ratings) => writeRatings(ratings),
  });
  console.log("Ratings written -> data/ratings.json");
}

function cmdSite(): void {
  buildSite();
  console.log("Site written -> site/wines.json, site/review.html");
}

async function main(): Promise<void> {
  const cmd = process.argv[2];
  switch (cmd) {
    case "scrape": await cmdScrape(); break;
    case "match": await cmdMatch(); break;
    case "site": cmdSite(); break;
    case "build": await cmdScrape(); await cmdMatch(); cmdSite(); break;
    default:
      console.error("Usage: cli.ts <scrape|match|site|build>");
      process.exit(1);
  }
}

// Only run main when invoked directly (not when imported by tests).
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/cli.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Full suite + typecheck**

Run: `npm test && npm run typecheck`
Expected: all tests pass; `tsc` exits 0.

- [ ] **Step 6: Commit**

```bash
git add src/cli.ts test/cli.test.ts
git commit -m "feat: add CLI orchestrator with resumable match loop"
```

---

### Task 12: GitHub Actions workflow, README, and seed data

**Files:**
- Create: `.github/workflows/update.yml`, `README.md`
- Create: `data/overrides.json` (seed: `[]`)

**Interfaces:**
- Consumes: the `npm run build` pipeline.
- Produces: a manual-trigger workflow that runs the pipeline, commits `data/`, and deploys `site/` to GitHub Pages.

- [ ] **Step 1: Create `data/overrides.json`**

```json
[]
```

- [ ] **Step 2: Create `.github/workflows/update.yml`**

```yaml
name: Update wines

on:
  workflow_dispatch:

permissions:
  contents: write
  pages: write
  id-token: write

concurrency:
  group: update-wines
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run build
      - name: Commit data
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "github-actions[bot]@users.noreply.github.com"
          git add data/
          git diff --cached --quiet || git commit -m "data: refresh wines + ratings [skip ci]"
          git push
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: site
      - id: deployment
        uses: actions/deploy-pages@v4
```

- [ ] **Step 3: Create `README.md`**

```markdown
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

## Manual overrides

Edit `data/overrides.json` (array of `{ id, rating, matchName, vivinoUrl, notes }`).
Overrides always win over scraped ratings.
```

- [ ] **Step 4: Verify Pages settings note**

Confirm in repo Settings → Pages → "Build and deployment" → Source is set to **GitHub Actions** (documented for the human; not automatable here). Add this note to the README under "Run in CI".

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/update.yml README.md data/overrides.json
git commit -m "ci: add manual update workflow, README, and seed overrides"
```

---

## Self-Review Notes

- **Spec coverage:** scrape (Task 5), smart matching = normalize/variants/score/orchestrate (Tasks 2,3,4,9), flag-don't-guess (Tasks 4,9 threshold), incremental persistence (Task 8 `lookupSet` + Task 11 resumable loop), average-rating-only HTTP (Task 6, no headless), rate-limit batch+backoff (Task 7), committed `data/` + Pages deploy (Task 12), static site (Task 10), stupid-easy dev (Task 1 scripts + Task 12 README). All spec sections map to a task.
- **Type consistency:** `Wine`/`Candidate`/`Rating`/`Override`/`DisplayWine` defined in Tasks 1 & 8 and used unchanged downstream. `matchWine`, `searchVivino`, `bestMatch`, `lookupSet`, `upsertRating`, `mergeForDisplay`, `buildSite` signatures match across producing and consuming tasks.
- **Fixtures pre-staged:** `test/fixtures/lidl-category.html` and `test/fixtures/vivino-search.html` are committed live captures (2026-06-24), and the selectors in Tasks 5 & 6 were validated against them. Tasks 5/6 do not re-fetch; their tests are deterministic and offline.
```
