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
  expect(wines[0].pricePln).toBe(49.99);
});

test("extracts grape and country from product cards", () => {
  const wines = parseLidlPage(html, "red");
  // most cards carry a grape and country attribute link
  expect(wines.filter((w) => w.grape).length).toBeGreaterThan(wines.length / 2);
  expect(wines.filter((w) => w.country).length).toBeGreaterThan(wines.length / 2);
  // the first card has known values
  expect(wines[0].grape).toBe("Saperavi");
  expect(wines[0].country).toBe("Gruzja");
});
