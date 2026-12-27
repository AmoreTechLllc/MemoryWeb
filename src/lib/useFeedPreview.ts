import { useEffect, useMemo, useState, useSyncExternalStore, type RefObject } from "react";
import { MODERATION_CHANGED_EVENT } from "./api/client";
import { FEEDS_STALE_EVENT } from "./api/feed";
import { feedLoads, type CustomFeed, type FeedPosts } from "./api/feeds";
import { loadKept, peekKept } from "./api/kept";
import { CHANGE_EVENT as KEYWORD_FILTERS_CHANGE } from "./api/keywordFilterSync";
import { feedPreviewOf, type FeedPreview } from "./feedPreview";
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
/** Reads a feed's first page a few at a time, unless its tile has left the screen by its turn. */
async function readInTurn(uri: string, wanted: () => boolean): Promise<FeedPosts | null> {
  const loads = feedLoads.posts(uri, false);
  const kept = peekKept<FeedPosts>(loads.key);
  if (kept?.value.posts.length || kept?.fresh) return kept.value;
  if (reading >= AT_ONCE) await new Promise<void>((turn) => waiting.push(turn));
  reading += 1;
  try {
    return wanted() ? await loadKept(loads.key, loads.load) : null;
  } finally {
    reading -= 1;
    const [next, ...rest] = waiting;
    waiting = rest;
    next?.();
  }
}

/** The preview of a feed that was already read, for the feeds next to the one being previewed. */
export function keptPreview(feed: CustomFeed): FeedPreview | null {
  const kept = feed.personal ? null : peekKept<FeedPosts>(feedLoads.posts(feed.uri, false).key);
  return kept && feedPreviewOf(kept.value.posts, FILTERED_AS);
}

/**
 * What a feed's tile shows of the feed while it is on screen, and the step it is at. Null while "Feed previews" is off
 * in Settings, for a feed that needs to know who reads it, and until the feed was read.
 */
export function useFeedPreview(feed: CustomFeed, element: RefObject<Element | null>, place: number): { preview: FeedPreview | null; step: number } {
  const on = useSettingEnabled("story-feeds", true) && !feed.personal;
  const [seen, setSeen] = useState(false);
  const [read, setRead] = useState<FeedPosts | null>(null);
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

  const wanted = seen && !read;
  useEffect(() => {
    if (!wanted || savesData()) return;
    let current = true;
    const settled = window.setTimeout(() => {
      // A feed that doesn't answer keeps its picture; opening it says what is wrong.
      readInTurn(feed.uri, () => current).then((posts) => { if (current && posts) setRead(posts); }).catch(() => undefined);
    }, SETTLED_MS);
    return () => { current = false; window.clearTimeout(settled); };
  }, [wanted, hidden, feed.uri]);

  const preview = useMemo(() => (on && read ? feedPreviewOf(read.posts, FILTERED_AS) : null),
    // The filters are read inside.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [on, read, filters]);
  // People who asked for less motion see the feed's picture; a tap still opens the preview.
  const moves = seen && preview !== null && !wantsLessMotion();
  const now = useSyncExternalStore(moves ? watchSteps : still, () => (moves ? step + place : 0));
  return { preview, step: now };
}
