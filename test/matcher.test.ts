import { test, expect } from "vitest";
import { matchWine } from "../src/vivino/matcher.js";
import { Throttle } from "../src/core/throttle.js";
import type { Wine, Candidate } from "../src/core/types.js";

const wine: Wine = {
  id: 1, category: "red", name: "Rioja Reserva 0,75L",
  pricePln: 30, grape: "Tempranillo", country: "Hiszpania", lidlUrl: "",
};
const throttle = new Throttle({ perBatch: 100, batchPauseMs: 0, sleep: async () => {} });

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
