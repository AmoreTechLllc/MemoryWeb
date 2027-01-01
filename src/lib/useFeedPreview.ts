import { useEffect, useMemo, useState, useSyncExternalStore, type RefObject } from "react";
import { MODERATION_CHANGED_EVENT } from "./api/client";
import { FEEDS_STALE_EVENT } from "./api/feed";
import type { ExploreTrend } from "./api/explore";
import { exploreLoads } from "./api/exploreLoads";
import { feedLoads, type CustomFeed, type FeedPosts } from "./api/feeds";
import { loadKept, peekKept, prefetchKept } from "./api/kept";
import { loadPreview } from "./api/linkPreview";
import { CHANGE_EVENT as KEYWORD_FILTERS_CHANGE } from "./api/keywordFilterSync";
import type { LinkCard, Post } from "./api/types";
import { feedPreviewOf, pageShowable, pictureOf, stillOfPage, type FeedPreview } from "./feedPreview";
import { isKnownToFeeds } from "./knownToFeeds";
import { useSettingEnabled } from "./settings";

export const FILTERED_AS = "Subscribed feeds";
const STEP_MS = 3400;
/** A tile has to stay on screen this long before its feed is read, so flicking past asks for nothing. */
const SETTLED_MS = 400;
const AT_ONCE = 2;

// Every tile steps at the same moment, and nothing ticks while no tile with a preview is on screen.
let step = 0;
let timer: number | undefined;
const watching = new Set<() => void>();
function watchSteps(changed: () => void) {
  watching.add(changed);
  timer ??= window.setInterval(() => {
    if (document.hidden) return;
    step += 1;
    watching.forEach((tell) => tell());
  }, STEP_MS);
  return () => {
    watching.delete(changed);
    if (watching.size) return;
    window.clearInterval(timer);
    timer = undefined;
  };
}
const still = () => () => undefined;

const wantsLessMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const savesData = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);

/** Tells of a change to what the account hides: `posts` when the server hides something else, `filters` for the reader's keyword filters. */
export function onHiddenChange(posts: () => void, filters: () => void) {
  window.addEventListener(MODERATION_CHANGED_EVENT, posts);
  window.addEventListener(FEEDS_STALE_EVENT, posts);
  window.addEventListener(KEYWORD_FILTERS_CHANGE, filters);
  return () => {
    window.removeEventListener(MODERATION_CHANGED_EVENT, posts);
    window.removeEventListener(FEEDS_STALE_EVENT, posts);
    window.removeEventListener(KEYWORD_FILTERS_CHANGE, filters);
  };
}

let reading = 0;
let waiting: (() => void)[] = [];
const isEmpty = (value: unknown) => (value as { posts?: unknown[] }).posts?.length === 0;

/** Reads something a few at a time, unless its tile has left the screen by its turn. What is kept is used as it is, unless it was empty a while ago. */
export async function readInTurn<T>({ key, load }: { key: string; load: () => Promise<T> }, wanted: () => boolean): Promise<T | null> {
  const usable = () => {
    const kept = peekKept<T>(key);
    return kept && (kept.fresh || !isEmpty(kept.value)) ? kept : null;
  };
  const kept = usable();
  if (kept) return kept.value;
  if (reading >= AT_ONCE) await new Promise<void>((turn) => waiting.push(turn));
  reading += 1;
  try {
    if (!wanted()) return null;
    // Another tile may have read the same while this one waited.
    const since = usable();
    return since ? since.value : await loadKept(key, load);
  } finally {
    reading -= 1;
    const [next, ...rest] = waiting;
    waiting = rest;
    next?.();
  }
}

/** What a preview is chosen from: the feed's posts, and what trends across the networks. `whole` once both pages are there. */
type Read = { posts: Post[]; trends: ExploreTrend[]; whole: boolean };

/** Tells what it has after the first page, and again with the second: popular posts and those by people the reader follows are seldom all on the first. */
async function readFeed(uri: string, wanted: () => boolean, tell: (read: Read) => void) {
  // Without the trends there are still the feed's own hashtags.
  const [first, trends] = await Promise.all([
    readInTurn(feedLoads.posts(uri, false), wanted),
    readInTurn(exploreLoads.trends(null), wanted).catch(() => null),
  ]);
  if (!wanted() || !first) return;
  const known = { posts: first.posts, trends: trends ?? [] };
  tell({ ...known, whole: !first.nextCursor });
  if (!first.nextCursor) return;
  const second = await readInTurn(feedLoads.morePosts(uri, first.nextCursor), wanted).catch(() => ({ posts: [] }));
  if (wanted() && second) tell({ ...known, posts: [...first.posts, ...second.posts], whole: true });
}

