export type Category = "white" | "red" | "sparkling";

export interface Wine {
  id: number;
  category: Category;
  name: string;
  pricePln: number | null;
  grape: string;
  country: string;
  lidlUrl: string;
}

export interface Candidate {
  name: string;
  rating: number | null;
  vivinoUrl: string;
}

export type RatingStatus = "matched" | "flagged";

export interface Rating {
  id: number;
  status: RatingStatus;
  rating: number | null;
  matchName: string;
  vivinoUrl: string;
  confidence: number;
  query: string;
}

export interface Override {
  id: number;
  rating?: number;
  matchName?: string;
  vivinoUrl?: string;
  notes?: string;
}
