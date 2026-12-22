import type { Post } from "./api/types";
import { readKeywordFilters } from "./api/keywordFilterSync";

export type KeywordFilterAction = "drop" | "warn" | "dim" | "blur" | "tag";
export type KeywordFilter = {
  id: string;
  word: string;
  group: string;
  action: KeywordFilterAction;
  reach: number;
  terms?: string[];
  scope: "Text and tags" | "Tags only";
  expires: string;
  paused: boolean;
  whole: boolean;
  contexts: string[];
  createdAt?: number;
  /** When the Pod ends the filter, in ms. */
  expiresAt?: number;
};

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

export function relatedKeywordTerms(word: string) {
  return RELATED_TERMS[normalize(word)] ?? [];
}

export function broaderKeywordTerms(word: string) {
  return BROADER_TERMS[normalize(word)] ?? [];
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();
}

function matchesText(text: string, word: string, whole: boolean) {
  const source = normalize(text);
  const term = normalize(word).trim();
  if (!term) return false;
  if (!whole) return source.includes(term);
  return new RegExp(`(^|[^\\p{L}\\p{N}_])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}_])`, "u").test(source);
}

export function matchedKeywordFilter(post: Post, context: string): KeywordFilter | undefined {
  const filters = readKeywordFilters() as KeywordFilter[];
  const text = `${post.text} ${post.cw ?? ""}`;
  const tags = (post.text.match(/#[\p{L}\p{N}_]+/gu) ?? []).join(" ");
  return filters.find((filter) => {
    if (filter.paused || !filter.contexts?.includes(context)) return false;
    if (typeof filter.expiresAt === "number" && Date.now() >= filter.expiresAt) return false;
    const expiryDays = Number.parseInt(filter.expires, 10);
    if (filter.expiresAt === undefined && filter.createdAt && Number.isFinite(expiryDays) && Date.now() - filter.createdAt >= expiryDays * 86_400_000) return false;
    const target = filter.scope === "Tags only" ? tags : text;
    const terms = [filter.word, ...(filter.reach > 0 ? filter.terms ?? relatedKeywordTerms(filter.word) : []), ...(filter.reach > 1 ? broaderKeywordTerms(filter.word) : [])];
    return terms.some((term) => matchesText(target, term, filter.whole));
  });
}
