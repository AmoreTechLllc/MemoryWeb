import { useEffect, useState } from "react";
import { fetchOwnFeedPosts, type OwnFeedPosts } from "./api/ownFeeds";
import type { FeedRules } from "./feedRules";
import { matchedKeywordFilter } from "./keywordFilters";
import { FILTERED_AS } from "./useFeedPreview";
import { useLoaded } from "./useKept";

const CHANGE_PAUSE_MS = 400;
/** Posts on their way to Memory are looked for again this many times. */
const LOOKS_AGAIN = 3;
const LOOK_AGAIN_MS = 4000;
/** How many pages are read, one after the other, until there is a post to show. */
const PAGES_MAX = 4;

const rulesKey = ({ include, exclude, together, order }: FeedRules) => (include.length ? JSON.stringify([include, exclude, together, order]) : null);

/** The first page with a post that isn't filtered away, or the last one read. */
async function firstPosts(rules: FeedRules, signal: AbortSignal): Promise<OwnFeedPosts> {
  let page = await fetchOwnFeedPosts(rules, undefined, true);
  const { arriving } = page;
  let { leftOut } = page;
  for (let read = 1; read < PAGES_MAX && page.nextCursor && !signal.aborted; read++) {
    if (page.posts.some((post) => matchedKeywordFilter(post, FILTERED_AS)?.action !== "drop")) break;
    page = await fetchOwnFeedPosts(rules, page.nextCursor, true);
    leftOut += page.leftOut;
  }
  return { ...page, leftOut, arriving };
}

/** The posts these rules give now, a moment after they change. The last ones stay on screen until the new ones are there. */
export function useFeedNow(rules: FeedRules) {
  const key = rulesKey(rules);
  const [settled, setSettled] = useState(key);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(key), CHANGE_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [key]);
  const asked = key === null ? null : settled;
  const { value, error, retry } = useLoaded(asked, (signal) => {
    const [include, exclude, together, order] = JSON.parse(asked!) as [FeedRules["include"], FeedRules["exclude"], boolean, FeedRules["order"]];
    return firstPosts({ include, exclude, together, order }, signal);
  });
  const [last, setLast] = useState<OwnFeedPosts | null>(null);
  if (value && value !== last) setLast(value);
  const [looks, setLooks] = useState<{ key: string | null; count: number }>({ key: asked, count: 0 });
  if (looks.key !== asked) setLooks({ key: asked, count: 0 });
  const arriving = Boolean(value?.arriving) && looks.count < LOOKS_AGAIN;
  const { count } = looks;
  useEffect(() => {
    if (!arriving) return;
    const timer = window.setTimeout(() => { setLooks((now) => ({ ...now, count: now.count + 1 })); retry(); }, LOOK_AGAIN_MS * (count + 1));
    return () => window.clearTimeout(timer);
    // retry is made anew at each render and always does the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arriving, count]);
  const empty = key === null;
  return { posts: empty ? null : value ?? last, busy: !empty && (key !== settled || (!value && !error)), arriving, error: empty ? null : error, retry, empty };
}
