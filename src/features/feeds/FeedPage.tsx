import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import type { Router } from "framework7/types";
import Icon from "../../components/ui/Icon";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import Screen from "../../components/Screen";
import Avatar from "../../components/ui/Avatar";
import { personPath } from "../../lib/api/accounts";
import { MemoryApiRequestError } from "../../lib/api/client";
import { feedLoads, fetchFeedPosts, isFeedUri, unnamed, type FeedPosts, type FeedStatus } from "../../lib/api/feeds";
import { buildOnPath, ownFeedPath, publishedFeed, useOwnFeeds } from "../../lib/api/ownFeeds";
import { loadKept, peekKept } from "../../lib/api/kept";
import { CHANGE_EVENT as KEYWORD_FILTERS_CHANGE } from "../../lib/api/keywordFilterSync";
import { useSignedInUserId } from "../../lib/api/session";
import type { Post } from "../../lib/api/types";
import { FeedTakingFeedback } from "../../lib/feedFeedback";
import { feedMaker, feedReach } from "../../lib/feedText";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import { go, goBackToOpener, openPost } from "../../lib/nav";
import { lookData } from "../../lib/quickLook";
import { useKnownToFeeds } from "../../lib/knownToFeeds";
import { takeOver } from "../../lib/quietInsert";
import { FILTERED_AS } from "../../lib/useFeedPreview";
import { useKept } from "../../lib/useKept";
import { useProfileAhead } from "../../lib/profileAhead";
import { usePinnedFeeds } from "../../lib/usePinnedFeeds";
import { useQuietTimeline } from "../../lib/useQuietTimeline";
import { FeedPicture, Note } from "./FeedParts";
import { FEED_ACTION, FeedBanner, FeedTabs, RulesOrder, RulesSide } from "./OwnFeedParts";
import WholeHandle from "./WholeHandle";

/** Posts on their way to Memory are looked for again this many times, waiting longer each time. */
const LOOKS_AGAIN = 3;
const LOOK_AGAIN_MS = 4000;
/** Pages without a post to show, because of blocks and filters, read in one go. */
const EMPTY_PAGES = 4;

const drops = (post: Post) => matchedKeywordFilter(post, FILTERED_AS)?.action === "drop";

type Grown = { posts: Post[]; cursor: string | null };

/** What the page around a feed's posts can ask of them: scrolling to its end, or pulling it down. */
export type FeedPostsHandle = { loadMore: () => void; refresh: (done?: () => void) => void };

/** A followed feed's posts in its own order, on its page and on Home. */
export function Posts({ uri, personal, timely, ref }: { uri: string; personal: boolean; timely?: boolean; ref?: Ref<FeedPostsHandle> }) {
  // A preview read the feed without naming anyone: that shows at once, until the feed has answered who opened it.
  const standIn = () => {
    const read = personal ? peekKept<FeedPosts>(feedLoads.posts(uri, false).key)?.value : null;
    return read?.status === "ok" && read.posts.length ? unnamed(read) : null;
  };
  return <SourcePosts loads={{ ...feedLoads.posts(uri, personal), standIn }} next={(cursor) => fetchFeedPosts(uri, personal, cursor)} timely={timely} empty={(status, onRetry) => <StatusNote status={status} personal={personal} onRetry={onRetry}/>} ref={ref}/>;
}

type SourceProps = {
  /** The first page, as it is kept. Another key is another feed: give the component that key too. */
  loads: { key: string; load: () => Promise<FeedPosts>; standIn?: () => FeedPosts | null };
  /** The page that follows. */
  next: (cursor: string) => Promise<FeedPosts>;
  /** What stands in the place of a feed without posts. */
  empty: (status: FeedStatus, onRetry: () => void) => ReactNode;
  /** Whether the newest come first, so that new posts go in at the top while it is read. */
  timely?: boolean;
  ref?: Ref<FeedPostsHandle>;
};

