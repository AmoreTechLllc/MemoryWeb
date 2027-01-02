import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState, type ReactNode } from "react";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { EXPLORE_CATEGORIES, type ExploreCategory } from "../../lib/api/explore";
import { feedLoads, isFeedUri, searchFeeds, type CustomFeed } from "../../lib/api/feeds";
import { prefetchKept } from "../../lib/api/kept";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import { allowedExplore } from "../../lib/recommended";
import { featuredFeeds, feedRise } from "../../lib/feedText";
import { useKept, useLoaded } from "../../lib/useKept";
import { useFeedsNamed } from "../../lib/useFeedsNamed";
import { usePinnedFeeds } from "../../lib/usePinnedFeeds";
import { FeedRow, FeedStrip, Note, type Following } from "./FeedParts";
import { OwnFeedPicture } from "./OwnFeedParts";
import { newFeedPath, ownFeedPath, ownFeedPosts, useOwnFeeds } from "../../lib/api/ownFeeds";
import { go } from "../../lib/nav";
import { feedCount } from "../../lib/i18n/counts";

const TYPING_PAUSE_MS = 350;
const HEADING = "font-serif text-[22px] font-semibold tracking-tight";

function Section({ title, detail, action, children }: { title: string; detail?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-7">
      <div className="px-4 pb-3">
        <div className="flex items-baseline justify-between gap-3"><h2 className={HEADING}>{title}</h2>{action}</div>
        {detail && <p className="mt-1 text-[13.5px] leading-relaxed text-ink2">{detail}</p>}
      </div>
      {children}
    </section>
  );
}

function Rows({ feeds, following, numbered = false, detail }: { feeds: CustomFeed[]; following: Following; numbered?: boolean; detail?: (feed: CustomFeed) => string }) {
  return <div className="divide-y divide-rule border-y border-rule">{feeds.map((feed, index) => <FeedRow key={feed.uri} feed={feed} place={numbered ? index + 1 : undefined} detail={detail?.(feed)} following={following}/>)}</div>;
}

/** Finding feeds is tried again this many times, this far apart: gathering them the first time takes under a minute. */
const ASKS_AGAIN = 6;
const ASK_AGAIN_MS = 10_000;
const FIRST_YOURS = 3;

const makeOne = () => go(newFeedPath());

/** The feeds the account made, and the way to make one. */
function MadeByYou() {
  const { feeds, people, problem, reload } = useOwnFeeds();
  const first = feeds?.slice(0, FIRST_YOURS);
  return (
    <Section title={t`Made by you`} detail={feeds?.length === 0 ? t`Type a few names, and get posts about them from the fediverse and Bluesky in one feed. Only you see it until you publish it.` : undefined} action={feeds?.length ? <button type="button" onClick={makeOne} className="flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-accent"><Icon name="plus" size={14}/><Trans>Make a feed</Trans></button> : undefined}>
      {problem ? <Note onRetry={reload}>{problem}</Note>
        : !feeds ? <Note><Trans>Loading your feeds…</Trans></Note>
        : !feeds.length ? <div className="px-4"><button type="button" onClick={makeOne} className="flex min-h-11 items-center gap-2 rounded-full bg-ink px-[18px] text-[15px] font-semibold text-bg"><Icon name="plus" size={16}/><Trans>Make a feed</Trans></button></div>
        : <div className="no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1">{feeds.map((feed) => (
            <button key={feed.id} type="button" onPointerDown={() => prefetchKept([ownFeedPosts(feed)])} onClick={() => go(ownFeedPath(feed.id))} className="flex w-[132px] shrink-0 snap-start flex-col gap-2 text-left">
              <OwnFeedPicture feed={feed} people={people} live={first!.includes(feed)} iconSize={34} className="aspect-square w-full rounded-[17px] text-[15px]"/>
              <span className="px-0.5"><span className="line-clamp-2 block break-words text-[14px] font-semibold leading-tight">{feed.name}</span><span className="mt-1.5 flex items-center gap-1 text-[12px] text-ink2"><Icon name={feed.publishedAs ? "globe-simple" : "lock-key"} size={12}/>{feed.publishedAs ? <Trans>Everyone</Trans> : <Trans>Only you</Trans>}</span></span>
            </button>
          ))}</div>}
    </Section>
  );
}

