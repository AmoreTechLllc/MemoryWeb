import type { ExploreTrend } from "./api/explore";
import type { LinkCard, Post, PostModeration } from "./api/types";
import { matchedKeywordFilter } from "./keywordFilters";
import { leaves } from "./leaving";
import { allLinks } from "./textLinks";
import { wordsOf } from "./replyContext";

/** Something people in a feed talk about: a hashtag, or a topic that trends across the networks and comes up in the feed. */
export type FeedTopic = { name: string; /** False for a topic nobody has to write with a #. */ hashtag: boolean; posts: number };
/** follow: by someone the reader follows. popular: liked, reposted or answered well above nothing. new: posted in the last day. other: neither. */
export type PreviewPost = { post: Post; why: "follow" | "popular" | "new" | "other" };
/** What a feed's tile and its preview show of the feed. `topicPicture` is from a post about the first topic. */
export type FeedPreview = { topics: FeedTopic[]; topicPicture?: string; posts: PreviewPost[] };

const MOST_TOPICS = 4;
const MOST_POSTS = 5;
/** Of those, how many are simply the newest, when nobody the reader follows posted in the feed. */
const MOST_NEW = 2;
const SHORTEST = 12;
/** Likes, reposts and replies from which a post counts as popular. */
const POPULAR_FROM = 10;
/** A post's response weighs half as much after this long, so what is popular now goes before what was. */
const DAY_MS = 24 * 3_600_000;
const HALF_LIFE_MS = DAY_MS;

/** Whether moderation leaves something as it is: Memory sends its decision with every post, "none" included. */
export const plain = (moderation?: PostModeration) => !moderation || moderation.action === "none" || moderation.action === "inform";

/**
 * Only posts with nothing to open first: a preview comes by itself, so a warning, a sensitive mark, a label, a
 * spoiler or any of the reader's keyword filters leaves the post to the feed's own page, where it has its cover.
 */
function showable(post: Post, context: string) {
  return !leaves(post, "list") && wordsOf(post).text.trim().length >= SHORTEST && !post.cw && !post.sensitive && post.mediaCheck === undefined && !post.text.includes("||")
    && plain(post.moderation) && plain(post.authorModeration) && !matchedKeywordFilter(post, context);
}

/** A repost passes the post on to more people than a like, so it counts twice. */
const response = (post: Post) => (post.live?.likes ?? 0) + 2 * (post.live?.reposts ?? 0) + post.replies;

/** Two days for a post that doesn't say when it was made. */
function ageOf(post: Post, now: number) {
  const posted = Date.parse(post.live?.createdAt ?? "");
  return Number.isNaN(posted) ? 2 * DAY_MS : Math.max(0, now - posted);
}

function standing(post: Post, now: number) {
  return (1 + response(post)) * 0.5 ** (ageOf(post, now) / HALF_LIFE_MS);
}

/** A page's picture, unless its address says it is a GIF: behind a preview nothing could stop it moving. */
export const stillOfPage = (linkCard: LinkCard | undefined) => (/\.gif(?:[?#]|$)/i.test(linkCard?.image ?? "") ? undefined : linkCard?.image);

/** The still picture a post brings: its first photo, video's poster or GIF's still image, or its link's picture. */
export const pictureOf = (post: Pick<Post, "images" | "linkCard">) =>
  post.images?.map((image) => image.still ?? (image.gif ? undefined : image.src)).find(Boolean) ?? stillOfPage(post.linkCard);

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
  const newestFirst = [...posts].sort((a, b) => (b.live?.createdAt ?? "").localeCompare(a.live?.createdAt ?? ""));
  // By people the reader follows: the newest, and the one that stands out most.
  const isFollowed = (post: Post) => post.live?.byFollowed === true;
  const followed = [...take(newestFirst.filter(isFollowed), 1), ...take(best.filter(isFollowed), 1)].map((post): PreviewPost => ({ post, why: "follow" }));
  const isPopular = (post: Post) => response(post) >= POPULAR_FROM;
  // With nobody they follow in the feed, popular posts take turns with new ones instead.
  const popular = take(best.filter(isPopular), MOST_POSTS - (followed.length || MOST_NEW));
  const others = [...popular, ...take(best.some(isPopular) ? newestFirst : best, MOST_POSTS - followed.length - popular.length)]
    .map((post): PreviewPost => ({ post, why: isFollowed(post) ? "follow" : popular.includes(post) ? "popular" : ageOf(post, now) < DAY_MS ? "new" : "other" }));
  const [first, second] = followed.length ? [followed, others] : [others.filter(({ why }) => why === "popular"), others.filter(({ why }) => why !== "popular")];
  const shown = Array.from({ length: Math.max(first.length, second.length) }, (_, index) => [first[index], second[index]]).flat()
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
