import * as cheerio from "cheerio";
import { fetchText } from "../core/http.js";
import type { Candidate } from "../core/types.js";

export const SEARCH_URL = "https://www.vivino.com/search/wines?q=";

// The search page embeds the result set as JSON in a data-ssr-props attribute.
// Each wine carries wine_ratings_average — the aggregate (all-vintage) rating,
// i.e. the number shown on the /w/ page — which is what we want, not the per-vintage one.
function extractWineAggregates($: cheerio.CheerioAPI): Map<number, number> {
  const map = new Map<number, number>();
  $("[data-ssr-props]").each((_, el) => {
    const raw = $(el).attr("data-ssr-props");
    if (!raw || !raw.includes("initialExploreResults")) return;
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    const matches = (data as { initialExploreResults?: { matches?: unknown[] } })
      ?.initialExploreResults?.matches;
    if (!Array.isArray(matches)) return;
    for (const m of matches) {
      const vintage = (m as {
        vintage?: { wine?: { id?: unknown }; statistics?: { wine_ratings_average?: unknown } };
      })?.vintage;
      const id = vintage?.wine?.id;
      const avg = vintage?.statistics?.wine_ratings_average;
      if (typeof id === "number" && typeof avg === "number" && avg > 0) map.set(id, avg);
    }
  });
  return map;
}

function wineId(url: string): number | null {
  const m = url.match(/\/w\/(\d+)/);
  return m ? Number(m[1]) : null;
}

export function parseCandidates(html: string): Candidate[] {
  const $ = cheerio.load(html);
  const aggregates = extractWineAggregates($);
  const out: Candidate[] = [];
  const seen = new Set<string>();
  $('[data-testid="wineCard"]').each((_, el) => {
    const card = $(el);
    // strip the query string: we want the generic /w/ wine page (aggregate rating), not a vintage
    let href = (card.find('[data-testid="vintagePageLink"]').first().attr("href") ?? "").split("?")[0];
    if (!href.includes("/w/")) return;
    if (href.startsWith("/")) href = "https://www.vivino.com" + href;
    if (seen.has(href)) return;
    seen.add(href);

    const name = (
      card.find("[aria-label]").first().attr("aria-label") ??
      card.find("img[alt]").first().attr("alt") ??
      ""
    ).replace(/\s+/g, " ").trim();

    const id = wineId(href);
    const rating = id != null ? aggregates.get(id) ?? null : null;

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
