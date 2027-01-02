import type { Post } from "../../lib/api/types";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import { asChecked } from "../../lib/mediaChecks";
import { blursAuthor, moderationView, spoilerRuns } from "../../lib/moderationView";

const DAY_MS = 86_400_000;
const LIMIT = 5;

/**
 * True when the post carries a warning, inline spoiler, veil or filter of any kind. Today's small cards and the carousel have no room for the
 * covers PostCard draws, so such a post is left to the feed below, which shows it behind its warning.
 */
export function needsCover(given: Post) {
  const post = asChecked(given);
  // Nobody has looked into its pictures yet.
  if (post.mediaCheck !== undefined || post.cw || post.sensitive || spoilerRuns(post.text) || blursAuthor(post)) return true;
  const view = moderationView(post);
  if (view.cover || view.media || view.keyword || view.locked) return true;
  const filter = matchedKeywordFilter(post, "Home feed");
  return filter !== undefined && filter.action !== "tag";
}

/** What the Today row shows: live posts from the last 24 hours (sample posts carry no date), in feed order. */
export function todayPosts(posts: Post[], now = Date.now()): Post[] {
  return posts
    .filter((post) => {
      if (post.live) {
        const age = now - Date.parse(post.live.createdAt ?? "");
        if (!(age < DAY_MS)) return false;
      }
      return Boolean(post.text || post.images?.length) && !needsCover(post);
    })
    .slice(0, LIMIT);
}
