import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState, type ReactNode } from "react";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { EXPLORE_CATEGORIES, type ExploreCategory } from "../../lib/api/explore";
import { feedLoads, isFeedUri, searchFeeds, type CustomFeed } from "../../lib/api/feeds";
import { prefetchKept } from "../../lib/api/kept";
import { featuredFeeds, feedRise } from "../../lib/feedText";
import { useKept, useLoaded } from "../../lib/useKept";
import { usePinnedFeeds } from "../../lib/usePinnedFeeds";
import { FeedCard, FeedRow, FeedTile, Note, type Following } from "./FeedParts";
import { feedCount } from "../../lib/i18n/counts";

const TYPING_PAUSE_MS = 350;
const HEADING = "font-serif text-[22px] font-semibold tracking-tight";
const STRIP = "no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1";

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

function Tiles({ feeds, following }: { feeds: CustomFeed[]; following: Following }) {
  return <div className={STRIP}>{feeds.map((feed) => <FeedTile key={feed.uri} feed={feed} following={following}/>)}</div>;
}

function Rows({ feeds, following, numbered = false, detail }: { feeds: CustomFeed[]; following: Following; numbered?: boolean; detail?: (feed: CustomFeed) => string }) {
  return <div className="divide-y divide-rule border-y border-rule">{feeds.map((feed, index) => <FeedRow key={feed.uri} feed={feed} place={numbered ? index + 1 : undefined} detail={detail?.(feed)} following={following}/>)}</div>;
}

/** Finding feeds is tried again this many times, this far apart: gathering them the first time takes under a minute. */
const ASKS_AGAIN = 6;
const ASK_AGAIN_MS = 10_000;
const FIRST_YOURS = 3;

/** onReload: given when the list of followed feeds couldn't be read. */
function YourFeeds({ uris, loaded, onReload, following }: { uris: string[]; loaded: boolean; onReload?: () => void; following: Following }) {
  // What is asked for only grows, so unfollowing one doesn't load the rest again.
  const [asked, setAsked] = useState<string[]>(uris);
  if (uris.some((uri) => !asked.includes(uri))) setAsked(uris);
  const info = useKept(feedLoads.info(asked));
  // The last names known stay while those of a feed just followed are read.
  const [names, setNames] = useState(info.value);
  if (info.value && info.value !== names) setNames(info.value);
  const known = new Map(names?.map((feed) => [feed.uri, feed]));
  const feeds = uris.flatMap((uri) => known.get(uri) ?? []);
  const first = feeds.filter((feed) => !feed.personal).slice(0, FIRST_YOURS).map((feed) => feed.uri).join(" ");
  useEffect(() => {
    if (first) prefetchKept(first.split(" ").map((uri) => feedLoads.posts(uri, false)));
  }, [first]);
  return (
    <Section title={t`Your feeds`} action={loaded && !onReload && <span className="font-mono text-[10px] uppercase tracking-wider text-ink2">{feedCount(uris.length)}</span>}>
      {feeds.length ? <Tiles feeds={feeds} following={following}/>
        : !loaded || (uris.length > 0 && !info.value && !info.error) ? <Note><Trans>Loading your feeds…</Trans></Note>
        : uris.length ? <Note onRetry={info.retry}>{info.error ?? t`Your feeds didn’t answer.`}</Note>
        : onReload ? <Note onRetry={onReload}><Trans>The feeds you follow couldn’t be loaded.</Trans></Note>
        : <Note><Trans>Feeds you follow show here, and in any Bluesky app you sign in to with this account.</Trans></Note>}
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
  const feeds = found.value;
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
      <YourFeeds uris={yours} loaded={loaded} onReload={onReload} following={following}/>
      {!feeds ? <Note onRetry={error && !waiting ? retry : undefined}>{error && !waiting ? error : t`Finding feeds…`}</Note> : <>
        <CategoryChips offered={categories.map(({ category }) => category)} picked={inPicked ? picked : null} onPick={setPicked}/>
        {inPicked ? <Section title={EXPLORE_CATEGORIES[inPicked.category]} detail={t`Feeds that posted lately, most liked first.`}><Rows feeds={inPicked.feeds} following={following} numbered/></Section> : <>
          {featured.length > 0 && <Section title={t`Featured`} detail={t`One good feed from each subject. They change every day.`}>
            <div className={STRIP}>{featured.map((feed) => <FeedCard key={feed.uri} feed={feed} following={following} label={feed.madeWith === "paper" ? t`Made with Paper` : feed.category && feed.category in EXPLORE_CATEGORIES ? EXPLORE_CATEGORIES[feed.category] : t`Feed`}/>)}</div>
          </Section>}
          {feeds.forYou.length > 0 && <Section title={t`Based on Your Interests`} detail={t`From the interests you picked and the hashtags you follow.`}><Tiles feeds={feeds.forYou} following={following}/></Section>}
          {feeds.fromFollows.length > 0 && <Section title={t`Made by people you follow`}><Tiles feeds={feeds.fromFollows} following={following}/></Section>}
          {feeds.trending.length > 0 && <Section title={t`Trending feeds`} detail={t`Being liked more than usual today.`}><Rows feeds={feeds.trending.slice(0, 5)} following={following} numbered detail={feedRise}/></Section>}
          {feeds.paper.length > 0 && <Section title={t`Made with Paper`} detail={t`By people and apps that use Paper’s own way of making feeds.`}><Tiles feeds={feeds.paper} following={following}/></Section>}
          {feeds.surf.length > 0 && <Section title={t`From Surf`} detail={t`Made by people, newsrooms and communities on surf.social.`}><Tiles feeds={feeds.surf} following={following}/></Section>}
          {feeds.popular.length > 0 && <Section title={t`Most liked`}><Rows feeds={feeds.popular.slice(0, 5)} following={following} numbered/></Section>}
          {categories.map(({ category, feeds: inCategory }) => (
            <Section key={category} title={EXPLORE_CATEGORIES[category]} action={<button type="button" aria-label={t`See all ${EXPLORE_CATEGORIES[category]} feeds`} onClick={() => setPicked(category)} className="text-[13px] font-semibold text-accent"><Trans>See all</Trans></button>}><Tiles feeds={inCategory.slice(0, 8)} following={following}/></Section>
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
  const { pinned, pending, error, unread, reload, loaded, toggle } = usePinnedFeeds();
  const following: Following = { uris: pinned, pending, toggle: (uri, follow) => void toggle(uri, follow) };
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