/** onReload: given when the list of followed feeds couldn't be read. */
function YourFeeds({ uris, loaded, onReload, following }: { uris: string[]; loaded: boolean; onReload?: () => void; following: Following }) {
  const { feeds, ...info } = useFeedsNamed(uris);
  const first = feeds.filter((feed) => !feed.personal).slice(0, FIRST_YOURS).map((feed) => feed.uri).join(" ");
  useEffect(() => {
    if (first) prefetchKept(first.split(" ").map((uri) => feedLoads.posts(uri, false)));
  }, [first]);
  return (
    <Section title={t`Your feeds`} action={loaded && !onReload && <span className="font-mono text-[10px] uppercase tracking-wider text-ink2">{feedCount(uris.length)}</span>}>
      {feeds.length ? <FeedStrip feeds={feeds} following={following}/>
        : !loaded || (uris.length > 0 && !info.value && !info.error) ? <Note><Trans>Loading your feeds…</Trans></Note>
        : uris.length ? <Note onRetry={info.retry}>{info.error ?? t`Your feeds didn’t answer.`}</Note>
        : onReload ? <Note onRetry={onReload}><Trans>The feeds you follow couldn’t be loaded.</Trans></Note>
        : <Note><Trans>Feeds you follow show here and on Home, and in any Bluesky app you sign in to with this account.</Trans></Note>}
    </Section>
  );
}

function CategoryChips({ offered, picked, onPick }: { offered: ExploreCategory[]; picked: ExploreCategory | null; onPick: (category: ExploreCategory | null) => void }) {
  return (
    <div role="group" aria-label={t`Subject`} className="no-scrollbar mb-6 flex gap-2 overflow-x-auto px-4">
      {[null, ...offered].map((category) => (
        <button key={category ?? "all"} type="button" aria-pressed={picked === category} onClick={() => onPick(category)} className={`min-h-[36px] flex-none whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold ${picked === category ? "border-ink bg-ink text-bg" : "border-rule bg-surface text-ink"}`}>{category ? EXPLORE_CATEGORIES[category] : t`All`}</button>
      ))}
    </div>
  );
}

function Browse({ following, loaded, onReload }: { following: Following; loaded: boolean; onReload?: () => void }) {
  const [picked, setPicked] = useState<ExploreCategory | null>(null);
  const found = useKept(feedLoads.explore());
  useKeywordFiltersVersion();
  const feeds = found.value && allowedExplore(found.value);
  // The first visit after a deploy can come before any feed was gathered: asked again for a while, as part of loading.
  const [asks, setAsks] = useState(0);
  const { error, retry } = found;
  const waiting = Boolean(error) && asks < ASKS_AGAIN;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => { setAsks((count) => count + 1); retry(); }, ASK_AGAIN_MS);
    return () => window.clearTimeout(timer);
    // retry is made anew at each render and always does the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, asks]);
  // Lists aren't shown here: only feeds have a page.
  const yours = following.uris.filter(isFeedUri);
  // A subject this version of Paper has no name for is left out.
  const categories = (feeds?.categories ?? []).filter(({ category }) => category in EXPLORE_CATEGORIES);
  const inPicked = categories.find(({ category }) => category === picked);
  const featured = feeds ? featuredFeeds(feeds) : [];
  return (
    <>
      <MadeByYou/>
      <YourFeeds uris={yours} loaded={loaded} onReload={onReload} following={following}/>
      {!feeds ? <Note onRetry={error && !waiting ? retry : undefined}>{error && !waiting ? error : t`Finding feeds…`}</Note> : <>
        <CategoryChips offered={categories.map(({ category }) => category)} picked={inPicked ? picked : null} onPick={setPicked}/>
        {inPicked ? <Section title={EXPLORE_CATEGORIES[inPicked.category]} detail={t`Feeds that posted lately, most liked first.`}><Rows feeds={inPicked.feeds} following={following} numbered/></Section> : <>
          {featured.length > 0 && <Section title={t`Featured`} detail={t`One good feed from each subject. They change every day.`}>
            <FeedStrip feeds={featured} following={following} label={(feed) => feed.madeWith === "paper" ? t`Made with Paper` : feed.category && feed.category in EXPLORE_CATEGORIES ? EXPLORE_CATEGORIES[feed.category] : t`Feed`}/>
          </Section>}
          {feeds.forYou.length > 0 && <Section title={t`Based on Your Interests`} detail={t`From the interests you picked and the hashtags you follow.`}><FeedStrip feeds={feeds.forYou} following={following}/></Section>}
          {feeds.fromFollows.length > 0 && <Section title={t`Made by people you follow`}><FeedStrip feeds={feeds.fromFollows} following={following}/></Section>}
          {feeds.trending.length > 0 && <Section title={t`Trending feeds`} detail={t`Gaining people faster than usual, by likes and by follows on Paper.`}><Rows feeds={feeds.trending.slice(0, 5)} following={following} numbered detail={feedRise}/></Section>}
          {feeds.paper.length > 0 && <Section title={t`Made with Paper`} detail={t`By people and apps that use Paper’s own way of making feeds.`}><FeedStrip feeds={feeds.paper} following={following}/></Section>}
          {feeds.surf.length > 0 && <Section title={t`From Surf`} detail={t`Made by people, newsrooms and communities on surf.social.`}><FeedStrip feeds={feeds.surf} following={following}/></Section>}
          {feeds.popular.length > 0 && <Section title={t`Most liked`}><Rows feeds={feeds.popular.slice(0, 5)} following={following} numbered/></Section>}
          {categories.map(({ category, feeds: inCategory }) => (
            <Section key={category} title={EXPLORE_CATEGORIES[category]} action={<button type="button" aria-label={t`See all ${EXPLORE_CATEGORIES[category]} feeds`} onClick={() => setPicked(category)} className="text-[13px] font-semibold text-accent"><Trans>See all</Trans></button>}><FeedStrip feeds={inCategory.slice(0, 8)} following={following}/></Section>
          ))}
        </>}
      </>}
    </>
  );
}

