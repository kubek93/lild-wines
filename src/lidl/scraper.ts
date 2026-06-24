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
  const m = text.match(/(\d[\d\s ]*[.,]\d{2})\s*zł/);
  if (!m) return null;
  const n = Number(m[1].replace(/[\s ]/g, "").replace(",", "."));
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
      if (p > 1) await sleep(PAGE_DELAY_MS);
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
    }
  }
  return wines;
}
