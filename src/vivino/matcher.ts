import { queryVariants } from "./variants.js";
import { searchVivino } from "./client.js";
import { pickMatch } from "./score.js";
import type { Throttle } from "../core/throttle.js";
import type { Wine, Rating, Candidate } from "../core/types.js";

interface MatchDeps {
  throttle: Throttle;
  search?: (query: string) => Promise<Candidate[]>;
}

export async function matchWine(wine: Wine, deps: MatchDeps): Promise<Rating> {
  const search = deps.search ?? ((q: string) => searchVivino(q));

  for (const query of queryVariants(wine)) {
    let candidates: Candidate[] = [];
    try {
      candidates = await deps.throttle.run(() => search(query));
    } catch {
      continue;
    }
    const m = pickMatch(wine, candidates);
    if (m) {
      return {
        id: wine.id, status: "matched",
        rating: m.candidate.rating, matchName: m.candidate.name,
        vivinoUrl: m.candidate.vivinoUrl, confidence: m.score, query,
      };
    }
  }

  return {
    id: wine.id, status: "flagged", rating: null,
    matchName: "", vivinoUrl: "", confidence: 0, query: "",
  };
}
