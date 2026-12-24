import { useCallback, useEffect, useRef, useState } from "react";
import { FEEDS_STALE_EVENT, fetchFeedPage, type FeedPage, type LiveFeedTab } from "../../lib/api/feed";
import type { Post } from "../../lib/api/types";
import { feedErrorText } from "../feed/useLiveFeed";

/** Feed pages read for one ask, at most: videos are a small part of most feeds. */
const PAGES_PER_ASK = 5;
/** An ask is over once it has found this many. */
const ENOUGH = 6;

type State = { key: string; posts: Post[]; cursor: string | null; status: "loading" | "ready" | "error"; error?: string };

export const isClip = (post: Post) => post.video !== undefined && !post.video.loop;

type Found = { found: Post[]; cursor: string | null; error?: string };

/** Reads feed pages until there are enough videos; what was found before a page failed is kept, to go on from there. */
export async function readClips(tab: LiveFeedTab, from: string, signal: AbortSignal, load: typeof fetchFeedPage = fetchFeedPage): Promise<Found> {
  const found: Post[] = [];
  let cursor: string | null = from;
  try {
    for (let pages = 0; pages < PAGES_PER_ASK && cursor && found.length < ENOUGH; pages++) {
      const page: FeedPage = await load(tab, cursor, signal);
      found.push(...page.posts.filter(isClip));
      cursor = page.nextCursor;
    }
  } catch (reason) {
    return { found, cursor, error: feedErrorText(reason) };
  }
  return { found, cursor };
}

/** The videos of one of the account's feeds, newest page first; `more` reads further back. Nothing is read while not `shown`. */
export function useClipFeed(tab: LiveFeedTab, accountId: number, shown: boolean) {
  const [generation, setGeneration] = useState(0);
  const key = !shown ? null : `${accountId}:${tab.id}:${generation}`;
  const [state, setState] = useState<State | null>(null);
  const busy = useRef<string | null>(null);

  // What the feeds show changed under them (follows, label settings): read again from the start.
  useEffect(() => {
    const onStale = () => setGeneration((now) => now + 1);
    window.addEventListener(FEEDS_STALE_EVENT, onStale);
    return () => window.removeEventListener(FEEDS_STALE_EVENT, onStale);
  }, []);

  const apply = useCallback((forKey: string, { found, cursor, error }: Found) => setState((now) => {
    const before = now?.key === forKey ? now.posts : [];
    const seen = new Set(before.map((post) => post.id));
    const posts = [...before, ...found.filter((post) => !seen.has(post.id) && Boolean(seen.add(post.id)))];
    return { key: forKey, posts, cursor, status: error ? "error" : "ready", error };
  }), []);

  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!key) return;
    const mine = new AbortController();
    controller.current = mine;
    busy.current = key;
    void readClips(tab, "start", mine.signal).then((result) => {
      if (mine.signal.aborted) return;
      busy.current = null;
      apply(key, result);
    });
    return () => mine.abort();
  }, [key, tab, apply]);

  const current = state?.key === key ? state : null;
  const more = useCallback(() => {
    const signal = controller.current?.signal;
    if (!key || busy.current === key || !current?.cursor || !signal) return;
    busy.current = key;
    const { cursor } = current;
    setState((now) => (now?.key === key ? { ...now, status: "loading", error: undefined } : now));
    void readClips(tab, cursor, signal).then((result) => {
      if (signal.aborted) return;
      busy.current = null;
      apply(key, result);
    });
  }, [key, current, tab, apply]);

  return {
    posts: current?.posts ?? [],
    status: current?.status ?? "loading" as const,
    error: current?.error,
    hasMore: Boolean(current?.cursor),
    more,
    again: () => setGeneration((now) => now + 1),
  };
}
