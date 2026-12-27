import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "./client";
import { fetchAuthorPage, FEEDS_STALE_EVENT, sessionGeneration, toPosts, type FeedPage } from "./feed";
import type { Post } from "./types";

/** What an account shows on top of its profile: pinned posts, and hashtags with how many posts have them (null: not known). */
export type FeaturedTag = { name: string; posts: number | null };
export type Featured = { pinned: Post[]; tags: FeaturedTag[] };

export const MAX_FEATURED_TAGS = 10;
/** Fired after a post was pinned or unpinned, or the featured hashtags changed. */
const FEATURED_CHANGED_EVENT = "paper:featured-changed";
const announceFeatured = () => window.dispatchEvent(new Event(FEATURED_CHANGED_EVENT));

export async function fetchFeatured(id: string, signal?: AbortSignal): Promise<Featured> {
  const askedIn = sessionGeneration();
  const { data } = await apiRequest<{ data: { items?: unknown; tags?: unknown } }>(`accounts/featured?${new URLSearchParams({ id })}`, { signal });
  const tags = (Array.isArray(data?.tags) ? data.tags : []).flatMap((tag: { name?: unknown; posts?: unknown } | null): FeaturedTag[] =>
    typeof tag?.name === "string" && tag.name ? [{ name: tag.name, posts: typeof tag.posts === "number" ? tag.posts : null }] : []);
  return { pinned: toPosts(Array.isArray(data?.items) ? data.items : [], askedIn).filter((post): post is Post => post !== null), tags };
}

/** The addresses of the posts now pinned. */
export async function setPinned(uri: string, pinned: boolean): Promise<string[]> {
  const answer = await apiRequest<{ pinned: string[] }>("posts/pin", { method: "POST", body: JSON.stringify({ uri, pinned }) });
  announceFeatured();
  return answer.pinned;
}

export async function fetchOwnFeaturedTags(signal?: AbortSignal): Promise<string[]> {
  return (await apiRequest<{ data: { hashtags: string[] } }>("profile/featured-hashtags", { signal })).data.hashtags;
}

export async function saveOwnFeaturedTags(hashtags: string[]): Promise<string[]> {
  const saved = (await apiRequest<{ data: { hashtags: string[] } }>("profile/featured-hashtags", { method: "PUT", body: JSON.stringify({ hashtags }) })).data.hashtags;
  announceFeatured();
  return saved;
}

/**
 * An account's pinned posts and featured hashtags; null until read, and when they can't be (the profile then shows
 * without them). Nothing is read while `id` is null. `session` keeps one account's view from showing in another's.
 */
export function useFeatured(id: string | null, session: string | number | null): Featured | null {
  const key = id && session !== null ? `${session}|${id}` : null;
  const [state, setState] = useState<{ key: string; featured: Featured } | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    const again = () => setRound((now) => now + 1);
    // A pinned post can also have been edited or deleted.
    for (const event of [FEATURED_CHANGED_EVENT, FEEDS_STALE_EVENT]) window.addEventListener(event, again);
    return () => { for (const event of [FEATURED_CHANGED_EVENT, FEEDS_STALE_EVENT]) window.removeEventListener(event, again); };
  }, []);
  useEffect(() => {
    if (!key || !id) return;
    const controller = new AbortController();
    fetchFeatured(id, controller.signal)
      .then((featured) => setState({ key, featured }))
      .catch(() => undefined);
    return () => controller.abort();
  }, [key, id, round]);
  return state && state.key === key ? state.featured : null;
}

/** An account's posts with one hashtag, page by page; nothing is read while `tag` is null. */
export function useAuthorTagPosts(author: { uri: string | null; did: string | null }, tag: string | null) {
  const { uri, did } = author;
  const key = tag && (uri || did) ? `${uri ?? ""}|${did ?? ""}|${tag.toLocaleLowerCase()}` : null;
  const [rows, setRows] = useState<{ key: string; posts: Post[]; cursor: string | null; loading: boolean; failed: boolean } | null>(null);
  const [round, setRound] = useState(0);
  // Posted, edited or deleted meanwhile: read again.
  useEffect(() => {
    const again = () => setRound((now) => now + 1);
    window.addEventListener(FEEDS_STALE_EVENT, again);
    return () => window.removeEventListener(FEEDS_STALE_EVENT, again);
  }, []);
  useEffect(() => {
    if (!key || !tag) return;
    const controller = new AbortController();
    fetchAuthorPage({ uri, did }, "start", controller.signal, tag)
      .then((page) => setRows({ key, posts: page.posts, cursor: page.nextCursor, loading: false, failed: false }))
      .catch(() => { if (!controller.signal.aborted) setRows({ key, posts: [], cursor: null, loading: false, failed: true }); });
    return () => controller.abort();
  }, [key, uri, did, tag, round]);
  const shown = rows?.key === key ? rows : null;
  const more = useCallback(() => {
    if (!key || !tag || !shown?.cursor || shown.loading) return;
    setRows({ ...shown, loading: true });
    fetchAuthorPage({ uri, did }, shown.cursor, undefined, tag)
      .then((page: FeedPage) => setRows((now) => (now?.key === key ? { ...now, posts: [...now.posts, ...page.posts.filter((post) => !now.posts.some(({ id }) => id === post.id))], cursor: page.nextCursor, loading: false } : now)))
      .catch(() => setRows((now) => (now?.key === key ? { ...now, cursor: null, loading: false } : now)));
  }, [key, tag, shown, uri, did]);
  return { posts: shown?.posts ?? [], loading: !!key && (!shown || shown.loading), failed: shown?.failed === true, more };
}
