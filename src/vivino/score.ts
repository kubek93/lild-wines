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

// Distinctive (producer/brand) tokens: the wine-name tokens that aren't the grape or country.
// "Sauvignon Blanc, Haraszthy" -> ["haraszthy"].
function brandTokens(wine: Wine): string[] {
  const generic = new Set([...tokenize(wine.grape), ...tokenize(wine.country)]);
  return tokenize(wine.name).filter((t) => !generic.has(t));
}

export function scoreCandidate(wine: Wine, candidate: Candidate): number {
  const wineTokens = tokenize(wine.name);
  const candTokens = tokenize(candidate.name);
  const candSet = new Set(candTokens);

  // Gate: if the wine has distinctive tokens, the candidate must share at least one.
  // Without this, generic varietal tokens alone (e.g. "sauvignon blanc") match wines
  // from unrelated producers. A wine with no distinctive tokens skips the gate.
  const brand = brandTokens(wine);
  if (brand.length > 0 && !brand.some((t) => candSet.has(t))) return 0;

  let score = dice(wineTokens, candTokens);
  for (const g of tokenize(wine.grape)) if (candSet.has(g)) { score += 0.1; break; }
  for (const c of tokenize(wine.country)) if (candSet.has(c)) { score += 0.1; break; }

  return Math.max(0, Math.min(1, score));
}

// Same wine? The candidate must share a distinctive (producer/brand) token.
// A wine with no distinctive tokens can't be confirmed -> never matches (we flag instead).
export function sharesDistinctiveToken(wine: Wine, candidate: Candidate): boolean {
  const brand = brandTokens(wine);
  if (brand.length === 0) return false;
  const candSet = new Set(tokenize(candidate.name));
  return brand.some((t) => candSet.has(t));
}

// Trust Vivino's own relevance ranking: walk candidates in order and take the first
// one that is confirmably the same wine. "First result; if not the same, the next."
export function pickMatch(
  wine: Wine,
  candidates: Candidate[],
): { candidate: Candidate; score: number } | null {
  for (const candidate of candidates) {
    if (candidate.rating == null) continue;
    if (sharesDistinctiveToken(wine, candidate)) {
      return { candidate, score: scoreCandidate(wine, candidate) };
    }
  }
  return null;
}
