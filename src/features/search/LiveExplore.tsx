import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import PostCard from "../../components/PostCard";
import { go } from "../../lib/nav";
import { followAccount, packPath, personPath } from "../../lib/api/accounts";
import { MemoryApiRequestError } from "../../lib/api/client";
import { EXPLORE_CATEGORIES, searchPeople, type ExploreCategory, type ExplorePerson, type ExploreTrend } from "../../lib/api/explore";
import { fetchTagPage, markFeedsStale } from "../../lib/api/feed";
import { exploreLoads } from "../../lib/api/exploreLoads";
import { loadKept, peekKept, prefetchKept } from "../../lib/api/kept";
import type { Post } from "../../lib/api/types";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import { useQuietInsert } from "../../lib/useQuietInsert";

const TYPING_PAUSE_MS = 350;
/** Fewer posts than this don't fill a screen: Memory is taking more in, so they are asked for once more after a moment. */
const FIRST_SCREEN = 5;
const LOOK_AGAIN_MS = 6000;
/** While a hashtag is open, newer posts are looked for this often, and at most this many pages of them read at once. */
const NEW_POSTS_MS = 60_000;
const MOST_NEW_PAGES = 3;
const HEADING = "font-mono text-[11px] font-semibold uppercase tracking-wider text-ink2";
const LIST = "overflow-hidden rounded-[14px] border border-rule bg-surface";

