import { test, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  writeWines, readWines, lookupSet, upsertRating, mergeForDisplay,
} from "../src/core/store.js";
import type { Wine, Rating, Override } from "../src/core/types.js";

const wine = (id: number): Wine => ({
  id, category: "red", name: `w${id}`, pricePln: 10, grape: "", country: "", lidlUrl: `u${id}`,
});

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "store-")); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

test("round-trips wines through disk", () => {
  writeWines([wine(1)], dir);
  expect(readWines(dir)).toEqual([wine(1)]);
});

test("lookupSet returns un-rated and flagged wines only", () => {
  const ratings: Rating[] = [
    { id: 1, status: "matched", rating: 3.8, matchName: "x", vivinoUrl: "", confidence: 0.9, query: "" },
    { id: 2, status: "flagged", rating: null, matchName: "", vivinoUrl: "", confidence: 0.1, query: "" },
  ];
  const ids = lookupSet([wine(1), wine(2), wine(3)], ratings).map((w) => w.id);
  expect(ids).toEqual([2, 3]);
});

test("upsertRating replaces existing id", () => {
  const start: Rating[] = [{ id: 1, status: "flagged", rating: null, matchName: "", vivinoUrl: "", confidence: 0, query: "" }];
  const next = upsertRating(start, { id: 1, status: "matched", rating: 4.1, matchName: "m", vivinoUrl: "v", confidence: 0.8, query: "q" });
  expect(next).toHaveLength(1);
  expect(next[0].rating).toBe(4.1);
});

test("overrides win over bot ratings on display merge", () => {
  const ratings: Rating[] = [{ id: 1, status: "flagged", rating: null, matchName: "", vivinoUrl: "", confidence: 0, query: "" }];
  const overrides: Override[] = [{ id: 1, rating: 4.5, vivinoUrl: "manual" }];
  const merged = mergeForDisplay([wine(1)], ratings, overrides);
  expect(merged[0].rating).toBe(4.5);
  expect(merged[0].status).toBe("matched");
  expect(merged[0].vivinoUrl).toBe("manual");
});
