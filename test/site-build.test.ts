import { test, expect } from "vitest";
import { buildSiteData, buildReviewHtml } from "../src/site/build.js";
import type { DisplayWine } from "../src/core/store.js";

const matched: DisplayWine = {
  id: 1, category: "red", name: "Rioja Reserva", pricePln: 29.99,
  grape: "Tempranillo", country: "Hiszpania", lidlUrl: "https://lidl/x",
  rating: 3.9, matchName: "Rioja Reserva", vivinoUrl: "https://vivino/w/1", status: "matched",
};
const flagged: DisplayWine = {
  ...matched, id: 2, name: "Mystery Wine", rating: null, vivinoUrl: "", status: "flagged",
};

test("buildSiteData emits display fields with labels and formatted strings", () => {
  const data = JSON.parse(buildSiteData([matched]));
  expect(data[0].categoryLabel).toBe("Czerwone");
  expect(data[0].priceStr).toBe("29.99");
  expect(data[0].ratingStr).toBe("3.9");
});

test("buildSiteData represents flagged wines with null rating", () => {
  const data = JSON.parse(buildSiteData([flagged]));
  expect(data[0].rating).toBeNull();
  expect(data[0].status).toBe("flagged");
});

test("buildSiteData maps all three category labels", () => {
  const mk = (category: "white" | "red" | "sparkling") => ({ ...matched, category });
  const data = JSON.parse(buildSiteData([mk("white"), mk("red"), mk("sparkling")]));
  expect(data.map((w: { categoryLabel: string }) => w.categoryLabel)).toEqual(["Białe", "Czerwone", "Musujące"]);
});

test("buildReviewHtml lists flagged wines with search links", () => {
  const html = buildReviewHtml([flagged]);
  expect(html).toContain("Mystery Wine");
  expect(html).toContain("vivino.com/search");
});
