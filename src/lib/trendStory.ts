import type { Author, Post, PostImage, PostVideo } from "./api/types";
import { matchedKeywordFilter } from "./keywordFilters";
import { leaves } from "./leaving";
import { blursAuthor } from "./moderationView";

const TOP_POSTS = 4;
const MAX_TILES = 12;
const FILTERED_AS = "Discover";

/** How much people responded to a post. */
export const drew = ({ live, replies }: Post) => (live?.likes ?? 0) + 2 * (live?.reposts ?? 0) + 3 * replies;

/** What people responded to most, one post per person; of those that drew nothing, the newest first. */
export function topPosts(posts: Post[]) {
  const people = new Set<string>();
  return posts
    .map((post, place) => ({ post, place, filter: matchedKeywordFilter(post, FILTERED_AS) }))
    .filter(({ filter }) => filter?.action !== "drop")
    .sort((a, b) => drew(b.post) - drew(a.post) || a.place - b.place)
    .filter(({ post: { author } }) => !people.has(author.id ?? author.handle) && people.add(author.id ?? author.handle))
    .slice(0, TOP_POSTS);
}

export type Tile = { post: Post; src: string; alt: string; video: boolean };

/** Nothing hides any of the post or its author: a tile has no room for a warning, so a post with one stays out. */
export const isOpen = (post: Post, context = FILTERED_AS) => post.mediaCheck === undefined && !post.cw && !leaves(post, "list") && !blursAuthor(post) && !post.sensitive && ["none", "inform", undefined].includes(post.moderation?.action) && !matchedKeywordFilter(post, context);

/** The pictures of the posts, and the still images of their videos. */
export function mediaTiles(posts: Post[]): Tile[] {
  const seen = new Set<string>();
  return posts.filter((post) => isOpen(post)).flatMap((post) => {
    const files: { image?: PostImage; video?: PostVideo }[] = post.slides ?? [...(post.video ? [{ video: post.video }] : []), ...(post.kind === "video" || post.kind === "gif" ? [] : (post.images ?? []).map((image) => ({ image })))];
    return files.flatMap(({ image, video }): Tile[] => {
      const src = video ? video.poster : image?.gif ? image.still : image?.src;
      return src && !seen.has(src) && seen.add(src) ? [{ post, src, alt: (video ?? image)?.alt ?? "", video: Boolean(video) }] : [];
    });
  }).slice(0, MAX_TILES);
}

export type Poster = { author: Author & { id: string }; posts: number };
const MOST_POSTERS = 5;

/** Who posts most about it; of those with as many posts, whose drew most. */
export function posters(posts: Post[]): Poster[] {
  const people = new Map<string, Poster & { drawn: number }>();
  for (const post of posts.filter((post) => isOpen(post))) {
    const { author } = post;
    if (!author.id) continue;
    const known = people.get(author.id) ?? { author: { ...author, id: author.id }, posts: 0, drawn: 0 };
    people.set(author.id, { ...known, posts: known.posts + 1, drawn: known.drawn + drew(post) });
  }
  return [...people.values()].sort((a, b) => b.posts - a.posts || b.drawn - a.drawn).slice(0, MOST_POSTERS).map(({ author, posts: count }) => ({ author, posts: count }));
}

export const HASHTAG = /(?<![\p{L}\p{M}\p{N}_&/])[#＃]([\p{L}\p{M}\p{N}_]{2,63})/gu;
const MOST_TAGS = 12;

/** Other hashtags in the posts, without the #: those that most different people use first. */
export function relatedTags(posts: Post[], own: string): string[] {
  const tags = new Map<string, { shown: string; people: Set<string> }>();
  for (const post of posts.filter((post) => isOpen(post))) {
    for (const [, shown] of post.text.matchAll(HASHTAG)) {
      const tag = shown.toLocaleLowerCase();
      if (tag === own || !/\p{L}/u.test(tag) || matchedKeywordFilter({ text: `#${shown}` }, FILTERED_AS)) continue;
      const known = tags.get(tag) ?? { shown, people: new Set<string>() };
      known.people.add(post.author.id ?? post.author.handle);
      tags.set(tag, known);
    }
  }
  return [...tags.values()].sort((a, b) => b.people.size - a.people.size).slice(0, MOST_TAGS).map(({ shown }) => shown);
}