/** The posts of any feed, page by page, in the order they come. */
export function SourcePosts({ loads, next: nextPage, empty, timely = true, ref }: SourceProps) {
  const first = useKept(loads);
  // The list once it differs from the first page: pages below it, and newer posts that came in while it was read.
  const [grown, setGrown] = useState<Grown | null>(null);
  /** What the feed's server said last, once it was asked again: why an empty feed is empty. */
  const [latest, setLatest] = useState<FeedStatus | null>(null);
  const [more, setMore] = useState<"idle" | "busy" | "failed" | "expired">("idle");
  const [looks, setLooks] = useState(0);
  const [arriving, setArriving] = useState<number | null>(null);
  const [, setFilterRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setFilterRevision((value) => value + 1);
    window.addEventListener(KEYWORD_FILTERS_CHANGE, refresh);
    return () => window.removeEventListener(KEYWORD_FILTERS_CHANGE, refresh);
  }, []);
  // Once the feed has answered the reader, what follows a stand-in is what follows that answer.
  const page = grown ?? (first.value && { posts: first.value.posts, cursor: first.stoodIn && first.newer?.status === "ok" ? first.newer.nextCursor : first.value.nextCursor });

  const loading = useRef(false);
  const loadMore = async () => {
    if (!page?.cursor || loading.current) return;
    loading.current = true;
    setMore("busy");
    const from = page.cursor;
    // The list may be read anew meanwhile: what follows the old one then says nothing about it.
    const unlessNew = (now: Grown | null, next: Grown) => ((now ?? page).cursor === from ? next : now);
    try {
      let cursor: string | null = from;
      const found: Post[] = [];
      for (let pages = 0; pages < EMPTY_PAGES && cursor && !found.some((post) => !drops(post)); pages++) {
        const next = await nextPage(cursor);
        if (next.status !== "ok") throw new Error(next.status);
        found.push(...next.posts);
        cursor = next.nextCursor;
      }
      setGrown((now) => {
        const posts = now?.posts ?? page.posts;
        const known = new Set(posts.map((post) => post.id));
        return unlessNew(now, { posts: [...posts, ...found.filter((post) => !known.has(post.id))], cursor });
      });
      setMore("idle");
    } catch (error) {
      // The place in the feed is no longer known: the list ends here until the feed is opened again.
      const lost = error instanceof MemoryApiRequestError && error.status === 400;
      if (lost) setGrown((now) => unlessNew(now, { posts: now?.posts ?? page.posts, cursor: null }));
      // A feed by reactions is put in order when it is opened, and that is only kept for a while.
      setMore(lost && !timely ? "expired" : "failed");
    } finally {
      loading.current = false;
    }
  };

  const [stale, setStale] = useState(false);
  /** Starts over: what an earlier refresh found, such as nothing, would hide the new answer. */
  const retry = () => {
    setGrown(null);
    setLatest(null);
    setStale(false);
    first.retry();
  };

  const refresh = async (done?: () => void) => {
    if (!first.value) {
      retry();
      done?.();
      return;
    }
    try {
      const newest = await loadKept(loads.key, loads.load);
      // A server that doesn't answer takes nothing off the page.
      const failed = newest.status !== "ok" && Boolean(page?.posts.length);
      setStale(failed);
      setLatest(newest.status);
      if (!failed) {
        setGrown({ posts: newest.posts, cursor: newest.nextCursor });
        setArriving(newest.arriving);
        setMore("idle");
      }
    } catch {
      setStale(true);
    } finally {
      done?.();
    }
  };
  useImperativeHandle(ref, () => ({
    // After a page that didn't load, the button asks again, not every touch of the scroll.
    loadMore: () => { if (more === "idle") void loadMore(); },
    refresh: (done) => void refresh(done),
  }));

  const seen = new Set<string>();
  const posts = (page?.posts ?? [])
    .filter((post) => !seen.has(post.id) && Boolean(seen.add(post.id)))
    .map((post) => ({ post, filter: matchedKeywordFilter(post, FILTERED_AS) }))
    .filter(({ filter }) => filter?.action !== "drop");
  const onTheirWay = arriving ?? first.value?.arriving ?? 0;
  const list = useQuietTimeline({
    key: first.value && (timely || !posts.length) ? loads.key : null,
    rows: posts.map(({ post }) => post),
    load: async (cursor) => {
      if (cursor) return nextPage(cursor);
      const newest = await loadKept(loads.key, loads.load);
      setLooks((count) => count + 1);
      setLatest(newest.status);
      setArriving(newest.arriving);
      return newest;
    },
    hides: drops,
    given: first.newer,
    // A feed's own server decides what is in it, so Memory can't tell when it has something new: it is asked in turn.
    soonMs: onTheirWay > 0 && looks < LOOKS_AGAIN ? LOOK_AGAIN_MS * (looks + 1) : undefined,
    onInsert: (rows) => setGrown((now) => {
      const before = now ?? page;
      return { posts: takeOver(before?.posts ?? [], rows), cursor: before?.cursor ?? null };
    }),
  });

  if (posts.length) return (
    <>
      {stale && <Note onRetry={() => void refresh()}><Trans>Newer posts didn’t load.</Trans></Note>}
      <div ref={list}><PostList>{posts.map(({ post, filter }) => <div key={post.id} data-post-row><PostCard post={post} keywordFilter={filter} filterContext={FILTERED_AS} onOpen={() => openPost(post)}/></div>)}</PostList></div>
      {more === "expired" && <div className="flex flex-col items-center gap-1 px-5 py-4 text-center text-[13.5px] text-ink2"><Trans>The order has changed since you opened this feed.</Trans><button type="button" onClick={(event) => { event.currentTarget.closest(".page-content")?.scrollTo(0, 0); void refresh(); }} className="min-h-11 px-4 text-[14px] font-semibold text-accent"><Trans>Start again at the top</Trans></button></div>}
      {page?.cursor && <div className="py-4 text-center"><button type="button" disabled={more === "busy"} onClick={() => void loadMore()} className="min-h-[36px] text-[13px] font-semibold text-accent disabled:opacity-60">{more === "busy" ? t`Loading…` : more === "failed" ? t`Didn’t load. Try again` : t`Show more`}</button></div>}
    </>
  );
  if (first.error) return <Note onRetry={retry}>{first.error}</Note>;
  if (!first.value) return <Note><Trans>Opening the feed…</Trans></Note>;
  if (onTheirWay > 0 && looks < LOOKS_AGAIN) return <Note><Trans>Bringing in this feed’s posts…</Trans></Note>;
  if (page?.cursor) return <div className="py-6 text-center"><button type="button" disabled={more === "busy"} onClick={() => void loadMore()} className="min-h-[36px] text-[13px] font-semibold text-accent disabled:opacity-60">{more === "busy" ? t`Loading…` : t`Look further back`}</button></div>;
  if (stale) return <Note onRetry={() => void refresh()}><Trans>Newer posts didn’t load.</Trans></Note>;
  return empty(latest ?? first.value.status, retry);
}

