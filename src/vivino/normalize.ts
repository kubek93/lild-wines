const STOPWORDS = new Set(["wino", "wytrawne"]);

export function normalizeName(raw: string): string {
  let s = (raw ?? "").toLowerCase();
  s = s.replace(/\s*[|]\s*/g, " ");
  s = s.replace(/\b0[.,]75\s*l\b/g, " ");
  s = s.replace(/\b\d{3,4}\s*ml\b/g, " ");
  s = s.replace(/\b\d{1,2}(?:[.,]\d)?\s*%/g, " ");
  s = s.replace(/\b(19|20)\d{2}\b/g, " ");
  s = s.replace(/\bwytrawne\b/g, " ");
  s = s.replace(/[,.;:]/g, " ");
  s = s.replace(/\s{2,}/g, " ");
  return s.trim();
}

export function tokenize(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tok of normalizeName(raw).split(/\s+/)) {
    if (!tok || STOPWORDS.has(tok) || seen.has(tok)) continue;
    seen.add(tok);
    out.push(tok);
  }
  return out;
}
