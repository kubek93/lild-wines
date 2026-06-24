import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Wine, Rating, Override, RatingStatus } from "./types.js";

export interface DisplayWine extends Wine {
  rating: number | null;
  matchName: string;
  vivinoUrl: string;
  status: RatingStatus;
}

function readJson<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf-8")) as T;
}

function writeJson(path: string, data: unknown): void {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n", "utf-8");
}

export function readWines(dir = "data"): Wine[] { return readJson(join(dir, "wines.json"), []); }
export function writeWines(w: Wine[], dir = "data"): void { writeJson(join(dir, "wines.json"), w); }
export function readRatings(dir = "data"): Rating[] { return readJson(join(dir, "ratings.json"), []); }
export function writeRatings(r: Rating[], dir = "data"): void { writeJson(join(dir, "ratings.json"), r); }
export function readOverrides(dir = "data"): Override[] { return readJson(join(dir, "overrides.json"), []); }

export function lookupSet(wines: Wine[], ratings: Rating[]): Wine[] {
  const byId = new Map(ratings.map((r) => [r.id, r]));
  return wines.filter((w) => {
    const r = byId.get(w.id);
    return !r || r.status === "flagged";
  });
}

export function upsertRating(ratings: Rating[], rating: Rating): Rating[] {
  const out = ratings.filter((r) => r.id !== rating.id);
  out.push(rating);
  return out;
}

export function mergeForDisplay(
  wines: Wine[],
  ratings: Rating[],
  overrides: Override[],
): DisplayWine[] {
  const ratingById = new Map(ratings.map((r) => [r.id, r]));
  const overrideById = new Map(overrides.map((o) => [o.id, o]));
  return wines.map((w) => {
    const r = ratingById.get(w.id);
    const o = overrideById.get(w.id);
    let rating = r?.rating ?? null;
    let matchName = r?.matchName ?? "";
    let vivinoUrl = r?.vivinoUrl ?? "";
    let status: RatingStatus = r?.status ?? "flagged";
    if (o) {
      if (o.rating != null) { rating = o.rating; status = "matched"; }
      if (o.matchName) matchName = o.matchName;
      if (o.vivinoUrl) vivinoUrl = o.vivinoUrl;
    }
    return { ...w, rating, matchName, vivinoUrl, status };
  });
}
