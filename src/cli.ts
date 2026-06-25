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
  onWine?: (wine: Wine, rating: Rating, index: number, total: number) => void;
}

// Iterates exactly the wines it is given; the caller decides the work set (all, or new+flagged).
export async function runMatch(deps: RunMatchDeps): Promise<Rating[]> {
  let ratings = deps.ratings;
  const total = deps.wines.length;
  for (let i = 0; i < total; i++) {
    const wine = deps.wines[i];
    const rating = await matchWine(wine, { throttle: deps.throttle, search: deps.search });
    ratings = upsertRating(ratings, rating);
    deps.onWine?.(wine, rating, i, total);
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
  const all = process.argv.includes("--all");
  const wines = readWines();
  const ratings = readRatings();
  const throttle = new Throttle({
    onRateLimit: (ms, attempt) =>
      console.log(`  ⏳  limit zapytań Vivino — czekam ${ms / 1000}s (próba ${attempt})…`),
  });
  const todo = all ? wines : lookupSet(wines, ratings);
  console.log(`Looking up ${todo.length} wines (${all ? "wszystkie" : "new + flagged"})`);
  await runMatch({
    wines: todo,
    ratings,
    throttle,
    onProgress: (ratings) => writeRatings(ratings),
    onWine: (wine, rating, index, total) => {
      const tag = rating.status === "matched"
        ? `✓ ${rating.rating} — ${rating.matchName}`
        : "✗ flagged";
      console.log(`  [${index + 1}/${total}] ${wine.name}  →  ${tag}`);
    },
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
