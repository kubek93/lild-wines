import { test, expect, vi } from "vitest";
import { Throttle } from "../src/core/throttle.js";

test("pauses after perBatch requests", async () => {
  const sleeps: number[] = [];
  const t = new Throttle({ perBatch: 2, batchPauseMs: 120_000, sleep: async (ms) => { sleeps.push(ms); } });
  for (let i = 0; i < 5; i++) await t.run(async () => i);
  // batch pause fires before request #3 and #5 → two 120s sleeps
  expect(sleeps.filter((s) => s === 120_000).length).toBe(2);
});

test("backs off and retries on 429", async () => {
  const sleeps: number[] = [];
  const t = new Throttle({ perBatch: 100, batchPauseMs: 1, sleep: async (ms) => { sleeps.push(ms); } });
  let calls = 0;
  const result = await t.run(async () => {
    calls++;
    if (calls < 3) throw new Error("HTTP 429 rate limited");
    return "ok";
  });
  expect(result).toBe("ok");
  expect(calls).toBe(3);
  expect(sleeps).toContain(15_000);
  expect(sleeps).toContain(30_000);
});
