import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useMemo, useState } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import Screen from "../../components/Screen";
import type { Router } from "framework7/types";
import { go, goBackToOpener } from "../../lib/nav";
import { posts } from "../../mocks/posts";
import { designAvatar, designPhoto } from "../../lib/designAssets";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import { CHANGE_EVENT as KEYWORD_FILTERS_CHANGE } from "../../lib/api/keywordFilterSync";
import { useSignedInUserId } from "../../lib/api/session";
import LiveExplore from "./LiveExplore";
import { useSettingEnabled, useStoredSetting } from "../../lib/settings";

const trendingTopics = [
  { tag: "#Leonids", count: "2.4k posts", why: "Meteor watch · peak tonight" },
  { tag: "#expiredfilm", count: "812 posts", why: "Photography" },
  { tag: "#dungeness", count: "304 posts", why: "The coast" },
  { tag: "#NFL", count: "9.1k posts", why: "Week nine" },
  { tag: "#darkroom", count: "190 posts", why: "Photography" },
];
const liveEvents = [
  { league: "NFL · WEEK 9", clock: "Q4 · 4:12", home: "KC", homeName: "Kansas City", homeScore: "24", away: "BUF", awayName: "Buffalo", awayScore: "17", posts: "1.2k people posting" },
  { league: "NBA · REGULAR SEASON", clock: "Q3 · 6:38", home: "BOS", homeName: "Boston", homeScore: "78", away: "NYK", awayName: "New York", awayScore: "71", posts: "846 people posting" },
];
const starterPacks = [
  { name: "The coast at 5am", meta: "18 people · by Wayne Tsai", cover: "paper-harbour-pack" },
  { name: "Film, developed at home", meta: "24 people · by Priya Raman", cover: "paper-film-pack" },
  { name: "Harbour planning", meta: "16 people · by Sam Idris", cover: "paper-newswire" },
];

function normalize(query: string) {
  return query.trim().toLocaleLowerCase();
}

function searchPosts(query: string) {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return [];
  return posts.filter((post) =>
    `${post.author.name} ${post.author.handle} ${post.text} ${post.cw ?? ""}`.toLocaleLowerCase().includes(normalizedQuery),
  ).map((post) => ({ post, filter: matchedKeywordFilter(post, "Search results") })).filter(({ filter }) => filter?.action !== "drop");
}

function searchPeople(query: string) {
  const normalizedQuery = normalize(query);
  const unique = new Map<string, (typeof posts)[number]["author"]>();
  for (const post of posts) if (!unique.has(post.author.handle)) unique.set(post.author.handle, post.author);
  return [...unique.values()].filter((person) => !normalizedQuery || `${person.name} ${person.handle}`.toLocaleLowerCase().includes(normalizedQuery)).slice(0, 6);
}

