import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState, type ReactNode } from "react";
import { EntityRows, StoryRows } from "../../components/Entities";
import FollowTagButton from "../../components/FollowTagButton";
import TagPosts from "../../components/TagPosts";
import Icon from "../../components/ui/Icon";
import Note from "../../components/ui/Note";
import { entityLoads, shownNews } from "../../lib/api/entities";
import type { ExplorePerson } from "../../lib/api/explore";
import { exploreLoads } from "../../lib/api/exploreLoads";
import type { PostScope } from "../../lib/api/feed";
import { AdultLeftOut } from "../../components/ContentLabels";
import { searchFeeds } from "../../lib/api/feeds";
import { loadKept } from "../../lib/api/kept";
import { asTag } from "../../lib/hashtags";
import { openTag } from "../../lib/nav";
import { relatedTags } from "../../lib/trendStory";
import { useKept } from "../../lib/useKept";
import { usePinnedFeeds } from "../../lib/usePinnedFeeds";
import { FeedRow } from "../feeds/FeedParts";
import AccountRow from "./AccountRow";
import { personLine, shownGroups } from "./found";

export const LIST = "overflow-hidden rounded-[18px] border border-rule bg-surface";
const TABS = ["Top", "Latest", "People", "Tags", "Groups", "Feeds", "News"] as const;
type Tab = (typeof TABS)[number];
const TAB_NAMES: Record<Tab, string> = {
  Top: t({ message: "Top", comment: "Search tab: the posts people responded to most" }), Latest: t({ message: "Latest", context: "search tab", comment: "Newest posts first" }),
  People: t`People`, Tags: t`Tags`, Groups: t`Groups`, Feeds: t`Feeds`, News: t`News`,
};

/** How long after a first answer with only part of the people the whole one is asked for. */
const REST_MS = 500;

/**
 * The people a search finds. The first answer can be those found soonest: the rest is asked for right away and goes
 * below them, so that nobody moves away from under a finger. `partial` once that is all there will be.
 */
