import { API_BASE_URL } from "./client";
import { readApiSession, subscribeToSession } from "./session";

/** Which timeline to hear of new posts in, as GET /v1/streams/new-posts names them. */
export type NewPostsIn =
  | { feed: "following" | "everything" | "fediverse" | "bluesky" }
  | { hashtag: string }
  | { threadUri: string }
  | { authorUri: string | null; authorDid: string | null };

/** After an answer that isn't the usual end of a stream. */
const AGAIN_MS = 30_000;

/**
 * Calls onNew when the timeline may have a new post, within a second or two of Memory storing it. It reads a Durable
 * Stream with the protocol's own client, which goes on from its last offset after a dropped connection or a while in
 * the background, so nothing in between is missed. Without a live stream it stays silent: callers keep a timer too.
 * Returns its stop.
 */
export function followNewPosts(timeline: NewPostsIn, onNew: () => void): () => void {
  let stopped = false;
  let reading: AbortController | null = null;
  let retry: number | undefined;
  // The last read ended without a place to go on from, so posts may have come in since.
  let missed = false;
  const params = Object.fromEntries(Object.entries(timeline).filter((entry): entry is [string, string] => Boolean(entry[1])));

  const start = async () => {
    window.clearTimeout(retry);
    if (stopped || !readApiSession()) return;
    reading?.abort();
    const mine = new AbortController();
    reading = mine;
    try {
      const { stream } = await import("@durable-streams/client");
      if (mine.signal.aborted) return;
      const news = await stream({
        url: new URL(`${API_BASE_URL}/v1/streams/new-posts`, window.location.href),
        params,
        // Read at each request: the session's token is renewed while the app is open.
        headers: { Authorization: () => `Bearer ${readApiSession()?.token ?? ""}` },
        offset: "now",
        live: "sse",
        json: true,
        signal: mine.signal,
        backoffOptions: { initialDelay: 1_000, maxDelay: 120_000, multiplier: 2 },
        warnOnHttp: false,
      });
      if (missed) {
        missed = false;
        onNew();
      }
      news.subscribeJson((batch) => {
        if (batch.items.length && !mine.signal.aborted) onNew();
      });
      await news.closed;
      if (mine.signal.aborted) return;
      missed = true;
      retry = window.setTimeout(() => void start(), AGAIN_MS);
    } catch (error) {
      if (mine.signal.aborted) return;
      const status = (error as { status?: number }).status;
      if (status === 410) {
        // Away for longer than the stream keeps: go on from now, and look once.
        missed = true;
        void start();
      } else if (status === undefined || status >= 500) {
        missed = true;
        retry = window.setTimeout(() => void start(), AGAIN_MS);
      }
      // Any other refusal (no such stream on this Memory, or signed out) stays one until the session changes.
    }
  };

  const unsubscribe = subscribeToSession(() => {
    reading?.abort();
    void start();
  });
  void start();
  return () => {
    stopped = true;
    window.clearTimeout(retry);
    unsubscribe();
    reading?.abort();
  };
}
