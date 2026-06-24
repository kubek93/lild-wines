import { test, expect } from "vitest";
import { normalizeName, tokenize } from "../src/vivino/normalize.js";

test("strips volume, percent, vintage, and category noise", () => {
  expect(normalizeName("Rioja Reserva 2019 0,75L 13,5% wytrawne"))
    .toBe("rioja reserva");
});

test("collapses commas and pipes to spaces", () => {
  expect(normalizeName("Primitivo | Puglia, 750ml")).toBe("primitivo puglia");
});

test("tokenize dedupes and drops stopwords", () => {
  expect(tokenize("Wino Primitivo Primitivo wytrawne")).toEqual(["primitivo"]);
});
