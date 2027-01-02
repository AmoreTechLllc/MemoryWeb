import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useCallback, useEffect, useRef, useState, type Ref } from "react";
import { createPortal } from "react-dom";
import { go, openPost } from "../../lib/nav";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import Screen from "../../components/Screen";
import { useShell } from "../../components/shell";
import {
  feedLabel,
  feedTabs,
  heroStories,
  mates,
  postsForFeed,
} from "../../mocks/home";
import { posts } from "../../mocks/posts";
import FeedTabs from "./FeedTabs";
import HeroCarousel from "./HeroCarousel";
import StoryRings from "./StoryRings";
import { seenKey } from "./seenKey";
import StoryViewer from "./StoryViewer";
import TodayDeck from "./TodayDeck";
import { todayPosts } from "./todayPosts";
import ComposeFab from "../../components/ComposeFab";
import { useSettingEnabled } from "../../lib/settings";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import { useSignedInUserId } from "../../lib/api/session";
import { LIVE_FEED_TABS } from "../../lib/api/feed";
import Icon from "../../components/ui/Icon";
import { prefetchExplore } from "../../lib/api/exploreLoads";
import { MODERATION_CHANGED_EVENT } from "../../lib/api/client";
import { FEEDS_STALE_EVENT, fetchFeedPage } from "../../lib/api/feed";
import type { Mate, Post } from "../../lib/api/types";
import { actorImageUrl, currentProfileHandle, currentProfileName, useCurrentProfile } from "../../lib/api/profile";
import { useNews } from "../../lib/useNews";
import { useOnScreen } from "../../lib/useOnScreen";
import { keepPlace, useQuietTimeline } from "../../lib/useQuietTimeline";
import { useAwaySince } from "../../lib/lastLooked";
import { useHeroSlides } from "./useHeroSlides";
import { useLiveFeed, type LiveFeedState } from "./useLiveFeed";
import { useLiveStories } from "./useLiveStories";
import { useAwayPosts } from "./useAwayPosts";
import { Posts as FeedPosts, type FeedPostsHandle } from "../feeds/FeedPage";
import { useKnownToFeeds } from "../../lib/knownToFeeds";
import { useFeedsNamed } from "../../lib/useFeedsNamed";
import { usePinnedFeeds } from "../../lib/usePinnedFeeds";
import { useOwnFeeds } from "../../lib/api/ownFeeds";
import { OwnFeedPosts } from "../feeds/OwnFeedPage";
import { FeedTakingFeedback } from "../../lib/feedFeedback";
import { isFeedUri, type CustomFeed } from "../../lib/api/feeds";
import { useAllChecked } from "../../lib/mediaChecks";

/** Posts whose pictures are looked into for the Today row; the feed asks about the others as they come near the screen. */
const TODAY_ASKED = 8;

const TODAY_FEED = LIVE_FEED_TABS.find((tab) => tab.id === "everything") ?? null;
/** Whole networks always have something new: Today is read again this often at most. */
const TODAY_MS = 60_000;

/** Asks the app to show sign-in again (App listens for this). */
function requestSignIn() {
  window.dispatchEvent(new Event("paper:sign-in"));
}

function FeedNotice({ icon, title, detail, action }: { icon: string; title: string; detail: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="mx-5 my-8 flex flex-col items-center rounded-2xl border border-rule bg-surface px-6 py-8 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-chip text-ink2"><Icon name={icon} size={24} /></span>
      <h2 className="mt-4 font-serif text-xl font-semibold">{title}</h2>
      <p className="mt-1 max-w-70 text-sm leading-relaxed text-ink2">{detail}</p>
      {action && <button type="button" onClick={action.onClick} className="mt-4 rounded-full border border-rule px-4 py-2 text-[13px] font-semibold text-ink">{action.label}</button>}
    </div>
  );
}

