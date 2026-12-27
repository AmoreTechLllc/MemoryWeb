import { useEffect, useState } from "react";
import Avatar from "../../components/ui/Avatar";
import FollowTagButton from "../../components/FollowTagButton";
import TagPosts from "../../components/TagPosts";
import { EntityRows } from "../../components/Entities";
import Note from "../../components/ui/Note";
import Icon from "../../components/ui/Icon";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import { go, openPost, openTag, openTrend } from "../../lib/nav";
import { followAccount, packPath, personPath } from "../../lib/api/accounts";
import { entityLoads, shownNews } from "../../lib/api/entities";
import { cardOfTrend, EXPLORE_CATEGORIES, type ExploreCategory, type ExplorePerson, type ExploreTrend } from "../../lib/api/explore";
import { markFeedsStale } from "../../lib/api/feed";
import { useFollowedHashtags } from "../../lib/api/followedHashtags";
import { exploreLoads } from "../../lib/api/exploreLoads";
import { loadKept, prefetchKept } from "../../lib/api/kept";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import { asTag } from "../../lib/hashtags";
import { useKept } from "../../lib/useKept";
import TrendingLinkRow from "./TrendingLinks";

const TYPING_PAUSE_MS = 350;
const HEADING = "font-mono text-[11px] font-semibold uppercase tracking-wider text-ink2";
const LIST = "overflow-hidden rounded-[14px] border border-rule bg-surface";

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

/** People listed before the posts; the rest open below them. */
const FIRST_PEOPLE = 3;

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
    people: [...first?.people ?? [], ...(more?.people ?? []).filter(({ id }) => !known.has(id))],
    loaded: first !== null, looking: first?.partial === true && !more, partial: more?.partial === true,
    error: found.error, retry: found.retry,
  };
}

/** Who or what was searched for, when trending pages name it: only one of that name, or it isn't sure who is meant. */
function InTheNews({ query }: { query: string }) {
  const about = shownNews(useKept(entityLoads.trend(query)).value)?.about;
  if (!about) return null;
  return (
    <section className="px-4 pt-5">
      <h2 className={`px-1 pb-2 ${HEADING}`}>In the news</h2>
      <div className={LIST}><EntityRows names={[about]}/></div>
    </section>
  );
}