function useFoundPeople(query: string) {
  const search = exploreLoads.people(query);
  const found = useKept(search);
  const [rest, setRest] = useState<{ first: object; people: ExplorePerson[]; partial: boolean } | null>(null);
  const first = found.value;
  useEffect(() => {
    if (!first?.partial) return;
    let left = false;
    const timer = window.setTimeout(() => {
      loadKept(search.key, search.load).then(
        ({ people, partial }) => { if (!left) setRest({ first, people, partial }); },
        () => { if (!left) setRest({ first, people: [], partial: true }); },
      );
    }, REST_MS);
    return () => { left = true; window.clearTimeout(timer); };
    // The first answer belongs to its search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first]);
  const more = rest?.first === first ? rest : null;
  const known = new Set(first?.people.map(({ id }) => id));
  return {
    all: [...first?.people ?? [], ...(more?.people ?? []).filter(({ id }) => !known.has(id))],
    loaded: first !== null, looking: first?.partial === true && !more, partial: more?.partial === true,
    error: found.error, retry: found.retry,
  };
}
type Found = ReturnType<typeof useFoundPeople>;

/** Accounts a search found, or where that stands. */
function Accounts({ found, accounts, none, few = false }: { found: Found; accounts: ExplorePerson[]; none: string; few?: boolean }) {
  return (
    <div className="px-4">
      <div className={`${LIST} ${few && !found.loaded && !found.error ? "min-h-[188px]" : ""}`}>
        {found.error ? <Note onRetry={found.retry}>{found.error}</Note>
          : accounts.length ? accounts.map((account) => <AccountRow key={account.id} account={account} line={personLine(account)}/>)
          : <Note>{!found.loaded || found.looking ? t`Searching the fediverse and Bluesky…` : none}</Note>}
      </div>
      {found.partial && <Note onRetry={found.retry}><Trans>Part of the search didn’t answer in time.</Trans></Note>}
    </div>
  );
}

function Choice<T extends string>({ label, value, options, onPick }: { label: string; value: T | ""; options: [T, string][]; onPick: (value: T | "") => void }) {
  return (
    <span className={`relative flex min-h-[36px] flex-none items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold ${value ? "border-ink bg-ink text-bg" : "border-rule bg-surface text-ink"}`}>
      {options.find(([one]) => one === value)?.[1] ?? label}<Icon name="caret-down" size={10}/>
      <select aria-label={label} value={value} onChange={(event) => onPick(event.target.value as T | "")} className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0">
        <option value="">{t({ message: "Any", comment: "A filter with nothing picked" })}</option>
        {options.map(([one, text]) => <option key={one} value={one}>{text}</option>)}
      </select>
    </span>
  );
}

function Switch({ on, onPress, children }: { on: boolean; onPress: () => void; children: ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onPress} className={`min-h-[36px] flex-none whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold ${on ? "border-ink bg-ink text-bg" : "border-rule bg-surface text-ink"}`}>{children}</button>;
}

type Within = NonNullable<PostScope["within"]>;
type Network = NonNullable<PostScope["network"]>;
type Choices = { within: Within | ""; network: Network | ""; media: boolean; following: boolean };

function Narrow({ choices, onChange }: { choices: Choices; onChange: (choices: Choices) => void }) {
  const change = (next: Partial<Choices>) => onChange({ ...choices, ...next });
  return (
    <div role="group" aria-label={t`Narrow the posts`} className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-4">
      <Choice<Within> label={t`Date`} value={choices.within} options={[["day", t`Last 24 hours`], ["week", t`Last 7 days`]]} onPick={(within) => change({ within })}/>
      <Switch on={choices.media} onPress={() => change({ media: !choices.media })}><Trans>Media</Trans></Switch>
      <Switch on={choices.following} onPress={() => change({ following: !choices.following })}><Trans>People you follow</Trans></Switch>
      <Choice<Network> label={t`Network`} value={choices.network} options={[["ap", t`Fediverse`], ["at", "Bluesky"]]} onPick={(network) => change({ network })}/>
    </div>
  );
}

function TagRow({ tag, words }: { tag: string; words?: string }) {
  return (
    <div className="flex items-center gap-3 border-t border-hair pr-3.5 first:border-0">
      <button type="button" onClick={() => openTag(tag.toLocaleLowerCase(), words)} className="flex min-h-[54px] min-w-0 flex-1 items-center gap-3 pl-3.5 text-left text-[14.5px] font-bold"><Icon name="hash" size={17} className="flex-none text-accent-ico"/><span className="min-w-0 flex-1 truncate">{tag}</span></button>
      <FollowTagButton tag={tag.toLocaleLowerCase()}/>
    </div>
  );
}

function Tags({ tag, query }: { tag: string; query: string }) {
  const posts = useKept(exploreLoads.tag(tag, query)).value?.posts ?? [];
  return <div className="px-4"><div className={LIST}><TagRow tag={tag} words={query}/>{relatedTags(posts, tag).map((one) => <TagRow key={one} tag={one}/>)}</div></div>;
}

function Feeds({ query }: { query: string }) {
  const found = useKept({ key: `find-feeds:${query.toLocaleLowerCase()}`, load: () => searchFeeds(query) });
  const { followed, pending, error, follow } = usePinnedFeeds();
  const feeds = found.value?.feeds ?? [];
  return (
    <div className="px-4">{error && <p role="alert" className="mb-4 text-[13px] text-danger">{error}</p>}<div className={LIST}>
      {found.error ? <Note onRetry={found.retry}>{found.error}</Note>
        : feeds.length ? feeds.map((feed) => <FeedRow key={feed.uri} feed={feed} following={{ uris: followed, pending, toggle: (uri, on) => void follow(uri, on) }}/>)
        : !found.value?.adultLeftOut && <Note>{found.value ? t`No feeds found.` : t`Searching feeds…`}</Note>}
      {found.value?.adultLeftOut && <AdultLeftOut className="px-4 py-4"><Trans>Feeds for adults are hidden.</Trans></AdultLeftOut>}
    </div></div>
  );
}

function News({ query }: { query: string }) {
  const loaded = useKept(entityLoads.trend(query));
  const news = shownNews(loaded.value);
  const names = [...(news?.about ? [news.about] : []), ...(news?.others ?? [])];
  if (!news) return <div className="px-4"><div className={LIST}><Note onRetry={loaded.error ? loaded.retry : undefined}>{loaded.error ?? (loaded.value ? t`None of the links people share now are about this.` : t`Looking through the links people share…`)}</Note></div></div>;
  return (
    <div className="flex flex-col gap-4 px-4">
      {news.stories.length > 0 && <div className={LIST}><StoryRows stories={news.stories}/></div>}
      {names.length > 0 && <div className={LIST}><EntityRows names={names}/></div>}
    </div>
  );
}

/** Who or what was searched for, when trending pages name it: only one of that name, or it isn't sure who is meant. */
function InTheNews({ query }: { query: string }) {
  const about = shownNews(useKept(entityLoads.trend(query)).value)?.about;
  return about ? <div className="px-4 pb-4"><div className={LIST}><EntityRows names={[about]}/></div></div> : null;
}

/** People listed before the posts; the rest are on their own tab. */
const FIRST_PEOPLE = 3;

/** Everything a search finds, whether it was typed as "nfl" or "#nfl" (design: Explore Screen, all results). */
export default function Results({ query }: { query: string }) {
  const tag = asTag(query);
  const found = useFoundPeople(query);
  // An address or a name that can't be a hashtag finds accounts and feeds only.
  const tabs = TABS.filter((tab) => tag || !["Top", "Latest", "Tags"].includes(tab));
  const [picked, setPicked] = useState<Tab>(tabs[0]);
  const [choices, setChoices] = useState<Choices>({ within: "", network: "", media: false, following: false });
  const groups = shownGroups(found.all);
  const people = found.all.filter(({ group }) => !group);
  const { within, network, media, following } = choices;
  const scope: PostScope | undefined = within || network || following ? { ...(within ? { within } : {}), ...(network ? { network } : {}), following } : undefined;
  const plain = !scope && !media;
  return (
    <>
      <div role="group" aria-label={t`Results`} className="no-scrollbar mb-3.5 flex gap-1 overflow-x-auto border-b border-hair px-2.5">
        {tabs.map((tab) => <button key={tab} type="button" aria-pressed={picked === tab} onClick={() => setPicked(tab)} className={`relative min-h-[42px] flex-none px-2.5 text-[14.5px] font-bold ${picked === tab ? "text-ink after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-ink after:content-['']" : "text-ink2"}`}>{TAB_NAMES[tab]}</button>)}
      </div>
      {tag && (picked === "Top" || picked === "Latest") && <>
        <Narrow choices={choices} onChange={setChoices}/>
        {picked === "Top" && plain && <>
          <InTheNews query={query}/>
          {(!found.loaded || people.length > 0) && !found.error && <div className="pb-4">
            <Accounts few found={found} accounts={people.slice(0, FIRST_PEOPLE)} none={t`No people found.`}/>
            {people.length > FIRST_PEOPLE && <div className="pt-2 text-center"><button type="button" onClick={() => setPicked("People")} className="min-h-[36px] text-[13px] font-semibold text-accent"><Trans>All people</Trans></button></div>}
          </div>}
        </>}
        <TagPosts key={`${picked} ${within} ${network} ${following}`} tag={tag} words={query} scope={scope} media={media} top={picked === "Top"}/>
      </>}
      {picked === "People" && <Accounts found={found} accounts={people} none={t`No people found. Try their full address, such as @name@server or name.bsky.social.`}/>}
      {picked === "Groups" && <Accounts found={found} accounts={groups} none={t`No groups found. Try a group’s full address, such as @name@server.`}/>}
      {tag && picked === "Tags" && <Tags tag={tag} query={query}/>}
      {picked === "Feeds" && <Feeds query={query}/>}
      {picked === "News" && <News query={query}/>}
    </>
  );
}