function LiveFeedStatus({ tabId, comingSoon, state, onRetry }: { tabId: string; comingSoon?: string; state: LiveFeedState | null; onRetry: () => void }) {
  if (comingSoon || !state) return <FeedNotice icon="sparkle" title={t`Coming soon`} detail={comingSoon ?? t`This feed isn't connected yet.`} />;
  if (state.status === "loading") return <p className="px-5 py-10 text-center text-sm text-ink2"><Trans>Loading posts…</Trans></p>;
  if (state.status === "signed-out") return <FeedNotice icon="lock-key" title={t`You're signed out`} detail={t`Your session ended. Sign in again to see your feed.`} action={{ label: t`Sign in`, onClick: requestSignIn }} />;
  if (state.status === "error") return <FeedNotice icon="warning" title={t`Can't load your feed`} detail={state.error ?? t`Something went wrong.`} action={{ label: t`Try again`, onClick: onRetry }} />;
  if (state.posts.length === 0) {
    return tabId === "following"
      ? <FeedNotice icon="users" title={t`Nothing here yet`} detail={t`Posts from people you follow show up here. Follow people from Search or a starter pack.`} />
      : tabId === "foryou"
      ? <FeedNotice icon="hash" title={t`Nothing here yet`} detail={t`Follow people and hashtags from Search, and their posts show up here.`} />
      : <FeedNotice icon="rss" title={t`No posts yet`} detail={t`Nothing has reached this feed yet. Pull down to check again.`} />;
  }
  return null;
}

/** The tabs before the feeds an account put on Home; whole networks come after them. */
const TABS_BEFORE_FEEDS = 2;

/** A feed put on Home: only its posts. What it is and who made it are on its own page, in Feeds. */
function PinnedFeed({ feed, ref }: { feed: CustomFeed; ref: Ref<FeedPostsHandle> }) {
  const known = useKnownToFeeds();
  return <div className="pt-3.5"><FeedTakingFeedback value={known && feed.takesFeedback ? feed.uri : null}><FeedPosts key={String(known)} uri={feed.uri} personal={known} ref={ref}/></FeedTakingFeedback></div>;
}

/** A feed the account made has an id of its own kind, never that of another tab. */
const ownTab = (id: string) => `own:${id}`;

const NONE_SEEN: ReadonlySet<string> = new Set();

