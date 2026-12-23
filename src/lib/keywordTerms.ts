/**
 * Matching for keyword filters, shared by the feed, Activity and the copy the service worker reads: the terms a
 * filter matches (its word, plus related and broader wording by its reach) and how text is compared (case and
 * accents ignored, whole words when asked).
 */

const RELATED_TERMS: Record<string, string[]> = {
  "finale twist": ["ending", "plot reveal", "finale"],
  "season 4": ["fourth season", "s4"],
  gore: ["graphic injury", "blood", "graphic violence"],
  crypto: ["cryptocurrency", "bitcoin", "blockchain", "token"],
  "takeover bid": ["acquisition offer", "buyout bid"],
};
const BROADER_TERMS: Record<string, string[]> = {
  "finale twist": ["spoiler", "season finale", "who dies", "plot twist"],
  "season 4": ["new season", "season finale", "episode spoilers", "who dies"],
  gore: ["violence", "horror", "graphic content"],
  crypto: ["web3", "mining rig", "crypto market", "digital currency"],
  "takeover bid": ["acquisition", "sale of the yard", "ownership change"],
};

export function normalizeKeyword(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();
}

export function relatedKeywordTerms(word: string) {
  return RELATED_TERMS[normalizeKeyword(word)] ?? [];
}

export function broaderKeywordTerms(word: string) {
  return BROADER_TERMS[normalizeKeyword(word)] ?? [];
}

/** What a filter's matching needs, and nothing else of it. */
export type MatchableFilter = {
  word: string;
  reach: number;
  terms?: string[];
  whole: boolean;
  scope: "Text and tags" | "Tags only";
  paused: boolean;
  contexts?: string[];
  expires: string;
  createdAt?: number;
  expiresAt?: number;
};

/** Every term a filter matches: its word, then related wording (reach 1) and broader meaning (reach 2). */
export function matchTermsOf(filter: MatchableFilter): string[] {
  const terms = [filter.word, ...(filter.reach > 0 ? filter.terms ?? relatedKeywordTerms(filter.word) : []), ...(filter.reach > 1 ? broaderKeywordTerms(filter.word) : [])];
  return [...new Set(terms.map((term) => term.trim()).filter(Boolean))];
}

/** When a filter stops applying, in ms, or null when it doesn't end. */
export function filterEndsAt(filter: MatchableFilter): number | null {
  if (typeof filter.expiresAt === "number") return filter.expiresAt;
  const days = Number.parseInt(filter.expires, 10);
  return filter.createdAt && Number.isFinite(days) ? filter.createdAt + days * 86_400_000 : null;
}

export function matchesKeywordText(text: string, word: string, whole: boolean) {
  const source = normalizeKeyword(text);
  const term = normalizeKeyword(word).trim();
  if (!term) return false;
  if (!whole) return source.includes(term);
  return new RegExp(`(^|[^\\p{L}\\p{N}_])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}_])`, "u").test(source);
}

/** The first filter that applies in this place and matches the text (its hashtags only, for a tags-only filter). */
export function firstKeywordMatch<T extends MatchableFilter>(filters: readonly T[], text: string, context: string, now = Date.now()): T | undefined {
  const tags = (text.match(/#[\p{L}\p{N}_]+/gu) ?? []).join(" ");
  return filters.find((filter) => {
    if (filter.paused || !filter.contexts?.includes(context)) return false;
    const ends = filterEndsAt(filter);
    if (ends !== null && now >= ends) return false;
    const target = filter.scope === "Tags only" ? tags : text;
    return matchTermsOf(filter).some((term) => matchesKeywordText(target, term, filter.whole));
  });
}