/** The hashtag a search could mean: letters, digits and _ only, as Memory keeps tags. Null when it can't be one. */
function asTag(query: string): string | null {
  const tag = query.replace(/^#/, "").replace(/\s+/g, "").toLocaleLowerCase();
  return /^[\p{L}\p{M}\p{N}_]{2,64}$/u.test(tag) ? tag : null;
}

function errorText(error: unknown) {
  if (error instanceof MemoryApiRequestError && error.status === 429) return "Too many searches in a short time. Try again in a minute.";
  return "This didn’t load. Try again in a moment.";
}

type Loaded<T> = { key: string; value: T | null; error: string | null };

/** Loads for a key and keeps the answer with it, so a late answer never shows for another search. */
function useLoaded<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>) {
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const askedKey = key === null ? null : `${key}|${attempt}`;
  useEffect(() => {
    if (askedKey === null) return;
    const controller = new AbortController();
    load(controller.signal)
      .then((value) => { if (!controller.signal.aborted) setLoaded({ key: askedKey, value, error: null }); })
      .catch((error: unknown) => { if (!controller.signal.aborted) setLoaded({ key: askedKey, value: null, error: errorText(error) }); });
    return () => controller.abort();
    // What load reads is all in the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askedKey]);
  const current = loaded && loaded.key === askedKey ? loaded : null;
  return { value: current?.value ?? null, error: current?.error ?? null, retry: () => setAttempt((count) => count + 1) };
}

/**
 * As useLoaded, for what Explore keeps: shown at once when it was loaded before. When that is a while ago it is asked
 * for again without changing what is on screen: the answer is in `newer`, and is what the next visit shows.
 */
function useKept<T>({ key, load }: { key: string; load: () => Promise<T> }) {
  const [attempt, setAttempt] = useState(0);
  const askedKey = `${key}|${attempt}`;
  const [state, setState] = useState<Loaded<T> & { newer: T | null } | null>(null);
  let current = state?.key === askedKey ? state : null;
  if (!current) {
    const before = peekKept<T>(key);
    if (before) {
      current = { key: askedKey, value: before.value, error: null, newer: null };
      setState(current);
    }
  }
  useEffect(() => {
    if (peekKept(key)?.fresh) return;
    let left = false;
    loadKept(key, load)
      .then((value) => {
        if (!left) setState((shown) => (shown?.key === askedKey && shown.value !== null ? { ...shown, newer: value } : { key: askedKey, value, error: null, newer: null }));
      })
      .catch((error: unknown) => {
        // What is shown stays when only the newer answer failed.
        if (!left) setState((shown) => (shown?.key === askedKey && shown.value !== null ? shown : { key: askedKey, value: null, error: errorText(error), newer: null }));
      });
    return () => { left = true; };
    // What load reads is all in the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askedKey]);
  return {
    value: current?.value ?? null,
    error: current?.error ?? null,
    newer: current?.newer ?? null,
    retry: () => setAttempt((count) => count + 1),
    offer: (value: T) => setState((shown) => (shown?.key === askedKey ? { ...shown, newer: value } : shown)),
  };
}

function Note({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <p role="status" className="px-3.5 py-4 text-[13px] text-ink2">
      {children}
      {onRetry && <button type="button" onClick={onRetry} className="ml-2 font-semibold text-accent">Try again</button>}
    </p>
  );
}

function PersonRow({ person }: { person: ExplorePerson }) {
  const [state, setState] = useState<"idle" | "busy" | "following" | "requested" | "failed">(person.following ? "following" : "idle");
  const name = person.name || person.handle || person.id;
  const handle = person.handle ? (person.handle.startsWith("@") ? person.handle : `@${person.handle}`) : null;
  const done = state === "following" || state === "requested";
  const follow = async () => {
    setState("busy");
    try {
      const result = await followAccount(person.id);
      setState(result.requested ? "requested" : "following");
      markFeedsStale();
    } catch {
      setState("failed");
    }
  };
  return (
    <div className="flex min-h-[58px] items-center gap-3 border-t border-hair px-3.5 py-2 first:border-0">
      <button type="button" onClick={() => go(personPath(person.id))} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <Avatar name={name} src={person.avatarUrl ?? undefined} size={40}/>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold">{name}</span>
          {handle && <span className="block truncate font-mono text-[10px] text-ink2">{handle}</span>}
          {state === "failed"
            ? <span role="alert" className="block text-[12px] text-danger">That follow didn’t go through. Try again.</span>
            : person.followedByCount
              ? <span className="block truncate text-[12px] text-ink2">Followed by {compact.format(person.followedByCount)} people you follow</span>
              : person.note && <span className="block truncate text-[12px] text-ink2">{person.note}</span>}
        </span>
      </button>
      <button type="button" disabled={done || state === "busy"} aria-label={done ? `${state === "requested" ? "Requested to follow" : "Following"} ${name}` : `Follow ${name}`} onClick={() => void follow()} className={`grid h-9 w-9 shrink-0 place-items-center rounded-full disabled:opacity-60 ${done ? "text-ink2" : "text-accent"}`}>
        <Icon name={state === "following" ? "check" : state === "requested" ? "lock" : "plus"} size={17}/>
      </button>
    </div>
  );
}

const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

function trendDetail(trend: ExploreTrend) {
  const where = trend.source === "bluesky" ? "Trending on Bluesky"
    : trend.networks.length === 2 ? "Fediverse and Bluesky" : trend.networks[0] === "at" ? "Bluesky" : "Fediverse";
  const people = trend.source === "bluesky" || trend.people === null ? null : `${compact.format(trend.people)} ${trend.people === 1 ? "person" : "people"} today`;
  return [trend.category && EXPLORE_CATEGORIES[trend.category], people, where].filter(Boolean).join(" · ");
}

function TagPosts({ tag }: { tag: string }) {
  const first = useKept(exploreLoads.tag(tag));
  // The list once it differs from the first page: pages below it, and newer posts that came in while it was read.
  const [grown, setGrown] = useState<{ posts: Post[]; cursor: string | null } | null>(null);
  const [more, setMore] = useState({ busy: false, failed: false });
  const [arrivals, setArrivals] = useState<Post[]>([]);
  const page = grown ?? (first.value && { posts: first.value.posts, cursor: first.value.nextCursor });
  const listed = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => { listed.current = new Set(page?.posts.map((post) => post.id)); });

  const section = useRef<HTMLElement>(null);
  const thin = first.value !== null && first.value.posts.length < FIRST_SCREEN;
  const { offer } = first;
  const loaded = first.value !== null;
  useEffect(() => {
    if (!loaded) return;
    let left = false;
    const look = () => {
      // Not while the reader is elsewhere: another browser tab, or a page opened on top of this one.
      if (document.hidden || section.current?.closest(".page-previous")) return;
      const { key, load } = exploreLoads.tag(tag);
      loadKept(key, load).then((newer) => { if (!left) offer(newer); }).catch(() => undefined);
    };
    const soon = thin ? window.setTimeout(look, LOOK_AGAIN_MS) : 0;
    const timer = window.setInterval(look, NEW_POSTS_MS);
    return () => { left = true; window.clearTimeout(soon); window.clearInterval(timer); };
    // offer only sets state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, thin, tag]);

  // A busy hashtag can have more new posts than one page: the pages between them and the list are read too.
  const { newer } = first;
  useEffect(() => {
    if (!newer) return;
    let left = false;
    const known = listed.current;
    void (async () => {
      const posts = [...newer.posts];
      let { nextCursor } = newer;
      try {
        for (let pages = 1; pages < MOST_NEW_PAGES && nextCursor && known.size && !posts.some((post) => known.has(post.id)) && !left; pages++) {
          const older = await fetchTagPage(tag, nextCursor);
          posts.push(...older.posts);
          nextCursor = older.nextCursor;
        }
      } catch {
        // Those already read are still worth showing.
      }
      if (!left) setArrivals(posts);
    })();
    return () => { left = true; };
  }, [newer, tag]);

  const loadMore = async () => {
    if (!page?.cursor || more.busy) return;
    setMore({ busy: true, failed: false });
    try {
      const next = await fetchTagPage(tag, page.cursor);
      // Newer posts may have joined the list meanwhile: they stay.
      setGrown((now) => {
        const posts = now?.posts ?? page.posts;
        const known = new Set(posts.map((post) => post.id));
        return { posts: [...posts, ...next.posts.filter((post) => !known.has(post.id))], cursor: next.nextCursor };
      });
      setMore({ busy: false, failed: false });
    } catch {
      setMore({ busy: false, failed: true });
    }
  };

  const shownOf = (list: Post[]) => {
    const seen = new Set<string>();
    return list
      .filter((post) => !seen.has(post.id) && Boolean(seen.add(post.id)))
      .map((post) => ({ post, filter: matchedKeywordFilter(post, "Search results") }))
      .filter(({ filter }) => filter?.action !== "drop");
  };
  const posts = shownOf(page?.posts ?? []);
  const rows = posts.map(({ post }) => post);
  const waiting = shownOf(arrivals).map(({ post }) => post);
  const listedNow = new Set(rows.map((post) => post.id));
  // With nothing on screen to move, what arrived is the list.
  if (page && !rows.length && waiting.length) setGrown({ posts: waiting, cursor: newer?.nextCursor ?? null });
  const list = useQuietInsert(rows, waiting.some((post) => !listedNow.has(post.id)) ? waiting : null, (next) => setGrown((now) => ({ posts: next, cursor: (now ?? page)?.cursor ?? null })));
  return (
    <section ref={section}>
      <h2 className={`px-5 pb-2 ${HEADING}`}>Posts tagged #{tag}</h2>
      {posts.length > 0
        ? <div ref={list} className="flex flex-col gap-px border-y border-rule bg-rule">{posts.map(({ post, filter }) => <div key={post.id}><PostCard post={post} keywordFilter={filter} onOpen={() => go(`/post/${post.id}/`)}/></div>)}</div>
        : <div className="px-1.5">{first.error ? <Note onRetry={first.retry}>{first.error}</Note> : <Note>{first.value ? "No recent public posts with this tag were found." : "Finding posts on both networks…"}</Note>}</div>}
      {page?.cursor && <div className="py-4 text-center"><button type="button" disabled={more.busy} onClick={() => void loadMore()} className="text-[13px] font-semibold text-accent disabled:opacity-60">{more.busy ? "Loading…" : more.failed ? "Didn’t load. Try again" : "Show more"}</button></div>}
    </section>
  );
}

function SearchResults({ query, onQuery }: { query: string; onQuery: (query: string) => void }) {
  const found = useLoaded(query, (signal) => searchPeople(query, signal));
  const tag = asTag(query);
  return (
    <div className="px-4">
      {tag && <button type="button" onClick={() => onQuery(`#${tag}`)} className={`mb-4 flex min-h-[48px] w-full items-center gap-3 px-3.5 text-left text-[14px] font-semibold ${LIST}`}><Icon name="hash" size={17}/><span className="min-w-0 flex-1 truncate">Posts tagged #{tag}</span><Icon name="caret-right" size={14} className="text-ink2"/></button>}
      <h2 className={`px-1 pb-2 ${HEADING}`}>People</h2>
      <div className={LIST}>
        {found.error ? <Note onRetry={found.retry}>{found.error}</Note>
          : !found.value ? <Note>Searching the fediverse and Bluesky…</Note>
          : found.value.people.length ? found.value.people.map((person) => <PersonRow key={person.id} person={person}/>)
          : <Note>No people found. Try their full address, such as @name@server or name.bsky.social.</Note>}
      </div>
      {found.value?.partial && <Note onRetry={found.retry}>Part of the search didn’t answer in time.</Note>}
    </div>
  );
}

function CategoryChips({ picked, onPick }: { picked: ExploreCategory | null; onPick: (category: ExploreCategory | null) => void }) {
  const options: [ExploreCategory | null, string][] = [[null, "All"], ...(Object.entries(EXPLORE_CATEGORIES) as [ExploreCategory, string][])];
  return (
    <div role="group" aria-label="Category" className="no-scrollbar mb-4 flex gap-2 overflow-x-auto px-4">
      {options.map(([id, label]) => (
        <button key={label} type="button" aria-pressed={picked === id} onClick={() => onPick(id)} className={`min-h-[36px] flex-none whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold ${picked === id ? "border-ink bg-ink text-bg" : "border-rule bg-surface text-ink"}`}>{label}</button>
      ))}
    </div>
  );
}

const FIRST_POPULAR = 5;

function PopularPosts({ category }: { category: ExploreCategory | null }) {
  const popular = useKept(exploreLoads.popularPosts(category));
  const [all, setAll] = useState(false);
  const posts = (popular.value ?? [])
    .map((entry) => ({ ...entry, filter: matchedKeywordFilter(entry.post, "Discover") }))
    .filter(({ filter }) => filter?.action !== "drop");
  return (
    <section className="pt-5">
      <h2 className={`px-5 pb-2 ${HEADING}`}>Popular posts</h2>
      {posts.length > 0
        ? <div className="flex flex-col gap-px border-y border-rule bg-rule">{posts.slice(0, all ? undefined : FIRST_POPULAR).map(({ post, filter }) => <PostCard key={post.id} post={post} keywordFilter={filter} onOpen={() => go(`/post/${post.id}/`)}/>)}</div>
        : <div className="px-4"><div className={LIST}>{popular.error ? <Note onRetry={popular.retry}>{popular.error}</Note> : <Note>{popular.value ? "No popular posts here yet." : "Loading popular posts…"}</Note>}</div></div>}
      {!all && posts.length > FIRST_POPULAR && <div className="pt-3 text-center"><button type="button" onClick={() => setAll(true)} className="min-h-[36px] text-[13px] font-semibold text-accent">Show more</button></div>}
    </section>
  );
}

function TrendRow({ trend, place, onQuery }: { trend: ExploreTrend; place?: number; onQuery: (query: string) => void }) {
  return (
    <button type="button" onPointerDown={() => trend.tag && prefetchKept([exploreLoads.tag(trend.tag)])} onClick={() => onQuery(trend.tag ? `#${trend.tag}` : trend.name)} className="flex min-h-[52px] w-full items-center gap-3 border-b border-hair px-3.5 py-2 text-left last:border-0">
      {place !== undefined && <span className="w-[22px] shrink-0 font-mono text-[13px] text-ink2">{place}</span>}
      <span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-semibold">{trend.name}</span><span className="block text-[13px] leading-[1.35] text-ink2">{trendDetail(trend)}</span></span>
      {trend.posts !== null && <span className="shrink-0 font-mono text-[10px] text-ink2">{compact.format(trend.posts)} {trend.posts === 1 ? "post" : "posts"}</span>}
    </button>
  );
}

function Browse({ onQuery }: { onQuery: (query: string) => void }) {
  const [category, setCategory] = useState<ExploreCategory | null>(null);
  const trends = useKept(exploreLoads.trends(category));
  const tags = useKept(exploreLoads.popularTags(category));
  // What is trending is listed there; the rest is what people use as much as ever.
  const rising = new Set(trends.value?.map((trend) => trend.name.toLocaleLowerCase()));
  const busy = tags.value?.filter((trend) => !rising.has(trend.name.toLocaleLowerCase())).slice(0, 5) ?? null;
  const people = useKept(exploreLoads.suggested());
  const packs = useKept(exploreLoads.packs());
  // The posts of what is listed are loaded ahead, a few at a time from the top, so a tapped hashtag opens to them.
  const ahead = [...(trends.value ?? []), ...(busy ?? [])].flatMap(({ tag }) => (tag ? [tag] : [])).join(" ");
  useEffect(() => {
    if (ahead) prefetchKept(ahead.split(" ").map((tag) => exploreLoads.tag(tag)));
  }, [ahead]);
  return (
    <>
      <CategoryChips picked={category} onPick={setCategory}/>
      <section className="px-4">
        <h2 className={`px-1 pb-2 ${HEADING}`}>Trending</h2>
        <div className={LIST}>
          {trends.error ? <Note onRetry={trends.retry}>{trends.error}</Note>
            : !trends.value ? <Note>Loading trends…</Note>
            : trends.value.length ? trends.value.map((trend, index) => <TrendRow key={`${trend.source}:${trend.name}`} trend={trend} place={index + 1} onQuery={onQuery}/>)
            : <Note>{category ? `Nothing in ${EXPLORE_CATEGORIES[category]} is trending right now.` : "Nothing is trending yet."}</Note>}
        </div>
      </section>
      {(tags.error || busy === null || busy.length > 0) && <section className="px-4 pt-5">
        <h2 className={`px-1 pb-2 ${HEADING}`}>Popular hashtags</h2>
        <div className={LIST}>
          {tags.error ? <Note onRetry={tags.retry}>{tags.error}</Note>
            : !busy ? <Note>Loading hashtags…</Note>
            : busy.map((trend) => <TrendRow key={trend.name} trend={trend} onQuery={onQuery}/>)}
        </div>
      </section>}
      <PopularPosts key={category ?? "all"} category={category}/>
      <section className="px-4 pt-5">
        <h2 className={`px-1 pb-2 ${HEADING}`}>Suggested for you</h2>
        <div className={LIST}>
          {people.error ? <Note onRetry={people.retry}>{people.error}</Note>
            : !people.value ? <Note>Finding people…</Note>
            : people.value.length ? people.value.map((person) => <PersonRow key={person.id} person={person}/>)
            : <Note>No suggestions right now.</Note>}
        </div>
      </section>
      {packs.value && packs.value.length > 0 && <section className="px-4 pt-5">
        <div className="flex items-center justify-between px-1 pb-2"><h2 className={HEADING}>Starter packs</h2><button type="button" onClick={() => go("/starter-packs/")} className="text-[12px] font-semibold text-accent">See all</button></div>
        <div className={LIST}>
          {packs.value.slice(0, 4).map((pack) => (
            <button key={pack.uri} type="button" onClick={() => go(packPath(pack.uri))} className="flex min-h-[58px] w-full items-center gap-3 border-b border-hair px-3.5 text-left last:border-0">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] bg-chip text-ink2"><Icon name="users-three" size={18}/></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{pack.name}</span><span className="block truncate text-[12px] text-ink2">{[pack.members === null ? null : `${pack.members} people`, pack.curatorHandle && `by ${pack.curatorHandle}`].filter(Boolean).join(" · ")}</span></span>
            </button>
          ))}
        </div>
      </section>}
    </>
  );
}

const asTyped = (query: string) => query.trim().replace(/\s+/g, " ").slice(0, 100);

/**
 * Explore for a signed-in account: trending topics, popular hashtags and popular posts by
 * category, suggested people and starter packs, and search. People come from the whole fediverse and Bluesky's network; posts are found by hashtag, among those that reached Memory.
 */
export default function LiveExplore({ query, onQuery }: { query: string; onQuery: (query: string) => void }) {
  const typed = asTyped(query);
  const [settled, setSettled] = useState(typed);
  // Something tapped opens at once; only typing waits for a pause.
  const open = (picked: string) => {
    setSettled(asTyped(picked));
    onQuery(picked);
  };
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(typed), TYPING_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [typed]);

  if (!typed) return <Browse onQuery={open}/>;
  if (typed.length < 2 || typed === "#") return <div className="px-1.5"><Note>Type at least two characters.</Note></div>;
  if (settled !== typed) return <div className="px-1.5"><Note>Searching…</Note></div>;
  const tag = typed.startsWith("#") ? asTag(typed) : null;
  return tag ? <TagPosts key={tag} tag={tag}/> : <SearchResults key={typed} query={typed} onQuery={open}/>;
}