/**
 * A feed's posts are asked for as the finger goes down, so it opens to them. That names nobody: it may only be a scroll.
 * Not when feeds are told who opens them: the page then asks in its own way right after, and this would be a second time.
 */
export function readAsPressed(uri: string) {
  if (!isKnownToFeeds()) prefetchKept([feedLoads.posts(uri, false)]);
}

/** Reads a feed listed without a preview once its row stays on screen, naming nobody, so that it opens to its posts. */
export function useReadAhead(feed: CustomFeed, element: RefObject<Element | null>) {
  const { uri, personal } = feed;
  useEffect(() => {
    if (personal || !element.current || savesData()) return;
    let settled = 0;
    let seen = false;
    const observer = new IntersectionObserver((entries) => {
      seen = entries.at(-1)!.isIntersecting;
      window.clearTimeout(settled);
      // One that doesn't answer says so when it is opened.
      if (seen) settled = window.setTimeout(() => { readInTurn(feedLoads.posts(uri, false), () => seen).catch(() => undefined); }, SETTLED_MS);
    }, { threshold: 0.5 });
    observer.observe(element.current);
    return () => { seen = false; window.clearTimeout(settled); observer.disconnect(); };
  }, [uri, personal, element]);
}

/** The preview of a feed that was already read, for the feeds next to the one being previewed. */
export function keptPreview(feed: CustomFeed): FeedPreview | null {
  const page = (key: string) => peekKept<FeedPosts>(key)?.value.posts ?? [];
  if (feed.personal) return null;
  const trends = peekKept<ExploreTrend[]>(exploreLoads.trends(null).key)?.value ?? [];
  return feedPreviewOf([...page(feedLoads.posts(feed.uri, false).key), ...page(feedLoads.morePosts(feed.uri, "").key)], trends, FILTERED_AS);
}

/** The still picture behind a previewed post: its own, or that of the page it links to once that is read. */
export function usePostPicture(post: Post | null): string | undefined {
  const own = post ? pictureOf(post) : undefined;
  const url = post && !own ? post.previewUrl : undefined;
  const [linked, setLinked] = useState<{ url: string; card: LinkCard } | null>(null);
  useEffect(() => {
    if (!url) return;
    let current = true;
    void loadPreview(url).then((card) => { if (current && card) setLinked({ url, card }); });
    return () => { current = false; };
  }, [url]);
  if (own || !linked || linked.url !== url) return own;
  // Asked each time, so a filter added since the page was read counts too.
  return pageShowable(linked.card, FILTERED_AS) ? stillOfPage(linked.card) : undefined;
}

/**
 * What a feed's tile shows of the feed while it is on screen, and the step it is at. Null while "Feed previews" is off
 * in Settings, for a feed that needs to know who reads it, and until the feed was read.
 */
export function useFeedPreview(feed: CustomFeed, element: RefObject<Element | null>, place: number): { preview: FeedPreview | null; step: number } {
  const on = useSettingEnabled("story-feeds", true) && !feed.personal;
  const [seen, setSeen] = useState(false);
  const [read, setRead] = useState<Read | null>(null);
  // Counts changes to what the account hides: the posts are asked for again, and chosen again.
  const [hidden, setHidden] = useState(0);
  const [filters, setFilters] = useState(0);

  useEffect(() => {
    if (!on || !element.current) return;
    const observer = new IntersectionObserver((entries) => setSeen(entries.at(-1)!.isIntersecting), { threshold: 0.5 });
    observer.observe(element.current);
    return () => { observer.disconnect(); setSeen(false); };
  }, [on, element]);

  useEffect(() => onHiddenChange(
    () => { setRead(null); setHidden((count) => count + 1); },
    () => setFilters((count) => count + 1),
  ), []);

  const wanted = seen && !read?.whole;
  useEffect(() => {
    if (!wanted || savesData()) return;
    let current = true;
    const settled = window.setTimeout(() => {
      // A feed that doesn't answer keeps its picture; opening it says what is wrong.
      readFeed(feed.uri, () => current, setRead).catch(() => undefined);
    }, SETTLED_MS);
    return () => { current = false; window.clearTimeout(settled); };
  }, [wanted, hidden, feed.uri]);

  const preview = useMemo(() => (on && read ? feedPreviewOf(read.posts, read.trends, FILTERED_AS) : null),
    // The filters are read inside.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [on, read, filters]);
  // People who asked for less motion see the feed's picture; a tap still opens the preview.
  const moves = seen && preview !== null && !wantsLessMotion();
  const now = useSyncExternalStore(moves ? watchSteps : still, () => (moves ? step + place : 0));
  return { preview, step: now };
}
