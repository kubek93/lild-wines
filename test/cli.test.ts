import { test, expect } from "vitest";
import { runMatch } from "../src/cli.js";
import { Throttle } from "../src/core/throttle.js";
import type { Wine, Rating, Candidate } from "../src/core/types.js";

const wines: Wine[] = [{
  id: 1, category: "red", name: "Rioja Reserva", pricePln: 30,
  grape: "Tempranillo", country: "Hiszpania", lidlUrl: "u1",
}];

test("runMatch produces a rating per looked-up wine and persists via callback", async () => {
  const saved: Rating[][] = [];
  const search = async (): Promise<Candidate[]> => [
    { name: "Rioja Reserva", rating: 3.9, vivinoUrl: "https://www.vivino.com/w/1" },
  ];
  const out = await runMatch({
    wines,
    ratings: [],
    throttle: new Throttle({ perBatch: 100, batchPauseMs: 0, sleep: async () => {} }),
    search,
    onProgress: (r) => saved.push(r),
  });
  expect(out).toHaveLength(1);
  expect(out[0].status).toBe("matched");
  expect(saved.length).toBe(1); // persisted after the wine
});
