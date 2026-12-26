import { followStream } from "./liveStream";

/** Which timeline to hear of new posts in, as GET /v1/streams/new-posts names them. */
export type NewPostsIn =
  | { feed: "following" | "foryou" | "everything" | "fediverse" | "bluesky" }
  | { hashtag: string }
  | { threadUri: string }
  | { authorUri: string | null; authorDid: string | null };

/**
 * Calls onNew when the timeline may have a new post, within a second or two of Memory storing it. Without a live stream
 * it stays silent: callers keep a timer too. With `atFirst` it is also called when the stream opens. Returns its stop.
 */
export function followNewPosts(timeline: NewPostsIn, onNew: () => void, options: { atFirst?: boolean } = {}): () => void {
  const params = Object.fromEntries(Object.entries(timeline).filter((entry): entry is [string, string] => Boolean(entry[1])));
  return followStream("new-posts", params, { items: onNew, missed: onNew }, options);
}
