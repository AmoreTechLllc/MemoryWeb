import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Post } from "../../lib/api/types";
import { inOrder, withNewer, type Orderable } from "../../lib/forYouOrder";
import { currentTaste, readTaste, useTaste } from "../../lib/forYouTaste";
import type { LiveFeedState } from "./useLiveFeed";

/** How many are put in the list at a time, and how many more are kept ready to choose the next from. */
const STEP = 10;
const READY = 40;
/** How long the first posts wait for the reader's choices, which are usually here before. */
const TASTE_WAIT_MS = 400;

type Shown = { turn: number; ids: string[] };
type Row = Orderable & { post: Post };

/** As the feed has them: the later in it, the older. */
const rowsOf = (posts: readonly Post[]): Row[] => posts.map((post, index) => ({ id: post.id, at: -index, place: index, author: post.author.id ?? post.author.handle, taste: post.live?.taste ?? null, post }));

/**
 * For You in the order of the reader's taste, from the newest-first feed underneath. What is in the list stays where it
 * is; the next posts are the best of those read but not listed yet, so a choice counts from the next ones on.
 */
export function useTastedFeed(on: boolean, feed: { state: LiveFeedState | null; loadMore: () => void; insert: (rows: Post[]) => void }) {
  const { state, loadMore: readMore, insert: insertBelow } = feed;
  const { settled } = useTaste();
  const [shown, setShown] = useState<Shown | null>(null);
  const [wanted, setWanted] = useState(false);
  const [waitedFor, setWaitedFor] = useState(0);
  const ready = on && state?.status === "ready";
  const turn = ready ? state.turn ?? 0 : 0;
  const posts = useMemo(() => (ready ? state.posts : []), [ready, state]);
  const ids = shown && shown.turn === turn ? shown.ids : null;
  const begun = ids !== null;

  useEffect(() => { if (on) void readTaste(); }, [on, turn]);
  useEffect(() => {
    if (!turn || settled) return;
    const timer = window.setTimeout(() => setWaitedFor(turn), TASTE_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [turn, settled]);

  const { list, pool } = useMemo(() => {
    const byId = new Map(posts.map((post) => [post.id, post]));
    const listed = new Set(ids ?? []);
    return { list: (ids ?? []).flatMap((id) => byId.get(id) ?? []), pool: posts.filter(({ id }) => !listed.has(id)) };
  }, [posts, ids]);
  const more = Boolean(state?.cursor);
  const failed = Boolean(state?.moreError);
  /** Enough to choose the next ones from, or all there will be for now. */
  const enough = pool.length >= STEP || (pool.length > 0 && (!more || failed));

  const take = useCallback(() => {
    // The place of each among all that was read, listed ones too, is what taste moves it from.
    const rows = new Map(rowsOf(posts).map((row) => [row.id, row]));
    const next = inOrder(pool.map(({ id }) => rows.get(id)!), currentTaste(), list.slice(-2).map(({ id }) => rows.get(id)!)).slice(0, STEP);
    setShown({ turn, ids: [...(ids ?? []), ...next.map(({ id }) => id)] });
    setWanted(false);
  }, [posts, pool, list, ids, turn]);

  // The first posts, as soon as they and the choices are there; and those asked for before there were enough to choose from.
  const due = turn > 0 && (begun ? wanted && (enough || !more) : settled || waitedFor === turn);
  // While rendering, so a refresh shows no empty list in between.
  if (due) take();
  // Read ahead, so the next ones are there at once. After a failure only the reader asks again.
  useEffect(() => {
    if (ready && begun && more && !failed && !state.loadingMore && pool.length < READY) readMore();
  }, [ready, begun, more, failed, state, pool.length, readMore]);

  const loadMore = useCallback(() => {
    if (!begun) return;
    if (enough) take();
    else if (more) {
      setWanted(true);
      if (failed) readMore();
    }
  }, [begun, enough, more, failed, take, readMore]);

  /** The newer posts as the feed gave them last, newest first. */
  const arrived = useRef<string[]>([]);
  const insert = useCallback((rows: Post[]) => {
    const known = new Set(posts.map(({ id }) => id));
    // In the feed's order, not the reader's: that is what "Newest first" shows, and what places are counted in.
    const fresh = rows.filter(({ id }) => !known.has(id)).sort((a, b) => arrived.current.indexOf(a.id) - arrived.current.indexOf(b.id));
    // Underneath, new posts are the newest.
    if (fresh.length) insertBelow([...fresh, ...posts.slice(0, 1)]);
    setShown({ turn, ids: rows.map(({ id }) => id) });
  }, [posts, turn, insertBelow]);

  const arrange = useCallback((rows: Post[], newer: Post[]) => {
    arrived.current = newer.map(({ id }) => id);
    const all = rowsOf([...newer.filter(({ id }) => !rows.some((row) => row.id === id)), ...rows]);
    const listed = new Set(rows.map(({ id }) => id));
    return withNewer(all.filter(({ id }) => listed.has(id)), all.filter(({ id }) => !listed.has(id)), currentTaste()).map(({ post }) => post);
  }, []);
  const waits = useMemo(() => new Set(begun ? pool.map(({ id }) => id) : []), [begun, pool]);

  if (!on || !state) return { ...feed, arrange: undefined, waits: undefined };
  const tasted: LiveFeedState = !ready ? state : !begun && posts.length
    ? { ...state, status: "loading", posts: [] }
    // A failure to read ahead is told once the reader gets there.
    : { ...state, posts: list, cursor: state.cursor ?? (pool.length ? "ready" : null), loadingMore: wanted && !failed, ...(failed && state.moreErrorFrom === "more" && !wanted ? { moreError: undefined, moreErrorFrom: undefined } : {}) };
  return { state: tasted, loadMore, insert, arrange, waits };
}
