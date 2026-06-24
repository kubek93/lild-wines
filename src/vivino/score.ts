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
