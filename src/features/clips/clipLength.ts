import type { Post } from "../../lib/api/types";
import type { ClipSource } from "../../lib/api/feed";

/** The longest video Clips shows (Memory has the same number, api/src/db/clipPosts.ts), and a little for how files are cut. */
const CLIP_SECONDS = 180;
const SLACK = 1;
const MOST_KEPT = 500;

// Bluesky and most fediverse servers don't say how long a video is: it is known once the file has begun to load.
const tooLong = new Set<string>();

/** Whether a video may be of any length here: what someone looked up, and what is popular. */
export const anyLength = (source: ClipSource, post: Post) => source.tag !== undefined || post.popularVideo === true;

/** Notes how long a video proved to be; whether that is too long for Clips. A stream without an end is. */
export function noteLength(src: string, seconds: number): boolean {
  if (Number.isNaN(seconds) || seconds <= CLIP_SECONDS + SLACK) return false;
  if (tooLong.size >= MOST_KEPT) tooLong.delete(tooLong.values().next().value!);
  tooLong.add(src);
  return true;
}

export const fitsClips = (source: ClipSource, post: Post) => anyLength(source, post) || !tooLong.has(post.video?.src ?? "");
