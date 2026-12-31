import type { Post } from "./api/types";
import { readKeywordFilters } from "./api/keywordFilterSync";
import { firstKeywordMatch } from "./keywordTerms";
import { isReported } from "./report";

export { broaderKeywordTerms, relatedKeywordTerms } from "./keywordTerms";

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

/** The place a filter must name to apply to Activity, the bell's count and pushes. */
export const NOTIFICATIONS_CONTEXT = "Notifications";

/** From the action that shows least of a post to the one that shows most. */
const STRONGEST_FIRST: KeywordFilterAction[] = ["drop", "warn", "blur", "dim", "tag"];

/**
 * The filter that decides, when several match: the one that shows least, wherever each stands in the list. A post
 * one filter hides is never let through behind the warning of another (Memory's own matcher does the same).
 */
export function strongestKeywordMatch(filters: readonly KeywordFilter[], text: string, context: string): KeywordFilter | undefined {
  for (const action of STRONGEST_FIRST) {
    const match = firstKeywordMatch(filters.filter((filter) => filter.action === action), text, context);
    if (match) return match;
  }
  return undefined;
}

/** `live` or `id`: the address of the post, reply or story, for what the person reported. */
type Filterable = { text: string; cw?: string; linkCard?: Post["linkCard"]; live?: { uri: string }; id?: string };

/** Covers what the person reported, everywhere a filter that warns would. */
const REPORTED: KeywordFilter = { id: "reported", word: "", group: "", action: "warn", reach: 0, scope: "Text and tags", expires: "Never", paused: false, whole: true, contexts: [] };
export const isReportCover = (filter: KeywordFilter) => filter.id === REPORTED.id;

/** A post or reply's words, as Memory matches them: its text, its warning, and an article's title and summary. */
export function matchedKeywordFilter(post: Filterable, context: string): KeywordFilter | undefined {
  const words = [post.text, post.cw, post.linkCard?.title, post.linkCard?.description].filter(Boolean).join("\n");
  const match = strongestKeywordMatch(readKeywordFilters() as KeywordFilter[], words, context);
  return match?.action !== "drop" && isReported(post.live?.uri ?? post.id) ? REPORTED : match;
}

/** Whether a list in this place leaves the post out altogether, rather than showing it behind a warning. */
export function dropsPost(post: Filterable, context: string): boolean {
  return matchedKeywordFilter(post, context)?.action === "drop";
}

/**
 * What the account's filters do to a notification with someone's words (a reply, mention, quote or new post):
 * hide leaves it out, any other action puts it behind a warning named by the filter's group or word.
 */
export function notificationFilterOf(text: string | null | undefined): { hide: boolean; title: string } | null {
  if (!text) return null;
  const match = strongestKeywordMatch(readKeywordFilters() as KeywordFilter[], text, NOTIFICATIONS_CONTEXT);
  if (!match) return null;
  return { hide: match.action === "drop", title: match.group.trim() || match.word };
}

/** Whether any filter could leave a notification out, so the bell's count has to be checked against them. */
export function hasNotificationHideFilters(): boolean {
  return (readKeywordFilters() as KeywordFilter[]).some((filter) => !filter.paused && filter.action === "drop" && filter.contexts?.includes(NOTIFICATIONS_CONTEXT));
}
