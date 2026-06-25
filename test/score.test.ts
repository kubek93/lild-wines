import { test, expect } from "vitest";
import { scoreCandidate, pickMatch, CONFIDENCE_THRESHOLD } from "../src/vivino/score.js";
import type { Wine } from "../src/core/types.js";

const wine: Wine = {
  id: 1, category: "red", name: "Rioja Reserva 0,75L",
  pricePln: 30, grape: "Tempranillo", country: "Hiszpania", lidlUrl: "",
};

test("exact-ish name scores high; unrelated scores low", () => {
  expect(scoreCandidate(wine, { name: "Rioja Reserva", rating: 3.8, vivinoUrl: "" }))
    .toBeGreaterThan(CONFIDENCE_THRESHOLD);
  expect(scoreCandidate(wine, { name: "Chianti Classico", rating: 3.5, vivinoUrl: "" }))
    .toBeLessThan(CONFIDENCE_THRESHOLD);
});

const haraszthy: Wine = {
  id: 157, category: "white", name: "Sauvignon Blanc, Haraszthy",
  pricePln: 38, grape: "Sauvignon Blanc", country: "Węgry", lidlUrl: "",
};

test("rejects a same-varietal wine from a different producer", () => {
  // "haraszthy" is the distinctive token; "sauvignon blanc" alone must not carry the match
  expect(scoreCandidate(haraszthy, { name: "Illumination Sauvignon Blanc 2024", rating: 4.3, vivinoUrl: "" }))
    .toBeLessThan(CONFIDENCE_THRESHOLD);
});

test("accepts the candidate that shares the distinctive producer token", () => {
  expect(scoreCandidate(haraszthy, { name: "Haraszthy Sauvignon Blanc", rating: 3.6, vivinoUrl: "" }))
    .toBeGreaterThan(CONFIDENCE_THRESHOLD);
});

test("pickMatch ignores candidates without a rating", () => {
  const r = pickMatch(wine, [
    { name: "Rioja Reserva", rating: null, vivinoUrl: "a" },
    { name: "Rioja Reserva", rating: 3.8, vivinoUrl: "b" },
  ]);
  expect(r?.candidate.vivinoUrl).toBe("b");
});

test("pickMatch takes the first same-wine candidate in order, skipping lookalikes", () => {
  const r = pickMatch(wine, [
    { name: "Chianti Classico", rating: 4.5, vivinoUrl: "wrong" }, // shares no brand token
    { name: "Rioja Reserva", rating: 3.8, vivinoUrl: "right" },
  ]);
  expect(r?.candidate.vivinoUrl).toBe("right");
});

test("pickMatch returns null when no candidate shares a distinctive token", () => {
  expect(pickMatch(wine, [{ name: "Chianti Classico", rating: 4.2, vivinoUrl: "" }])).toBeNull();
});