/** What a search finds, whether it was typed as "nfl" or "#nfl": the hashtag to open or follow, people, and the posts that say either. */
function SearchResults({ query }: { query: string }) {
  const found = useFoundPeople(query);
  const [all, setAll] = useState(false);
  const tag = asTag(query);
  const { people } = found;
  return (
    <>
      <div className="px-4">
        {tag && <div className={`mb-4 flex items-center gap-3 pr-3.5 ${LIST}`}>
          <button type="button" onClick={() => openTag(tag, query)} className="flex min-h-[48px] min-w-0 flex-1 items-center gap-3 pl-3.5 text-left text-[14px] font-semibold"><Icon name="hash" size={17}/><span className="min-w-0 flex-1 truncate">{tag}</span></button>
          <FollowTagButton tag={tag}/>
        </div>}
        <h2 className={`px-1 pb-2 ${HEADING}`}>People</h2>
        <div className={`${LIST} ${tag && !found.loaded && !found.error ? "min-h-[176px]" : ""}`}>
          {found.error ? <Note onRetry={found.retry}>{found.error}</Note>
            : !found.loaded || (found.looking && !people.length) ? <Note>Searching the fediverse and Bluesky…</Note>
            : people.length ? people.slice(0, tag && !all ? FIRST_PEOPLE : undefined).map((person) => <PersonRow key={person.id} person={person}/>)
            : <Note>No people found. Try their full address, such as @name@server or name.bsky.social.</Note>}
        </div>
        {tag && !all && people.length > FIRST_PEOPLE && <div className="pt-2 text-center"><button type="button" onClick={() => setAll(true)} className="min-h-[36px] text-[13px] font-semibold text-accent">Show more people</button></div>}
        {found.partial && <Note onRetry={found.retry}>Part of the search didn’t answer in time.</Note>}
      </div>
      <InTheNews query={query}/>
      {tag && <section className="pt-5">
        <h2 className={`px-5 pb-2 ${HEADING}`}>Posts</h2>
        <TagPosts tag={tag} words={query}/>
      </section>}
    </>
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

const FIRST_LINKS = 4;

function TrendingLinks({ category }: { category: ExploreCategory | null }) {
  const found = useKept(exploreLoads.links(category));
  const [all, setAll] = useState(false);
  // A page has no post around it to put behind a warning, so any of the reader's filters leaves it out.
  const links = (found.value ?? []).filter((link) => !matchedKeywordFilter({ text: "", linkCard: cardOfTrend(link) }, "Discover"));
  return (
    <section className="px-4 pt-5">
      <h2 className={`px-1 pb-2 ${HEADING}`}>Trending links</h2>
      <div className={LIST}>
        {links.length > 0 ? links.slice(0, all ? undefined : FIRST_LINKS).map((link) => <TrendingLinkRow key={link.url} link={link}/>)
          : found.error ? <Note onRetry={found.retry}>{found.error}</Note>
          : <Note>{found.value ? "No links are trending right now." : "Loading links…"}</Note>}
      </div>
      {!all && links.length > FIRST_LINKS && <div className="pt-3 text-center"><button type="button" onClick={() => setAll(true)} className="min-h-[36px] text-[13px] font-semibold text-accent">Show more</button></div>}
    </section>
  );
}

/** The followed hashtags, first on Explore (design: "Yours."). Nothing while there are none. */
function FollowedTags() {
  const { tags } = useFollowedHashtags();
  if (tags.length === 0) return null;
  return (
    <section className="pb-5">
      <div className="flex items-baseline justify-between gap-3 px-5 pb-2.5">
        <h2 className="font-serif text-[22px] font-semibold tracking-[-0.02em]">Yours.</h2>
        <span className="font-mono text-[10.5px] uppercase tracking-[0.05em] text-ink2">Tags you follow</span>
      </div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4">
        {tags.map((tag) => (
          <button key={tag} type="button" aria-label={`Open #${tag}`} onPointerDown={() => prefetchKept([exploreLoads.tag(tag)])} onClick={() => openTag(tag)} className="flex max-w-[240px] flex-none items-center gap-2.5 rounded-[16px] border border-hair bg-surface py-1.5 pl-1.5 pr-3.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-chip text-accent-ico"><Icon name="hash" size={17}/></span>
            <span className="min-w-0 truncate text-[14px] font-bold">{tag}</span>
          </button>
        ))}
      </div>
    </section>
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
        ? <PostList>{posts.slice(0, all ? undefined : FIRST_POPULAR).map(({ post, filter }) => <PostCard key={post.id} post={post} keywordFilter={filter} onOpen={() => openPost(post)}/>)}</PostList>
        : <div className="px-4"><div className={LIST}>{popular.error ? <Note onRetry={popular.retry}>{popular.error}</Note> : <Note>{popular.value ? "No popular posts here yet." : "Loading popular posts…"}</Note>}</div></div>}
      {!all && posts.length > FIRST_POPULAR && <div className="pt-3 text-center"><button type="button" onClick={() => setAll(true)} className="min-h-[36px] text-[13px] font-semibold text-accent">Show more</button></div>}
    </section>
  );
}

function TrendRow({ trend, place, onQuery }: { trend: ExploreTrend; place?: number; onQuery: (query: string) => void }) {
  return (
    <button type="button" onPointerDown={() => trend.tag && prefetchKept([exploreLoads.tag(trend.tag), entityLoads.trend(trend.name)])} onClick={() => (trend.tag ? openTrend(trend.name, trend.tag) : onQuery(trend.name))} className="flex min-h-[52px] w-full items-center gap-3 border-b border-hair px-3.5 py-2 text-left last:border-0">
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
  const named = trends.value?.flatMap(({ name, tag }) => (tag ? [name] : [])).join("\n") ?? "";
  useEffect(() => {
    if (named) prefetchKept(named.split("\n").map((name) => entityLoads.trend(name)));
  }, [named]);
  return (
    <>
      <FollowedTags/>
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
      <TrendingLinks key={`links-${category ?? "all"}`} category={category}/>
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
 * Explore for a signed-in account: trending topics, popular hashtags, links and posts by
 * category, suggested people and starter packs, and search. People come from the whole fediverse and Bluesky's network; posts are found by hashtag or word, among those that reached Memory.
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
  // "nfl" and "#nfl" are one search; capitals stay, because they show where the words of "FinalFantasy" are.
  const words = typed.replace(/^#/, "").trim();
  return <SearchResults key={words} query={words}/>;
}
