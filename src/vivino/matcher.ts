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
