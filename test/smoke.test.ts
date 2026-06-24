import { test, expect } from "vitest";
import type { Wine } from "../src/core/types.js";

test("types compile and vitest runs", () => {
  const w: Wine = {
    id: 1, category: "white", name: "x",
    pricePln: 10, grape: "", country: "", lidlUrl: "",
  };
  expect(w.id).toBe(1);
});
