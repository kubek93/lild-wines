import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseCandidates, searchVivino } from "../src/vivino/client.js";

const html = readFileSync("test/fixtures/vivino-search.html", "utf-8");

test("parses search cards into named, rated candidates with /w/ urls", () => {
  const cands = parseCandidates(html);
  expect(cands.length).toBeGreaterThan(0);
  for (const c of cands) {
    expect(c.vivinoUrl.startsWith("https://www.vivino.com/")).toBe(true);
    expect(c.vivinoUrl).toContain("/w/");
    expect(c.name.length).toBeGreaterThan(0);
    expect(c.rating === null || (c.rating > 0 && c.rating <= 5)).toBe(true);
  }
  // the fixture contains at least one rated candidate
  expect(cands.some((c) => c.rating !== null)).toBe(true);
});

test("urls are the generic /w/ wine page with no query string (vintage-agnostic)", () => {
  const cands = parseCandidates(html);
  for (const c of cands) {
    expect(c.vivinoUrl).toContain("/w/");
    expect(c.vivinoUrl).not.toContain("?");
  }
});

test("searchVivino uses the injected fetcher", async () => {
  const cands = await searchVivino("rioja", async () => html);
  expect(cands.length).toBeGreaterThan(0);
});
