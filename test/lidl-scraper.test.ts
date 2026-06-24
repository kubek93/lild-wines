import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseLidlPage } from "../src/lidl/scraper.js";

const html = readFileSync("test/fixtures/lidl-category.html", "utf-8");

test("parses wine cards into structured wines", () => {
  const wines = parseLidlPage(html, "red");
  expect(wines.length).toBeGreaterThan(0);
  const w = wines[0];
  expect(w.category).toBe("red");
  expect(w.name.length).toBeGreaterThan(0);
  expect(w.lidlUrl).toMatch(/^https?:\/\//);
  // price is either a number or null, never NaN
  expect(w.pricePln === null || Number.isFinite(w.pricePln)).toBe(true);
});
