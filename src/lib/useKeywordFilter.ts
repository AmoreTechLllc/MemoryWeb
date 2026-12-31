import type { ContentSafetyFields, Post } from "./api/types";
import { useKeywordFiltersVersion } from "./api/keywordFilterSync";
import { matchedKeywordFilter, type KeywordFilter } from "./keywordFilters";
import { moderationView } from "./moderationView";

type Filtered = ContentSafetyFields & { live?: { uri: string }; id?: string; text: string; cw?: string; linkCard?: Post["linkCard"] };

/**
 * The keyword filter over a post or reply that is on screen: the device's own (private filters are only known
 * here), else the warn or blur filter Memory matched. `given` is one the list has matched already.
 */
export function useKeywordFilter(post: Filtered, context: string, given?: KeywordFilter): KeywordFilter | undefined {
  // Matched again when the filters change or arrive.
  useKeywordFiltersVersion();
  const own = given ?? matchedKeywordFilter(post, context);
  if (own) return own;
  const { keyword } = moderationView(post);
  return keyword
    ? { id: "memory", word: keyword.title ?? "Keyword filter", group: "", action: keyword.action, reach: 0, scope: "Text and tags", expires: "Never", paused: false, whole: true, contexts: [context] }
    : undefined;
}

/**
 * Whether the filter puts the whole post behind a warning. A hide filter does too where the post is shown at all:
 * lists leave it out before this, so it is one the reader saved or opened, and it is never shown as if unfiltered.
 */
export const coversPost = (filter: KeywordFilter | undefined) => filter?.action === "warn" || filter?.action === "drop";
