import type { ExploreTrend } from "./api/explore";
import type { LinkCard, Post, PostModeration } from "./api/types";
import { matchedKeywordFilter } from "./keywordFilters";
import { allLinks } from "./textLinks";

/** Something people in a feed talk about: a hashtag, or a topic that trends across the networks and comes up in the feed. */
export type FeedTopic = { name: string; /** False for a topic nobody has to write with a #. */ hashtag: boolean; posts: number };
/** follow: by someone the reader follows. popular: liked, reposted or answered well above nothing. recent: neither is known of it. */
export type PreviewPost = { post: Post; why: "follow" | "popular" | "recent" };
/** What a feed's tile and its preview show of the feed. `topicPicture` is from a post about the first topic. */
export type FeedPreview = { topics: FeedTopic[]; topicPicture?: string; posts: PreviewPost[] };

const MOST_TOPICS = 4;
const MOST_POSTS = 5;
const SHORTEST = 12;
/** Likes, reposts and replies from which a post counts as popular. */
const POPULAR_FROM = 10;
/** A post's response weighs half as much after this long, so what is popular now goes before what was. */
const HALF_LIFE_MS = 24 * 3_600_000;

const plain = (moderation?: PostModeration) => !moderation || moderation.action === "none" || moderation.action === "inform";

/**
 * Only posts with nothing to open first: a preview comes by itself, so a warning, a sensitive mark, a label, a
 * spoiler or any of the reader's keyword filters leaves the post to the feed's own page, where it has its cover.
 */
function showable(post: Post, context: string) {
  return post.text.trim().length >= SHORTEST && !post.cw && !post.sensitive && !post.text.includes("||")
    && plain(post.moderation) && plain(post.authorModeration) && !matchedKeywordFilter(post, context);
}

/** A repost passes the post on to more people than a like, so it counts twice. */
const response = (post: Post) => (post.live?.likes ?? 0) + 2 * (post.live?.reposts ?? 0) + post.replies;

function standing(post: Post, now: number) {
  const posted = Date.parse(post.live?.createdAt ?? "");
  const age = Number.isNaN(posted) ? 2 * HALF_LIFE_MS : Math.max(0, now - posted);
  return (1 + response(post)) * 0.5 ** (age / HALF_LIFE_MS);
}

/** The still picture a post brings: its photo, its video's poster, or its link's. */
export const pictureOf = (post: Pick<Post, "images" | "linkCard">) => post.images?.[0]?.still ?? post.images?.[0]?.src ?? post.linkCard?.image;

/** Whether a linked page passes the reader's filters now: its own words were not judged with the post that links to it. */
export const pageShowable = (linkCard: LinkCard, context: string) => !matchedKeywordFilter({ text: "", linkCard }, context);

const topicKey = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Whether the words are in the text as whole words. */
function mentions(text: string, words: string) {
  const pattern = words.trim().split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "iu").test(text);
}

function topicsOf(posts: Post[], trends: ExploreTrend[]) {
  const found = new Map<string, FeedTopic & { people: Set<string>; trending: boolean; from: Post[] }>();
  const note = (name: string, hashtag: boolean, trending: boolean, post: Post) => {
    const key = topicKey(name);
    if (!key) return;
    const entry = found.get(key) ?? { name, hashtag, posts: 0, people: new Set(), trending: false, from: [] };
    if (!entry.from.includes(post)) {
      entry.posts += 1;
      entry.from.push(post);
    }
    entry.people.add(post.author.handle);
    entry.trending ||= trending;
    found.set(key, entry);
  };
  const known = trends.filter(({ name }) => name.trim().length > 2);
  for (const post of posts) {
    for (const { type, value } of allLinks(post.text, post.live?.textLinks)) if (type === "tag") note(value, true, false, post);
    for (const trend of known) if (mentions(post.text, trend.name.replace(/^#/, ""))) note(trend.tag ?? trend.name, trend.tag !== null, true, post);
  }
  // One account repeating its own hashtag is no trend; a topic that trends across the networks is one already.
  return [...found.values()].filter(({ people, trending }) => trending || people.size > 1)
    .sort((a, b) => b.people.size - a.people.size || Number(b.trending) - Number(a.trending) || b.posts - a.posts).slice(0, MOST_TOPICS);
}

/** Null when the feed has nothing to show ahead of being opened. `all` are its newest posts, in the feed's order. */
export function feedPreviewOf(all: Post[], trends: ExploreTrend[], context: string, now = Date.now()): FeedPreview | null {
  const seen = new Set<string>();
  const posts = all.filter((post) => !seen.has(post.id) && Boolean(seen.add(post.id)) && showable(post, context));
  if (!posts.length) return null;

  // Best first; those nothing is known of keep the feed's order.
  const ranked = [...posts].sort((a, b) => standing(b, now) - standing(a, now));
  const best = posts.some((post) => response(post) > 0) ? ranked : posts;
  const people = new Set<string>();
  const take = (from: Post[], most: number) => {
    const taken: Post[] = [];
    for (const post of from) {
      if (taken.length === most) break;
      if (people.has(post.author.handle)) continue;
      people.add(post.author.handle);
      taken.push(post);
    }
    return taken;
  };
  // By people the reader follows: the newest, and the one that stands out most.
  const byFollowed = best.filter((post) => post.live?.byFollowed);
  const newest = [...byFollowed].sort((a, b) => (b.live?.createdAt ?? "").localeCompare(a.live?.createdAt ?? ""));
  const followed = [...take(newest, 1), ...take(byFollowed, 1)].map((post): PreviewPost => ({ post, why: "follow" }));
  const others = take(best, MOST_POSTS - followed.length)
    .map((post): PreviewPost => ({ post, why: post.live?.byFollowed ? "follow" : response(post) >= POPULAR_FROM ? "popular" : "recent" }));
  // They take turns, someone the reader follows first.
  const shown = Array.from({ length: Math.max(followed.length, others.length) }, (_, index) => [followed[index], others[index]]).flat()
    .filter((entry): entry is PreviewPost => entry !== undefined);

  const topics = topicsOf(posts, trends);
  return {
    topics: topics.map(({ name, hashtag, posts: count }) => ({ name, hashtag, posts: count })),
    topicPicture: topics[0]?.from.map(pictureOf).find(Boolean),
    posts: shown,
  };
}

/** The steps a tile goes through: the feed's own picture, its topics when it has any, then its posts. */
export type PreviewStep = "cover" | "topics" | PreviewPost;
export const previewSteps = (preview: FeedPreview): PreviewStep[] => ["cover", ...(preview.topics.length ? ["topics" as const] : []), ...preview.posts];

/** What the full-screen preview goes through: what the feed is about, when it says so or has topics, then its posts. */
export const viewerFrames = (preview: FeedPreview, description: string | null | undefined): ("about" | PreviewPost)[] =>
  [...(preview.topics.length || description?.trim() ? ["about" as const] : []), ...preview.posts];
