import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { matchWine } from "../src/vivino/matcher.js";
import { parseCandidates } from "../src/vivino/client.js";
import { Throttle } from "../src/core/throttle.js";
import type { Wine, Candidate } from "../src/core/types.js";

const wine: Wine = {
  id: 1, category: "red", name: "Rioja Reserva 0,75L",
  pricePln: 30, grape: "Tempranillo", country: "Hiszpania", lidlUrl: "",
};
const throttle = new Throttle({ sleep: async () => {} });

test("returns matched rating when a candidate clears the threshold", async () => {
  const search = async (): Promise<Candidate[]> => [
    { name: "Rioja Reserva", rating: 3.9, vivinoUrl: "https://www.vivino.com/w/1" },
  ];
  const r = await matchWine(wine, { throttle, search });
  expect(r.status).toBe("matched");
  expect(r.rating).toBe(3.9);
  expect(r.confidence).toBeGreaterThan(0.5);
});

test("flags when no candidate clears the threshold", async () => {
  const search = async (): Promise<Candidate[]> => [
    { name: "Completely Unrelated Wine", rating: 4.2, vivinoUrl: "https://www.vivino.com/w/2" },
  ];
  const r = await matchWine(wine, { throttle, search });
  expect(r.status).toBe("flagged");
  expect(r.rating).toBeNull();
  expect(r.matchName).toBe("");
  expect(r.vivinoUrl).toBe("");
});

test("real Vivino results: picks the same-producer wine, not the higher-rated lookalike", async () => {
  // fixture captured from vivino.com/search/wines?q=Sauvignon Blanc Haraszthy
  const candidates = parseCandidates(
    readFileSync("test/fixtures/vivino-search-haraszthy.html", "utf-8"),
  );
  const haraszthy: Wine = {
    id: 157, category: "white", name: "Sauvignon Blanc, Haraszthy",
    pricePln: 38, grape: "Sauvignon Blanc", country: "Węgry", lidlUrl: "",
  };
  const r = await matchWine(haraszthy, { throttle, search: async () => candidates });
  expect(r.status).toBe("matched");
  expect(r.matchName).toMatch(/haraszthy/i);          // not "Illumination Sauvignon Blanc"
  expect(r.vivinoUrl).toContain("/w/4296139");
  expect(r.vivinoUrl).not.toContain("?");             // generic wine page, no vintage
  expect(r.rating).toBe(3);                           // wine-level aggregate
});

test("a search that throws on one variant does not abort the match", async () => {
  let calls = 0;
  const search = async (): Promise<Candidate[]> => {
    calls++;
    if (calls === 1) throw new Error("network blip on first variant");
    return [{ name: "Rioja Reserva", rating: 3.9, vivinoUrl: "https://www.vivino.com/en/x/w/9" }];
  };
  const r = await matchWine(wine, { throttle, search });
  expect(calls).toBeGreaterThan(1);          // it tried a second variant
  expect(r.status).toBe("matched");          // and succeeded despite the first throw
  expect(r.rating).toBe(3.9);
});
