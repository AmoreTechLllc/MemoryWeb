import type { Post, Reply } from "../api/types";

/** The language that a post's descriptions are most likely in; undefined for a sample post, whose aren't translated. */
export function mediaLanguage(item: Post | Reply): string | null | undefined {
  if ("live" in item && item.live) return item.live.language ?? null;
  return "post" in item && item.post?.live ? item.language ?? null : undefined;
}
