import { test, expect } from "vitest";
import { scoreCandidate, bestMatch, CONFIDENCE_THRESHOLD } from "../src/vivino/score.js";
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

test("bestMatch ignores candidates without a rating", () => {
  const r = bestMatch(wine, [
    { name: "Rioja Reserva", rating: null, vivinoUrl: "a" },
    { name: "Rioja Reserva", rating: 3.8, vivinoUrl: "b" },
  ]);
  expect(r?.candidate.vivinoUrl).toBe("b");
});

test("bestMatch returns null when no rated candidates", () => {
  expect(bestMatch(wine, [{ name: "x", rating: null, vivinoUrl: "" }])).toBeNull();
});
