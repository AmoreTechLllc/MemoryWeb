import type { Post } from "./api/types";
import { readKeywordFilters } from "./api/keywordFilterSync";
import { firstKeywordMatch } from "./keywordTerms";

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

export function matchedKeywordFilter(post: Post, context: string): KeywordFilter | undefined {
  return firstKeywordMatch(readKeywordFilters() as KeywordFilter[], `${post.text} ${post.cw ?? ""}`, context);
}

/**
 * What the account's filters do to a notification with someone's words (a reply, mention, quote or new post):
 * hide leaves it out, any other action puts it behind a warning named by the filter's group or word.
 */
export function notificationFilterOf(text: string | null | undefined): { hide: boolean; title: string } | null {
  if (!text) return null;
  const match = firstKeywordMatch(readKeywordFilters() as KeywordFilter[], text, NOTIFICATIONS_CONTEXT);
  if (!match) return null;
  return { hide: match.action === "drop", title: match.group.trim() || match.word };
}

/** Whether any filter could leave a notification out, so the bell's count has to be checked against them. */
export function hasNotificationHideFilters(): boolean {
  return (readKeywordFilters() as KeywordFilter[]).some((filter) => !filter.paused && filter.action === "drop" && filter.contexts?.includes(NOTIFICATIONS_CONTEXT));
}