/** Why a feed shows nothing. */
function StatusNote({ status, personal, onRetry }: { status: FeedStatus; personal: boolean; onRetry: () => void }) {
  if (status === "gone") return <Note><Trans>This feed no longer exists.</Trans></Note>;
  if (status === "members") return <Note><Trans>Only members of this community can see its posts, in the community’s own app.</Trans></Note>;
  if (status === "unavailable") return <Note onRetry={onRetry}><Trans>This feed’s server didn’t answer.</Trans></Note>;
  if (status === "sign-in") return personal
    ? <Note onRetry={onRetry}><Trans>This feed didn’t recognize your account. It needs the Bluesky side of your account to be set up.</Trans></Note>
    : <Note><Trans>This feed picks posts for each reader, and you chose not to let feeds know it’s you.</Trans> <button type="button" onClick={() => go("/settings/")} className="font-semibold text-accent"><Trans>Open Settings</Trans></button></Note>;
  return <Note onRetry={onRetry}><Trans>Nothing in this feed right now.</Trans></Note>;
}

/** One custom feed: what it is, who made it, following it, and its posts in the feed's own order. */
export default function FeedPage({ f7route }: { f7route?: Router.Route }) {
  const uri = f7route?.query?.uri ?? "";
  const accountId = useSignedInUserId();
  return (
    <Screen ownHeader contentClassName="pb-[calc(68px+env(safe-area-inset-bottom))]">
      {!isFeedUri(uri) ? <><Header title={t`Feed`}/><Note><Trans>This isn’t the address of a feed.</Trans></Note></>
        : accountId === null ? <><Header title={t`Feed`}/><Note><Trans>Sign in to open feeds.</Trans></Note></>
        : <OpenFeed key={`${accountId} ${uri}`} uri={uri}/>}
    </Screen>
  );
}

export function Header({ title, back = "/feeds/", action }: { title: string; /** Where Back goes when nothing was open before. */ back?: string; action?: ReactNode }) {
  return <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-rule bg-surface px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+12px)]"><button type="button" aria-label={t`Back`} onClick={() => goBackToOpener(back)} className="grid h-8.5 w-8.5 place-items-center rounded-full bg-chip"><Icon name="arrow-left" size={18}/></button><span className="min-w-0 flex-1 truncate font-mono text-[11px] uppercase tracking-wider text-ink2">{title}</span>{action}</header>;
}

const NOT_OURS = { rules: null, people: new Map(), bannerUrl: null } as const;

