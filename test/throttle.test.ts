import { test, expect } from "vitest";
import { Throttle } from "../src/core/throttle.js";

test("does not sleep when requests succeed", async () => {
  const sleeps: number[] = [];
  const t = new Throttle({ sleep: async (ms) => { sleeps.push(ms); } });
  for (let i = 0; i < 5; i++) await t.run(async () => i);
  expect(sleeps).toEqual([]);
});

test("backs off and retries on 429, escalating the wait", async () => {
  const sleeps: number[] = [];
  const t = new Throttle({ sleep: async (ms) => { sleeps.push(ms); } });
  let calls = 0;
  const result = await t.run(async () => {
    calls++;
    if (calls < 3) throw new Error("HTTP 429 rate limited");
    return "ok";
  });
  expect(result).toBe("ok");
  expect(calls).toBe(3);
  expect(sleeps).toEqual([15_000, 30_000]);
});

test("holds at the max backoff and keeps retrying until it succeeds", async () => {
  const sleeps: number[] = [];
  const t = new Throttle({ sleep: async (ms) => { sleeps.push(ms); } });
  let calls = 0;
  await t.run(async () => {
    calls++;
    if (calls < 6) throw new Error("HTTP 503");
    return "ok";
  });
  expect(sleeps).toEqual([15_000, 30_000, 60_000, 120_000, 120_000]);
});
