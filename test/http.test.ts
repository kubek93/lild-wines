import { test, expect, vi, afterEach } from "vitest";
import { fetchText } from "../src/core/http.js";

afterEach(() => { vi.unstubAllGlobals(); });

test("returns body on 200", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("hello", { status: 200 })));
  expect(await fetchText("http://x")).toBe("hello");
});

test("throws immediately on non-200 without retrying", async () => {
  const f = vi.fn(async () => new Response("", { status: 429 }));
  vi.stubGlobal("fetch", f);
  await expect(fetchText("http://x")).rejects.toThrow(/429/);
  expect(f).toHaveBeenCalledTimes(1); // NOT retried
});

test("retries network exceptions up to 3 times then throws", async () => {
  const f = vi.fn(async () => { throw new Error("ECONNRESET"); });
  vi.stubGlobal("fetch", f);
  await expect(fetchText("http://x")).rejects.toThrow(/ECONNRESET/);
  expect(f).toHaveBeenCalledTimes(3);
});
