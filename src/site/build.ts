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
