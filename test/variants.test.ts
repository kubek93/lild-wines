import { test, expect } from "vitest";
import { queryVariants } from "../src/vivino/variants.js";

test("base name first, then comma-reorder, then grape, then country", () => {
  const v = queryVariants({
    name: "Rioja, Tempranillo 0,75L",
    grape: "Tempranillo",
    country: "Hiszpania",
  });
  expect(v[0]).toBe("rioja tempranillo");
  expect(v).toContain("tempranillo rioja");
  expect(v).toContain("rioja tempranillo hiszpania");
  expect(v.length).toBeLessThanOrEqual(4);
});

test("skips generic grape and dedupes", () => {
  const v = queryVariants({ name: "Primitivo Puglia", grape: "wieloszczepowe", country: "" });
  expect(v).toEqual(["primitivo puglia"]);
});

test("comma-reorder rotates all tokens, not just the first two", () => {
  const v = queryVariants({ name: "Marqués de Cáceres, Rioja Reserva", grape: "", country: "" });
  expect(v).toContain("de cáceres rioja reserva marqués");
});
