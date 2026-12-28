import { t } from "@lingui/core/macro";
import { useEffect, useState } from "react";
import { fetchTagPage, type PostScope } from "../lib/api/feed";
import { exploreLoads } from "../lib/api/exploreLoads";
import { loadKept } from "../lib/api/kept";
import { CHANGE_EVENT as KEYWORD_FILTERS_CHANGE } from "../lib/api/keywordFilterSync";
import type { Post } from "../lib/api/types";
import { matchedKeywordFilter } from "../lib/keywordFilters";
import { openPost } from "../lib/nav";
import { hasPictures } from "../lib/shownMedia";
import { drew } from "../lib/trendStory";
import { takeOver } from "../lib/quietInsert";
import { useKept } from "../lib/useKept";
import { useQuietTimeline } from "../lib/useQuietTimeline";
import PostCard from "./PostCard";
import PostList from "./PostList";
import Note from "./ui/Note";

/** Fewer posts than this don't fill a screen: Memory is taking more in, so they are asked for once more after a moment. */
const FIRST_SCREEN = 5;
const LOOK_AGAIN_MS = 6000;
/** How many further pages are looked through for posts with pictures before someone has to ask for more. */
const PAGES_LOOKED_THROUGH = 5;

const byResponse = (posts: Post[]) => [...posts].sort((a, b) => drew(b) - drew(a));

/**
 * The posts of a hashtag, newest first: those tagged with it and those that use `words` in their text, as one list.
 * Search and the hashtag's own page show the same one. `top`: each page has the posts that people responded to most first.
 * `media`: only those with a picture or video. A change of `scope` needs a new key.
 */
export default function TagPosts({ tag, words = tag, scope, top = false, media = false }: { tag: string; words?: string; scope?: PostScope; top?: boolean; media?: boolean }) {
  const loads = exploreLoads.tag(tag, words, scope);
  const first = useKept(loads);
  // The few posts of a search that is new to Memory are still joined by others, so they stay in order of time.
  const ranked = top && first.value !== null && first.value.posts.length >= FIRST_SCREEN;
  const arranged = (posts: Post[]) => (ranked ? byResponse(posts) : posts);
  // The list once it differs from the first page: pages below it, and newer posts that came in while it was read.
  const [grown, setGrown] = useState<{ posts: Post[]; cursor: string | null } | null>(null);
  const [more, setMore] = useState({ busy: false, failed: false });
  const page = grown ?? (first.value && { posts: arranged(first.value.posts), cursor: first.value.nextCursor });

  const [looked, setLooked] = useState(0);
  const loadMore = async () => {
    if (!page?.cursor || more.busy) return;
    setLooked((pages) => pages + 1);
    setMore({ busy: true, failed: false });
    try {
      const next = await fetchTagPage(tag, page.cursor, { words, scope });
      // Newer posts may have joined the list meanwhile: they stay.
      setGrown((now) => {
        const posts = now?.posts ?? page.posts;
        const known = new Set(posts.map((post) => post.id));
        return { posts: [...posts, ...arranged(next.posts.filter((post) => !known.has(post.id)))], cursor: next.nextCursor };
      });
      setMore({ busy: false, failed: false });
    } catch {
      setMore({ busy: false, failed: true });
    }
  };

  const [, setFilterRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setFilterRevision((value) => value + 1);
    window.addEventListener(KEYWORD_FILTERS_CHANGE, refresh);
    return () => window.removeEventListener(KEYWORD_FILTERS_CHANGE, refresh);
  }, []);

  const seen = new Set<string>();
  const posts = (page?.posts ?? [])
    .filter((post) => !media || hasPictures(post))
    .filter((post) => !seen.has(post.id) && Boolean(seen.add(post.id)))
    .map((post) => ({ post, filter: matchedKeywordFilter(post, "Search results") }))
    .filter(({ filter }) => filter?.action !== "drop");
  // Pages can hold only text, so a screen's worth of pictures is looked for further down.
  const looking = media && posts.length < FIRST_SCREEN && Boolean(page?.cursor) && looked < PAGES_LOOKED_THROUGH && !more.failed;
  useEffect(() => {
    if (!looking || more.busy) return;
    const next = setTimeout(() => void loadMore());
    return () => clearTimeout(next);
  });
  const list = useQuietTimeline({
    key: first.value && !ranked ? loads.key : null,
    rows: posts.map(({ post }) => post),
    load: (cursor) => {
      if (cursor) return fetchTagPage(tag, cursor, { words, scope });
      return loadKept(loads.key, loads.load);
    },
    hides: (post) => matchedKeywordFilter(post, "Search results")?.action === "drop",
    given: first.newer,
    news: { hashtag: tag },
    soonMs: first.value && first.value.posts.length < FIRST_SCREEN ? LOOK_AGAIN_MS : undefined,
    onInsert: (rows) => setGrown((now) => {
      const before = now ?? page;
      return { posts: takeOver(before?.posts ?? [], rows), cursor: before?.cursor ?? null };
    }),
  });
  return (
    <>
      {posts.length > 0
        ? <div ref={list}><PostList>{posts.map(({ post, filter }) => <div key={post.id} data-post-row><PostCard post={post} keywordFilter={filter} onOpen={() => openPost(post)}/></div>)}</PostList></div>
        : <div className="px-1.5">{first.error ? <Note onRetry={first.retry}>{first.error}</Note> : <Note>{looking || (media && more.busy) ? t`Looking for posts with pictures…` : first.value ? (media && page?.cursor ? t`No posts with pictures found so far.` : media || scope ? t`No posts found with these choices.` : t`No recent public posts about this were found.`) : t`Finding posts on both networks…`}</Note>}</div>}
      {page?.cursor && <div className="py-4 text-center"><button type="button" disabled={more.busy} onClick={() => { setLooked(0); void loadMore(); }} className="text-[13px] font-semibold text-accent disabled:opacity-60">{more.busy ? t`Loading…` : more.failed ? t`Didn’t load. Try again` : t`Show more`}</button></div>}
    </>
  );
}
