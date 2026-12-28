import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { FEEDS_STALE_EVENT, fetchClipsPage, type FeedPage, type ClipSource } from "../../lib/api/feed";
import type { Post } from "../../lib/api/types";
import type { NewPostsIn } from "../../lib/api/newPosts";
import { useNews } from "../../lib/useNews";
import { feedErrorText } from "../feed/useLiveFeed";

/** Pages read for one ask, at most: every post on them has a video, but GIFs from other servers are only told apart later. */
const PAGES_PER_ASK = 5;
/** An ask is over once it has found this many. */
const ENOUGH = 6;

/** New videos are looked for this often at most, and this many pages back. */
const NEWS_MS = 60_000;
const MOST_NEW_PAGES = 3;

type State = { key: string; posts: Post[]; cursor: string | null; status: "loading" | "ready" | "error"; error?: string };

export const isClip = (post: Post) => post.video !== undefined && !post.video.loop;

type Found = { found: Post[]; cursor: string | null; error?: string };

/** Reads feed pages until there are enough videos; what was found before a page failed is kept, to go on from there. */
export async function readClips(tab: ClipSource, from: string, signal: AbortSignal, load: typeof fetchClipsPage = fetchClipsPage): Promise<Found> {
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

/** The videos that came in since `known`, the posts of the first page as it was last read, and that page's posts now. */
export async function readNewClips(tab: ClipSource, known: ReadonlySet<string>, load: typeof fetchClipsPage = fetchClipsPage): Promise<{ found: Post[]; top: Set<string> }> {
  const first: FeedPage = await load(tab);
  const top = new Set(first.posts.map((post) => post.id));
  const fresh = [...first.posts];
  let cursor = first.nextCursor;
  for (let pages = 1; pages < MOST_NEW_PAGES && cursor && known.size && !fresh.some((post) => known.has(post.id)); pages++) {
    const page: FeedPage = await load(tab, cursor);
    fresh.push(...page.posts);
    cursor = page.nextCursor;
  }
  return { found: fresh.filter(isClip), top };
}

type Live = {
  /** An element of the page, and whether it is on screen: only then is there word of new posts. */
  page: RefObject<HTMLElement | null>;
  onScreen: boolean;
  /** Called just before newer videos go in front of the list, so the one being watched can be held. */
  onNewer: () => void;
};

/**
 * The videos of one of the account's feeds, newest page first; `more` reads further back, and new ones go in front as they
 * come in. Nothing is read while not `shown`.
 */
export function useClipFeed(tab: ClipSource, accountId: number, shown: boolean, { page, onScreen, onNewer }: Live) {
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

  // The feed's first page as last read, videos or not.
  const top = useRef<{ key: string; ids: Set<string> } | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!key) return;
    const mine = new AbortController();
    controller.current = mine;
    busy.current = key;
    const load: typeof fetchClipsPage = async (from, cursor, signal) => {
      const read = await fetchClipsPage(from, cursor, signal);
      if (cursor === "start") top.current = { key, ids: new Set(read.posts.map((post) => post.id)) };
      return read;
    };
    void readClips(tab, "start", mine.signal, load).then((result) => {
      if (mine.signal.aborted) return;
      busy.current = null;
      apply(key, result);
    });
    return () => mine.abort();
  }, [key, tab, apply]);

  const current = state?.key === key ? state : null;
  const news: NewPostsIn | null = current && onScreen && !tab.comingSoon && !tab.tag ? { feed: tab.id as "following" | "foryou" | "everything" | "fediverse" | "bluesky" } : null;
  useNews(news, NEWS_MS, page, async (still) => {
    const signal = controller.current?.signal;
    if (!key || !signal) return;
    const read = await readNewClips(tab, top.current?.key === key ? top.current.ids : new Set());
    if (signal.aborted || !still()) return;
    top.current = { key, ids: read.top };
    const known = new Set(current?.posts.map((post) => post.id));
    if (read.found.every((post) => known.has(post.id))) return;
    onNewer();
    setState((now) => {
      if (now?.key !== key) return now;
      const have = new Set(now.posts.map((post) => post.id));
      return { ...now, posts: [...read.found.filter((post) => !have.has(post.id)), ...now.posts] };
    });
  });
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