export default function SearchPage({ f7route }: { f7route?: Router.Route }) {
  // A tapped hashtag opens this page with its posts.
  const asked = f7route?.query?.q ?? "";
  const [query, setQuery] = useState(asked);
  // Signed in, the page is the account's own; signed out, it shows samples, as Home does.
  const accountId = useSignedInUserId();
  const [revealedScores, setRevealedScores] = useState<string[]>([]);
  const showLiveBanners = useSettingEnabled("live-event-banners", true);
  const hideLiveScores = useSettingEnabled("live-hide-scores");
  const liveRestartedAt = useStoredSetting("paper-live-events-restarted-at", "");
  const [lastRestartedAt, setLastRestartedAt] = useState(liveRestartedAt);
  if (liveRestartedAt !== lastRestartedAt) {
    setLastRestartedAt(liveRestartedAt);
    setRevealedScores([]);
  }
  const normalizedQuery = normalize(query);
  const visibleTrends = trendingTopics.filter((topic) => !normalizedQuery || `${topic.tag} ${topic.why}`.toLocaleLowerCase().includes(normalizedQuery));
  // Results are worked out again when the keyword filters change or first arrive from the Pod.
  const [filterRevision, setFilterRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setFilterRevision((value) => value + 1);
    window.addEventListener(KEYWORD_FILTERS_CHANGE, refresh);
    return () => window.removeEventListener(KEYWORD_FILTERS_CHANGE, refresh);
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const results = useMemo(() => searchPosts(query), [query, filterRevision]);
  const people = useMemo(() => searchPeople(query), [query]);
  const browsePosts = posts.slice(3, 6);

  return (
    <Screen ownHeader contentClassName="app-explore-page p-0 pb-[calc(84px+env(safe-area-inset-bottom))]">
      <header className="flex items-center gap-3 px-5 pb-2 pt-[calc(env(safe-area-inset-top)+10px)]">
        {asked && <button type="button" aria-label={t`Back`} onClick={() => goBackToOpener()} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-chip"><Icon name="caret-left" size={18}/></button>}
        <h1 className="font-serif text-[30px] font-semibold tracking-[-0.02em]"><Trans>Explore.</Trans></h1>
      </header>
      <div className="px-4 pb-5 pt-1">
        <label className="flex h-10 items-center gap-2 rounded-xl bg-chip px-2.5 text-ink2">
          <Icon name="magnifying-glass" size={17}/>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t`People, posts and #tags`} aria-label={t`Search people, posts and tags`} className="min-w-0 flex-1 border-0 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2" />
          {query && <button type="button" aria-label={t`Clear search`} onClick={() => setQuery("")} className="grid h-8 w-8 place-items-center"><Icon name="x" size={17}/></button>}
        </label>
      </div>

      {accountId !== null ? <LiveExplore key={accountId} query={query} onQuery={setQuery}/> : normalizedQuery ? <>
        {visibleTrends.length > 0 && <section className="px-4">
          <h2 className="px-1 pb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink2"><Trans>Trending</Trans></h2>
          <div className="overflow-hidden rounded-[14px] border border-rule bg-surface">
            {visibleTrends.map((topic, index) => <button key={topic.tag} type="button" onClick={() => setQuery(topic.tag)} className="flex min-h-[52px] w-full items-center gap-3 border-b border-hair px-3.5 text-left last:border-0">
              <span className="w-[22px] shrink-0 font-mono text-[13px] text-ink2">{index + 1}</span><span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-semibold">{topic.tag}</span><span className="block truncate text-[13px] text-ink2">{topic.why}</span></span><span className="shrink-0 font-mono text-[10px] text-ink2">{topic.count}</span>
            </button>)}
          </div>
        </section>}
        <section className="mt-5">
          <h2 className="px-5 pb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink2"><Trans>Posts</Trans></h2>
          {results.length ? <PostList>{results.map(({ post, filter }) => <PostCard key={post.id} post={post} keywordFilter={filter} onOpen={() => go(`/post/${post.id}/`)}/>)}</PostList> : <p className="px-5 py-4 text-[13px] text-ink2"><Trans>No posts found.</Trans></p>}
        </section>
        <section className="mx-4 mt-5 overflow-hidden rounded-[14px] border border-rule bg-surface">
          <h2 className="px-3.5 pb-2 pt-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink2"><Trans>People</Trans></h2>
          {people.length ? people.slice(0, 4).map((person) => <button key={person.handle} type="button" onClick={() => go("/profile/")} className="flex min-h-[58px] w-full items-center gap-3 border-t border-hair px-3.5 text-left"><Avatar name={person.name} src={person.avatar ?? designAvatar(person.handle || person.name)} size={40}/><span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{person.name}</span><span className="block truncate font-mono text-[10px] text-ink2">{person.handle}</span></span><Icon name="plus" size={17} className="text-accent"/></button>) : <p className="px-3.5 py-4 text-[13px] text-ink2"><Trans>No people found.</Trans></p>}
        </section>
      </> : <>
        <section>
          <div className="flex items-center justify-between px-5 pb-2"><h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink2"><Trans>News</Trans></h2><button type="button" onClick={() => go("/feeds/")} className="text-[12px] font-semibold text-accent"><Trans>Browse feeds</Trans></button></div>
          <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-5">
            {browsePosts.map((post) => <button key={post.id} type="button" onClick={() => go(`/post/${post.id}/`)} className="w-[86%] max-w-[360px] shrink-0 snap-start overflow-hidden rounded-[24px] border border-rule bg-surface text-left">
              <div className="h-[150px] bg-cover bg-center" style={{ backgroundImage: `url("${designPhoto(post.images?.[0] ? "paper-hero-1" : "paper-hero-2", 800)}")` }}/>
              <span className="block px-4 pb-4 pt-3"><span className="font-mono text-[10px] uppercase tracking-wider text-ink2"><Trans>From {post.author.name} · {post.when}</Trans></span><span className="mt-1.5 line-clamp-3 block font-serif text-[18px] font-semibold leading-[1.28]">{post.text}</span><span className="mt-2 block text-[12px] text-ink2"><Trans>Open post</Trans> <Icon name="arrow-up-right" size={12}/></span></span>
            </button>)}
          </div>
        </section>
        {showLiveBanners && <section className="px-4 pt-1">
          <h2 className="px-1 pb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink2"><Trans>Live now</Trans></h2>
          <div className="no-scrollbar flex snap-x gap-2.5 overflow-x-auto">
            {liveEvents.map((event) => <button key={event.league} type="button" aria-label={hideLiveScores && !revealedScores.includes(event.league) ? t`Reveal scores for ${event.league}` : t`Open ${event.league} live event`} onClick={() => { if (hideLiveScores && !revealedScores.includes(event.league)) { setRevealedScores((current) => [...current, event.league]); } else { setQuery(event.league.split(" ")[0]); } }} className="w-[250px] shrink-0 snap-start rounded-[18px] border border-rule bg-surface p-3.5 text-left">
              <span className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wide text-ink2"><span>{event.league}</span><span className="inline-flex items-center gap-1.5 text-follow"><i className="h-1.5 w-1.5 animate-pulse rounded-full bg-follow"/>{event.clock}</span></span>
              {([[event.home, event.homeName, event.homeScore], [event.away, event.awayName, event.awayScore]] as const).map(([code, name, score]) => <span key={code} className="mt-2.5 flex items-center gap-2"><span className="grid h-7 min-w-8 place-items-center rounded-md bg-chip px-1 font-mono text-[10px] font-semibold">{code}</span><span className="flex-1 text-[14px] font-semibold">{name}</span><span className="font-mono text-[19px] font-bold tabular-nums">{(!hideLiveScores || revealedScores.includes(event.league)) ? score : "••"}</span></span>)}
              <span className="mt-2.5 block text-[11px] text-ink2">{event.posts}</span>
              {hideLiveScores && !revealedScores.includes(event.league) && <span className="mt-2 block font-mono text-[9px] uppercase tracking-wider text-ink2"><Trans>Tap to reveal scores</Trans></span>}
            </button>)}
          </div>
        </section>}
        <section className="px-4 pt-1">
          <h2 className="px-1 pb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink2"><Trans>Starter packs</Trans></h2>
          <div className="no-scrollbar flex snap-x gap-2.5 overflow-x-auto">
            {starterPacks.map((pack) => <button key={pack.name} type="button" onClick={() => go("/starter-packs/")} className="w-[220px] shrink-0 snap-start overflow-hidden rounded-[18px] border border-rule bg-surface text-left">
              <div className="h-[104px] bg-cover bg-center" style={{ backgroundImage: `url("${designPhoto(pack.cover, 500)}")` }}/><span className="block px-3.5 py-3"><span className="block truncate text-[16px] font-semibold">{pack.name}</span><span className="mt-0.5 block truncate text-[12px] text-ink2">{pack.meta}</span></span>
            </button>)}
          </div>
        </section>
        <section className="px-4 pt-1">
          <h2 className="px-1 pb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink2"><Trans>Trending</Trans></h2>
          <div className="overflow-hidden rounded-[14px] border border-rule bg-surface">
            {trendingTopics.map((topic, index) => <button key={topic.tag} type="button" onClick={() => setQuery(topic.tag)} className="flex min-h-[52px] w-full items-center gap-3 border-b border-hair px-3.5 text-left last:border-0">
              <span className="w-[22px] shrink-0 font-mono text-[13px] text-ink2">{index + 1}</span><span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-semibold">{topic.tag}</span><span className="block truncate text-[13px] text-ink2">{topic.why}</span></span><span className="shrink-0 font-mono text-[10px] text-ink2">{topic.count}</span>
            </button>)}
          </div>
        </section>
        <section className="mx-4 mt-1 overflow-hidden rounded-[14px] border border-rule bg-surface">
          <h2 className="px-3.5 pb-2 pt-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink2"><Trans>Suggested for you</Trans></h2>
          {people.slice(0, 4).map((person) => <button key={person.handle} type="button" onClick={() => go("/profile/")} className="flex min-h-[58px] w-full items-center gap-3 border-t border-hair px-3.5 text-left"><Avatar name={person.name} src={person.avatar ?? designAvatar(person.handle || person.name)} size={40}/><span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{person.name}</span><span className="block truncate font-mono text-[10px] text-ink2">{person.handle}</span></span><Icon name="plus" size={17} className="text-accent"/></button>)}
        </section>
      </>}
    </Screen>
  );
}
