import type { Post, PostModeration } from "./api/types";
import { matchedKeywordFilter } from "./keywordFilters";
import { allLinks } from "./textLinks";

/** What a feed's tile and its preview show of the feed: the hashtags several people use in it, and a few of its posts. */
export type FeedPreview = { tags: { tag: string; posts: number }[]; posts: Post[] };

const MOST_TAGS = 4;
const MOST_POSTS = 4;
const SHORTEST = 12;

const plain = (moderation?: PostModeration) => !moderation || moderation.action === "none" || moderation.action === "inform";

/**
 * Only posts with nothing to open first: a preview comes by itself, so a warning, a sensitive mark, a label, a
 * spoiler or any of the reader's keyword filters leaves the post to the feed's own page, where it has its cover.
 */
function showable(post: Post, context: string) {
  return post.text.trim().length >= SHORTEST && !post.cw && !post.sensitive && !post.text.includes("||")
    && plain(post.moderation) && plain(post.authorModeration) && !matchedKeywordFilter(post, context);
}

/** Null when the feed has nothing to show ahead of being opened. */
export function feedPreviewOf(all: Post[], context: string): FeedPreview | null {
  const posts = all.filter((post) => showable(post, context));
  const used = new Map<string, { tag: string; posts: number; people: Set<string> }>();
  for (const post of posts) {
    const inPost = new Map(allLinks(post.text, post.live?.textLinks).filter(({ type }) => type === "tag").reverse().map(({ value }) => [value.toLowerCase(), value]));
    for (const [key, tag] of inPost) {
      const entry = used.get(key) ?? { tag, posts: 0, people: new Set() };
      entry.posts += 1;
      entry.people.add(post.author.handle);
      used.set(key, entry);
    }
  }
  // One account repeating its own hashtag is no trend.
  const tags = [...used.values()].filter(({ people }) => people.size > 1).sort((a, b) => b.people.size - a.people.size || b.posts - a.posts)
    .slice(0, MOST_TAGS).map(({ tag, posts: count }) => ({ tag, posts: count }));
  const people = new Set<string>();
  const shown = posts.filter(({ author }) => !people.has(author.handle) && Boolean(people.add(author.handle))).slice(0, MOST_POSTS);
  return shown.length ? { tags, posts: shown } : null;
}

/** The steps a tile goes through: the feed's own picture, its hashtags when it has any, then its posts. */
export type PreviewStep = "cover" | "tags" | Post;
export const previewSteps = (preview: FeedPreview): PreviewStep[] => ["cover", ...(preview.tags.length ? ["tags" as const] : []), ...preview.posts];

/** What the full-screen preview goes through: what the feed is about, when it says so or has hashtags, then its posts. */
export const viewerFrames = (preview: FeedPreview, description: string | null | undefined): ("about" | Post)[] =>
  [...(preview.tags.length || description?.trim() ? ["about" as const] : []), ...preview.posts];