function OpenFeed({ uri }: { uri: string }) {
  const info = useKept(feedLoads.info([uri]));
  const feed = info.value?.[0] ?? null;
  const { followed: feeds, pinned, pending, error, follow, pin } = usePinnedFeeds();
  const followed = feeds.includes(uri);
  const onHome = pinned.includes(uri);
  const saving = pending.includes(uri);
  const known = useKnownToFeeds();
  // Its banner and what is in it, which ATProto has no place for: only for a feed made in Paper.
  const { rules, people, bannerUrl } = useKept(publishedFeed(uri)).value ?? NOT_OURS;
  const [tab, setTab] = useState<"posts" | "rules">("posts");
  const own = useOwnFeeds().feeds?.find(({ publishedAs }) => publishedAs === uri);
  useProfileAhead(feed?.creator.did);
  return (
    <>
      <Header title={feed?.name ?? t`Feed`}/>
      <FeedBanner src={bannerUrl}>{(banner) => <>
      <section className={`relative px-5 pb-4 ${banner ? "-mt-9" : "pt-5"} ${rules ? "" : "border-b border-rule"}`}>
        <div className="flex items-end justify-between gap-3">
          <FeedPicture feed={feed} iconSize={26} className={`h-17 w-17 shrink-0 rounded-2xl ${banner ? "shadow-[0_0_0_3px_var(--bg)]" : ""}`}/>
          <div className="mb-1 flex flex-wrap justify-end gap-2">
          {followed && <button type="button" aria-pressed={onHome} disabled={saving} onClick={() => void pin(uri, !onHome)} className={`flex items-center gap-1.5 rounded-full border border-rule px-3.5 py-2 text-xs font-semibold disabled:opacity-60 ${onHome ? "bg-chip text-ink2" : "bg-surface text-ink"}`}><Icon name={onHome ? "check" : "plus"} size={14}/>{onHome ? t`On Home` : t`Add to Home`}</button>}
          {own && !followed ? <button type="button" onClick={() => go(ownFeedPath(own.id))} className="rounded-full border border-rule bg-surface px-4 py-2 text-xs font-semibold"><Trans>Your feed</Trans></button>
          : <button type="button" aria-pressed={followed} disabled={saving} onClick={() => void follow(uri, !followed)} className={`rounded-full border px-4 py-2 text-xs font-semibold disabled:opacity-60 ${followed ? "border-rule bg-chip text-ink2" : "border-accent bg-accent text-white"}`}>{followed ? t`Following` : t`Follow feed`}</button>}
          </div>
        </div>
        {error && <p role="alert" className="mt-2 text-[13px] text-danger">{error}</p>}
        <h1 className="mt-3 font-serif text-[27px] font-semibold tracking-tight">{feed?.name ?? (info.value ? t`Unknown feed` : info.error ? t`Feed` : t`Loading…`)}</h1>
        {feed && <>
          <p className="mt-1 font-mono text-[10px] text-ink2">{[feed.madeWith === "paper" ? t`Made with Paper` : null, feed.service, feedReach(feed)].filter(Boolean).join(" · ")}</p>
          {feed.description && <p className="mt-3 whitespace-pre-line break-words text-[13px] leading-relaxed">{feed.description}</p>}
          <button type="button" onClick={() => go(personPath(feed.creator.did))} data-look={lookData({ kind: "person", id: feed.creator.did })} className="mt-3.5 flex w-full min-w-0 items-center gap-2.5 text-left">
            <Avatar name={feedMaker(feed)} src={feed.creator.avatarUrl ?? undefined} size={36}/>
            <span className="min-w-0 flex-1">
              <span className={`block text-[13px] text-ink2 ${feed.creator.name ? "truncate" : "[overflow-wrap:anywhere]"}`}><Trans>Created by <span className="font-semibold text-ink">{feedMaker(feed)}</span></Trans></span>
              {feed.creator.name && feed.creator.handle && <WholeHandle handle={`@${feed.creator.handle}`} className="block text-xs text-ink2"/>}
            </span>
          </button>
        </>}
        {rules && <div className="mt-4"><FeedTabs tabs={[["posts", t`Posts`], ["rules", t`What’s in it`]]} tab={tab} onTab={setTab}/></div>}
      </section>
      </>}</FeedBanner>
      {rules && tab === "rules" ? <div className="flex flex-col gap-6 px-5 pb-6">
        <RulesSide rules={rules} side="include" people={people}/>
        <RulesOrder order={rules.order}/>
        {!own && <section className="flex flex-col gap-2.5">
          <p className="text-[14px] leading-[1.45] text-ink2"><Trans>Start a feed of your own with the same names and people, and change it as you like.</Trans></p>
          <button type="button" onClick={() => go(buildOnPath(uri))} className={`${FEED_ACTION} max-w-[220px]`}><Icon name="plus" size={15}/><Trans>Build on it</Trans></button>
        </section>}
      </div> : <FeedTakingFeedback value={known && feed?.takesFeedback ? uri : null}><Posts key={String(known)} uri={uri} personal={known} timely={!rules || rules.order === "newest"}/></FeedTakingFeedback>}
    </>
  );
}