function Results({ query, following }: { query: string; following: Following }) {
  const first = useLoaded(query, (signal) => searchFeeds(query, null, signal));
  const [grown, setGrown] = useState<{ feeds: CustomFeed[]; nextCursor: string | null } | null>(null);
  const [more, setMore] = useState<"idle" | "busy" | "failed">("idle");
  const found = grown ?? first.value;
  const loadMore = async () => {
    if (!found?.nextCursor || more === "busy") return;
    setMore("busy");
    try {
      const next = await searchFeeds(query, found.nextCursor);
      const known = new Set(found.feeds.map((feed) => feed.uri));
      setGrown({ feeds: [...found.feeds, ...next.feeds.filter((feed) => !known.has(feed.uri))], nextCursor: next.nextCursor });
      setMore("idle");
    } catch {
      setMore("failed");
    }
  };
  if (!found) return <Note onRetry={first.error ? first.retry : undefined}>{first.error ?? t`Searching feeds…`}</Note>;
  return (
    <>
      {found.feeds.length ? <Rows feeds={found.feeds} following={following}/> : !found.nextCursor && <Note><Trans>No feeds match that. Try a topic, such as gardening, or the name of a feed.</Trans></Note>}
      {found.nextCursor && <div className="py-4 text-center"><button type="button" disabled={more === "busy"} onClick={() => void loadMore()} className="min-h-[36px] text-[13px] font-semibold text-accent disabled:opacity-60">{more === "busy" ? t`Loading…` : more === "failed" ? t`Didn’t load. Try again` : t`Show more`}</button></div>}
    </>
  );
}

/** The Feeds page of a signed-in account: its own feeds, and finding others by subject, by what is rising, by the account's interests and follows, and by name. */
export default function LiveFeeds() {
  const { followed, pending, error, unread, reload, loaded, follow } = usePinnedFeeds();
  const following: Following = { uris: followed, pending, toggle: (uri, on) => void follow(uri, on) };
  const [typed, setTyped] = useState("");
  const query = typed.trim().replace(/\s+/g, " ").slice(0, 100);
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(query), TYPING_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);
  return (
    <Screen ownHeader contentClassName="pb-[calc(68px+env(safe-area-inset-bottom))]">
      <header className="px-4 pb-4 pt-[calc(env(safe-area-inset-top)+12px)]"><h1 className="font-serif text-[28px] font-semibold tracking-tight"><Trans>Feeds.</Trans></h1><p className="mt-1.5 text-[13.5px] leading-relaxed text-ink2"><Trans>Custom feeds made by people, on Bluesky’s network and with Paper. Nothing enters Home that you did not choose.</Trans></p></header>
      <label className="mx-4 mb-5 flex h-10 items-center gap-2 rounded-xl bg-chip px-3 text-ink2"><Icon name="magnifying-glass" size={17}/><input value={typed} onChange={(event) => setTyped(event.target.value)} placeholder={t`Search feeds`} aria-label={t`Search feeds`} className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2"/>{typed && <button type="button" aria-label={t`Clear search`} onClick={() => setTyped("")} className="grid h-8 w-8 place-items-center"><Icon name="x" size={17}/></button>}</label>
      {error && <p role="alert" className="mx-4 mb-4 text-[13px] text-danger">{error}</p>}
      {!query ? <Browse following={following} loaded={loaded} onReload={unread ? reload : undefined}/>
        : [...query].length < 2 ? <Note><Trans>Type at least two characters.</Trans></Note>
        : settled !== query ? <Note><Trans>Searching feeds…</Trans></Note>
        : <Results key={query} query={query} following={following}/>}
    </Screen>
  );
}
