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
    const baseParts = base.split(/\s+/).filter(Boolean);
    if (baseParts.length >= 2) variants.push([...baseParts.slice(1), baseParts[0]].join(" "));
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
