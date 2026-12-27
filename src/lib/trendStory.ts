import type { Post, PostImage, PostVideo } from "./api/types";
import { matchedKeywordFilter } from "./keywordFilters";

const TOP_POSTS = 4;
const MAX_TILES = 12;
const FILTERED_AS = "Discover";

const drew = ({ live, replies }: Post) => (live?.likes ?? 0) + 2 * (live?.reposts ?? 0) + 3 * replies;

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

/** Nothing hides any of the post: a tile has no room for a warning, so a post with one stays out. */
const isOpen = (post: Post) => !post.cw && !post.sensitive && ["none", "inform", undefined].includes(post.moderation?.action) && !matchedKeywordFilter(post, FILTERED_AS);

/** The pictures of the posts, and the still images of their videos. */
export function mediaTiles(posts: Post[]): Tile[] {
  const seen = new Set<string>();
  return posts.filter(isOpen).flatMap((post) => {
    const files: { image?: PostImage; video?: PostVideo }[] = post.slides ?? [...(post.video ? [{ video: post.video }] : []), ...(post.kind === "video" || post.kind === "gif" ? [] : (post.images ?? []).map((image) => ({ image })))];
    return files.flatMap(({ image, video }): Tile[] => {
      const src = video ? video.poster : image?.gif ? image.still : image?.src;
      return src && !seen.has(src) && seen.add(src) ? [{ post, src, alt: (video ?? image)?.alt ?? "", video: Boolean(video) }] : [];
    });
  }).slice(0, MAX_TILES);
}