export default function HomePage() {
  const showStoryPreviews = useSettingEnabled("story-home", true);
  const { platform, openDrawer } = useShell();
  // Signed in, Home shows the account's live feed; signed out, it shows Paper's sample posts (as Profile does).
  const accountId = useSignedInUserId();
  const liveAccount = accountId !== null;
  const { pinned, unread: pinnedUnread, reload: reloadPinned } = usePinnedFeeds();
  const { feeds: pinnedFeeds, error: namesUnread, retry: retryNames } = useFeedsNamed(pinned.filter(isFeedUri));
  const { feeds: madeFeeds, reload: reloadOwn } = useOwnFeeds();
  const ownFeeds = madeFeeds?.filter(({ onHome }) => onHome) ?? [];
  const tabs = liveAccount
    ? [...LIVE_FEED_TABS.slice(0, TABS_BEFORE_FEEDS), ...ownFeeds.map(({ id, name }) => ({ id: ownTab(id), label: name, topic: false })), ...pinnedFeeds.map(({ uri, name }) => ({ id: uri, label: name, topic: false })), ...LIVE_FEED_TABS.slice(TABS_BEFORE_FEEDS)]
    : feedTabs;
  const [feed, setFeed] = useState(liveAccount ? "following" : "friends");
  // Both are only for the account they were for: another one can sign in while this page is open.
  const [seenBy, setSeenBy] = useState<{ account: number | null; keys: ReadonlySet<string> }>({ account: accountId, keys: new Set() });
  const seen = seenBy.account === accountId ? seenBy.keys : NONE_SEEN;
  // The people as they were when it opened: the row can be read again meanwhile.
  const [opened, setViewer] = useState<{ account: number | null; index: number; mates: Mate[] } | null>(null);
  const viewer = opened?.account === accountId ? opened : null;
  const [, setFilterRevision] = useState(0);
  useEffect(() => { const refresh = () => setFilterRevision((value) => value + 1); window.addEventListener("paper-keyword-filters-change", refresh); return () => window.removeEventListener("paper-keyword-filters-change", refresh); }, []);

  const radius = platform === "ios" ? 34 : 32;
  // After signing in or out, a tab of the other set of tabs falls back to the first tab.
  const tab = tabs.find((t) => t.id === feed) ?? tabs[0];
  const pinnedFeed = liveAccount ? pinnedFeeds.find(({ uri }) => uri === tab.id) ?? null : null;
  const ownFeed = liveAccount ? ownFeeds.find(({ id }) => ownTab(id) === tab.id) ?? null : null;
  const feedPosts = useRef<FeedPostsHandle>(null);
  const liveTab = liveAccount && !pinnedFeed && !ownFeed ? LIVE_FEED_TABS.find((t) => t.id === tab.id) ?? LIVE_FEED_TABS[0] : null;
  const { state: liveState, loadMore, refresh, insert } = useLiveFeed(liveTab, accountId);
  // Once Home has its posts, Explore's first lists are loaded too, so it opens with them.
  const homeReady = liveAccount && liveState?.status === "ready";
  useEffect(() => {
    if (!homeReady) return;
    const timer = window.setTimeout(prefetchExplore, 1500);
    return () => window.clearTimeout(timer);
  }, [homeReady, accountId]);
  // Today draws on everything the account reads, whichever tab is open; signed out, on the samples.
  const { state: todayState, refresh: refreshToday, insert: insertToday } = useLiveFeed(liveAccount ? TODAY_FEED : null, accountId);
  const today = todayPosts(useAllChecked(liveAccount ? (todayState?.status === "ready" ? todayState.posts : []) : posts, TODAY_ASKED));
  // New posts for Today are read as they come in while Home is open, and wait while the row is on screen: its cards
  // don't change under the reader.
  const top = useRef<HTMLDivElement>(null);
  const below = useRef<HTMLDivElement>(null);
  const topOnScreen = useOnScreen(top);
  const belowOnScreen = useOnScreen(below);
  const waitingToday = useRef<{ account: number | null; posts: Post[] } | null>(null);
  const showWaitingToday = useCallback(() => {
    const waiting = waitingToday.current;
    waitingToday.current = null;
    if (waiting && waiting.account === accountId) insertToday(waiting.posts);
  }, [accountId, insertToday]);
  // Those waiting were read before whom the reader hides or follows changed.
  useEffect(() => {
    const drop = () => { waitingToday.current = null; };
    window.addEventListener(FEEDS_STALE_EVENT, drop);
    window.addEventListener(MODERATION_CHANGED_EVENT, drop);
    return () => {
      window.removeEventListener(FEEDS_STALE_EVENT, drop);
      window.removeEventListener(MODERATION_CHANGED_EVENT, drop);
    };
  }, []);
  const holdToday = topOnScreen && today.length > 0;
  useEffect(() => { if (!holdToday) showWaitingToday(); }, [holdToday, showWaitingToday]);
  useNews(liveAccount && todayState?.status === "ready" && (topOnScreen || belowOnScreen) ? { feed: "everything" } : null, TODAY_MS, top, async (still) => {
    if (!TODAY_FEED) return;
    const { posts: newer } = await fetchFeedPage(TODAY_FEED);
    if (!still()) return;
    waitingToday.current = { account: accountId, posts: newer };
    if (!holdToday) showWaitingToday();
  });
  // The carousel is read again in the same way. It also waits while an episode started in it plays.
  const hero = useRef<HTMLDivElement>(null);
  const heroOnScreen = useOnScreen(hero);
  const [heroPlaying, setHeroPlaying] = useState(false);
  const { slides, revision: slidesRevision, refresh: refreshSlides } = useHeroSlides(accountId, hero, heroOnScreen || topOnScreen || belowOnScreen, heroOnScreen, heroPlaying);
  // Signed in, the row is what useLiveStories reads (anyone else's stories are on their profile); signed out, it is
  // Paper's sample row.
  const { mates: liveMates, own: ownStories, seen: markLiveSeen, refresh: refreshStories } = useLiveStories(accountId, showStoryPreviews);
  const { session, profile } = useCurrentProfile();
  const me = session && ownStories ? { name: currentProfileName(profile, session), avatar: actorImageUrl(profile?.icon), handle: currentProfileHandle(profile, session) } : undefined;
  const refreshAll = useCallback((done?: () => void) => {
    refreshStories();
    refreshToday();
    refreshSlides();
    // Without these an account's feeds have no tab, and nothing else asks for them again.
    if (pinnedUnread) reloadPinned();
    if (namesUnread) retryNames();
    // One may have been made or changed on another device.
    reloadOwn();
    if (feedPosts.current) feedPosts.current.refresh(done);
    else refresh(done);
  }, [refresh, refreshToday, refreshSlides, refreshStories, pinnedUnread, reloadPinned, namesUnread, retryNames, reloadOwn]);
  const filterContext = tab.id === "friends" || tab.id === "following" || tab.id === "foryou" ? "Home feed" : tab.id === "discover" ? "Discover" : "Subscribed feeds";
  const sourcePosts = liveAccount ? (liveState?.status === "ready" ? liveState.posts : []) : postsForFeed(tab.id);
  // Back on Following after an hour or more: what was posted in between, from across that time, goes above it.
  const onFollowing = liveTab?.id === "following";
  const { since: awaySince, close: closeAway } = useAwaySince(accountId, onFollowing);
  const found = useAwayPosts(accountId, awaySince, onFollowing && liveState?.status === "ready" ? liveState.posts : null, below);
  const missed = (onFollowing ? found : []).map((post) => ({ post, filter: matchedKeywordFilter(post, filterContext) })).filter(({ filter }) => filter?.action !== "drop");
  // Shown above, they aren't shown a second time further down.
  const above = new Set(missed.map(({ post }) => post.id));
  const list = sourcePosts.filter((post) => !above.has(post.id)).map((post) => ({ post, filter: matchedKeywordFilter(post, filterContext) })).filter(({ filter }) => filter?.action !== "drop");

  const timeline = useQuietTimeline({
    key: liveTab && liveState?.status === "ready" ? `${accountId}:${liveTab.id}` : null,
    rows: liveAccount ? list.map(({ post }) => post) : [],
    load: (cursor) => (liveTab ? fetchFeedPage(liveTab, cursor) : Promise.resolve({ posts: [], nextCursor: null })),
    hides: (post) => matchedKeywordFilter(post, filterContext)?.action === "drop",
    news: liveTab && !liveTab.comingSoon ? { feed: liveTab.id as "following" | "foryou" | "everything" | "fediverse" | "bluesky" } : undefined,
    onInsert: insert,
  });

  const storyMates = !liveAccount ? mates : [
    ...(me && ownStories?.length ? [{ ...me, id: "own", own: true, fresh: false, frames: ownStories }] : []),
    ...(liveMates ?? []),
  ];
  const markSeen = useCallback((id: string) => {
    const mate = viewer?.mates.find((m) => m.id === id);
    if (!mate || mate.own) return;
    setSeenBy((prev) => {
      const keys = prev.account === accountId ? prev.keys : NONE_SEEN;
      return keys.has(seenKey(mate)) ? prev : { account: accountId, keys: new Set(keys).add(seenKey(mate)) };
    });
    if (liveAccount) markLiveSeen(mate);
  }, [viewer, accountId, liveAccount, markLiveSeen]);
  const closeViewer = useCallback(() => setViewer(null), []);

  return (
    <Screen
      ownHeader
      edgeToEdge
      fab={<ComposeFab platform={platform} />}
      // Always on: Framework7 sets these up once when the page opens, and signing in can come later.
      // Both do nothing while signed out.
      onPullRefresh={refreshAll}
      onReachEnd={() => (feedPosts.current ? feedPosts.current.loadMore() : loadMore())}
    >
      <div ref={hero} className="relative z-[2]">
        <HeroCarousel
          items={liveAccount ? slides : heroStories}
          revision={slidesRevision}
          radius={radius}
          onMenu={openDrawer}
          onBell={() => go("/activity/")}
          onSearch={() => go("/search/")}
          onOpen={(h) => (h.post ? openPost(h.post) : go(`/post/${h.postId ?? "p1"}/`))}
          onPlaying={setHeroPlaying}
        />
      </div>

      {/* Slides up under the rounded bottom of the hero */}
      <div
        ref={top}
        className="relative z-[1] bg-surface"
        style={{ marginTop: -radius, paddingTop: radius }}
      >
        {showStoryPreviews && (me || storyMates.length > 0) && <StoryRings mates={storyMates} seen={seen} onOpen={(index) => setViewer({ account: accountId, index, mates: storyMates })} me={me} onNew={() => go("/story/new/")} />}
        {today.length > 0 && <TodayDeck posts={today} onOpen={openPost} />}
      </div>

      {/* The page colour shows between and below the cards, down past the floating tab bar */}
      <div ref={below} className="-mb-32 min-h-[60vh] bg-bg pb-32">
      <FeedTabs tabs={tabs} active={tab.id} onPick={setFeed} />

      {!liveAccount && (
        <div className="mx-5 mt-4 flex items-center gap-3 rounded-xl border border-rule bg-chip/50 px-3.5 py-2.5">
          <span className="min-w-0 flex-1 text-[12.5px] leading-[1.4] text-ink2"><Trans>You're not signed in, so these are sample posts.</Trans></span>
          <button type="button" onClick={requestSignIn} className="shrink-0 rounded-full border border-rule bg-surface px-3 py-1 text-[12px] font-semibold text-ink"><Trans>Sign in</Trans></button>
        </div>
      )}

      {pinnedFeed && accountId !== null ? <PinnedFeed key={`${accountId} ${pinnedFeed.uri}`} feed={pinnedFeed} ref={feedPosts}/> : ownFeed ? <div className="pt-3.5"><OwnFeedPosts key={`${accountId} ${ownFeed.id}`} feed={ownFeed} ref={feedPosts}/></div> : <div className="flex items-baseline justify-between gap-3 px-5 pb-2 pt-[15px]">
        <span className="font-mono text-[11px] uppercase tracking-[0.05em] text-ink2">
          {liveTab ? `${liveTab.label} · ${liveTab.description}` : feedLabel(tab)}
        </span>
        {(!liveTab || list.length > 0) && (
          <span className="whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.036em] text-ink2">
            <Trans>{list.length} posts</Trans>
          </span>
        )}
      </div>}

      {liveTab && <LiveFeedStatus tabId={liveTab.id} comingSoon={liveTab.comingSoon} state={liveState} onRetry={() => refresh()} />}

      {missed.length > 0 && (
        <section aria-label={t`While you were away`} className="pb-1">
          <div className="flex items-start justify-between gap-3 px-5 pb-2 pt-1">
            <div className="min-w-0">
              <h2 className="font-serif text-[17px] font-semibold leading-tight"><Trans>While you were away</Trans></h2>
              <p className="mt-0.5 text-[12.5px] leading-[1.4] text-ink2"><Trans>From people you follow, across the hours since you last looked.</Trans></p>
            </div>
            <button type="button" onClick={() => keepPlace(below.current, closeAway)} className="shrink-0 rounded-full border border-rule px-3 py-1 text-[12px] font-semibold text-ink"><Trans>Hide</Trans></button>
          </div>
          <PostList>
            {missed.map(({ post: p, filter }) => (
              <div key={`${p.id}:${p.cw ?? ""}:${p.sensitive ? 1 : 0}:${p.moderation?.action ?? ""}`}>
                <PostCard post={p} keywordFilter={filter} onOpen={() => openPost(p)} />
              </div>
            ))}
          </PostList>
          <p className="px-5 pb-1 pt-3 font-mono text-[11px] uppercase tracking-[0.05em] text-ink2"><Trans>Newest first from here</Trans></p>
        </section>
      )}

      {list.length > 0 && (
        <div ref={timeline}>
        <PostList>
          {list.map(({ post: p, filter }) => (
            // A warning or sensitive mark that appears or changes on a refresh starts the card over, collapsed.
            <div key={`${p.id}:${p.cw ?? ""}:${p.sensitive ? 1 : 0}:${p.moderation?.action ?? ""}`} data-post-row>
              <PostCard post={p} keywordFilter={filter} onOpen={() => openPost(p)} />
            </div>
          ))}
        </PostList>
        </div>
      )}

      {/* A failed pull to refresh shows here even when the list is empty, so "nothing here" never hides it. */}
      {liveState?.status === "ready" && (liveState.posts.length > 0 || Boolean(liveState.moreError)) && (
        <div className="px-5 pb-4 pt-4 text-center">
          {liveState.loadingMore ? (
            <p className="font-mono text-[11px] uppercase tracking-[0.036em] text-ink2"><Trans>Loading more…</Trans></p>
          ) : liveState.moreError ? (
            <div className="flex flex-col items-center gap-2">
              <p className="text-[13px] text-ink2">{liveState.moreError}</p>
              <button type="button" onClick={liveState.moreErrorFrom === "more" && liveState.cursor ? loadMore : () => refresh()} className="rounded-full border border-rule px-3 py-1 text-[12px] font-semibold text-ink"><Trans>Try again</Trans></button>
            </div>
          ) : liveState.cursor ? (
            <button type="button" onClick={loadMore} className="rounded-full border border-rule px-4 py-2 text-[13px] font-semibold text-ink"><Trans>Load more</Trans></button>
          ) : (
            <p className="font-mono text-[11px] uppercase tracking-[0.036em] text-ink2"><Trans>You're all caught up</Trans></p>
          )}
        </div>
      )}
      </div>

      {/* Portal to <body> so the full-screen viewer isn't clipped by the scrolling page */}
      {viewer !== null &&
        createPortal(
          <StoryViewer
            mates={viewer.mates}
            startIndex={viewer.index}
            onSeen={markSeen}
            onClose={closeViewer}
          />,
          document.body,
        )}
    </Screen>
  );
}
