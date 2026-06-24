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
