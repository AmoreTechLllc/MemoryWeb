import { cssImage } from "../../lib/cssImage";
import { plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import LinkPreviewImage from "../../components/LinkPreviewImage";
import TintedPart from "../../components/TintedPart";
import Note from "../../components/ui/Note";
import InYourLanguage from "../../components/InYourLanguage";
import Icon from "../../components/ui/Icon";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import { go, openPost, openTag, openTrend } from "../../lib/nav";
import { packPath } from "../../lib/api/accounts";
import { entityLoads, shownNews } from "../../lib/api/entities";
import { cardOfTrend, EXPLORE_CATEGORIES, type ExploreCategory, type ExploreTrend } from "../../lib/api/explore";
import type { FeedPage } from "../../lib/api/feed";
import { feedPath } from "../../lib/api/feeds";
import { useFollowedHashtags } from "../../lib/api/followedHashtags";
import { exploreLoads } from "../../lib/api/exploreLoads";
import { prefetchKept } from "../../lib/api/kept";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import { allowedPacks, allowedPeople, allowedTrends } from "../../lib/recommended";
import { mediaTiles } from "../../lib/trendStory";
import { readAsPressed } from "../../lib/useFeedPreview";
import { useKept } from "../../lib/useKept";
import { useFeedsNamed } from "../../lib/useFeedsNamed";
import { usePinnedFeeds } from "../../lib/usePinnedFeeds";
import { FeedPicture } from "../feeds/FeedParts";
import AccountRow from "./AccountRow";
import { personLine } from "./found";
import Results, { LIST } from "./Results";
import { PartHeading } from "./SearchField";
import TrendingLinkRow from "./TrendingLinks";
import { peopleCount, postCount } from "../../lib/i18n/counts";
import { compact } from "../../lib/i18n/format";
import { useAllChecked } from "../../lib/mediaChecks";

const TYPING_PAUSE_MS = 350;
const INSET_LIST = `mx-4 ${LIST}`;
/** For a hook that must run where there is nothing to load. */
const NO_POSTS = { key: "no-posts", load: async (): Promise<FeedPage> => ({ posts: [], nextCursor: null }) };

const peopleToday = (many: number) => plural(many, { one: `${compact.format(many)} person today`, other: `${compact.format(many)} people today` });

function trendDetail(trend: ExploreTrend) {
  const where = trend.source === "bluesky" ? t`Trending on Bluesky`
    : trend.networks.length === 2 ? t`Fediverse and Bluesky` : trend.networks[0] === "at" ? "Bluesky" : t`Fediverse`;
  const people = trend.source === "bluesky" || trend.people === null ? null : peopleToday(trend.people);
  return [trend.category && EXPLORE_CATEGORIES[trend.category], people, where].filter(Boolean).join(" · ");
}

function CategoryChips({ picked, onPick }: { picked: ExploreCategory | null; onPick: (category: ExploreCategory | null) => void }) {
  const options: [ExploreCategory | null, string][] = [[null, t`All`], ...(Object.entries(EXPLORE_CATEGORIES) as [ExploreCategory, string][])];
  return (
    <div role="group" aria-label={t`Category`} className="no-scrollbar mb-4 flex gap-2 overflow-x-auto px-4">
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
    <section className="pt-7">
      <PartHeading>{t`Trending links.`}</PartHeading>
      <div className={INSET_LIST}>
        {links.length > 0 ? links.slice(0, all ? undefined : FIRST_LINKS).map((link) => <TrendingLinkRow key={link.url} link={link}/>)
          : found.error ? <Note onRetry={found.retry}>{found.error}</Note>
          : <Note>{found.value ? t`No links are trending right now.` : t`Loading links…`}</Note>}
      </div>
      {!all && links.length > FIRST_LINKS && <div className="pt-3 text-center"><button type="button" onClick={() => setAll(true)} className="min-h-[36px] text-[13px] font-semibold text-accent"><Trans>Show more</Trans></button></div>}
    </section>
  );
}

const PICTURE = "relative grid h-10 w-10 flex-none place-items-center overflow-hidden rounded-[12px] bg-chip text-accent-ico";
const YOURS = "flex max-w-[240px] flex-none items-center gap-2.5 rounded-[18px] border border-hair bg-surface py-1.5 pl-1.5 pr-3.5 text-left";
/** So many followed hashtags get their picture and count; the ones after them only their name. */
const TOLD_TAGS = 6;

function YourTag({ tag, told }: { tag: string; told: boolean }) {
  return (
    <button type="button" aria-label={t`Open #${tag}`} onPointerDown={() => prefetchKept([exploreLoads.tag(tag)])} onClick={() => openTag(tag)} className={YOURS}>
      {told ? <ToldTag tag={tag}/> : <><span className={PICTURE}><Icon name="hash" size={17}/></span><span className="min-w-0 truncate text-[14px] font-bold">#{tag}</span></>}
    </button>
  );
}

function ToldTag({ tag }: { tag: string }) {
  const [picture] = mediaTiles(useAllChecked(useKept(exploreLoads.tag(tag)).value?.posts ?? [], 1));
  const today = useKept(exploreLoads.tagActivity(tag)).value?.today ?? 0;
  return <>
    <span className={PICTURE}><Icon name="hash" size={17}/>{picture && <LinkPreviewImage src={picture.src} className="absolute inset-0 h-full w-full object-cover"/>}</span>
    <span className="min-w-0"><span className="block truncate text-[14px] font-bold">#{tag}</span>{today > 0 && <span className="block truncate font-mono text-[11px] text-accent"><Trans>{compact.format(today)} today</Trans></span>}</span>
  </>;
}

/** The followed hashtags and feeds, first on Explore (design: "Yours."). Nothing while there are none. */
function Yours() {
  const { tags } = useFollowedHashtags();
  const { followed } = usePinnedFeeds();
  const { feeds } = useFeedsNamed(followed);
  if (tags.length === 0 && feeds.length === 0) return null;
  return (
    <section className="pb-5 pt-1">
      <PartHeading aside={feeds.length === 0 ? t`Tags you follow` : tags.length === 0 ? t`Feeds you follow` : t`Tags and feeds you follow`}>{t`Yours.`}</PartHeading>
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4">
        {tags.map((tag, index) => <YourTag key={tag} tag={tag} told={index < TOLD_TAGS}/>)}
        {feeds.map((feed) => (
          <button key={feed.uri} type="button" aria-label={t`Open the feed ${feed.name}`} onPointerDown={() => readAsPressed(feed.uri)} onClick={() => go(feedPath(feed.uri))} className={YOURS}>
            <FeedPicture feed={feed} iconSize={17} className="h-10 w-10 flex-none rounded-[12px]"/>
            <span className="min-w-0"><span className="block truncate text-[14px] font-bold">{feed.name}</span><span className="block truncate font-mono text-[11px] text-ink2"><Trans>Feed</Trans></span></span>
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
    <section className="pt-7">
      <PartHeading>{t`Popular posts.`}</PartHeading>
      {posts.length > 0
        ? <PostList>{posts.slice(0, all ? undefined : FIRST_POPULAR).map(({ post, filter }) => <PostCard key={post.id} post={post} keywordFilter={filter} onOpen={() => openPost(post)}/>)}</PostList>
        : <div className="px-4"><div className={LIST}>{popular.error ? <Note onRetry={popular.retry}>{popular.error}</Note> : <Note>{popular.value ? t`No popular posts here yet.` : t`Loading popular posts…`}</Note>}</div></div>}
      {!all && posts.length > FIRST_POPULAR && <div className="pt-3 text-center"><button type="button" onClick={() => setAll(true)} className="min-h-[36px] text-[13px] font-semibold text-accent"><Trans>Show more</Trans></button></div>}
    </section>
  );
}

const NETWORKS = { ap: [t`Fediverse`, "bg-[#6364ff]"], at: ["Bluesky", "bg-[#1185fe]"] } as const;
/** The cards shown before "Show more". */
const FIRST_TRENDS = 5;

/** A trend with a picture from its posts or its news, and one line on what it is about when that is known. */
function TrendCard({ trend, onQuery }: { trend: ExploreTrend; onQuery: (query: string) => void }) {
  const { name, tag, posts, people, networks, pace } = trend;
  const news = shownNews(useKept(entityLoads.trend(name)).value);
  const found = useKept(tag ? exploreLoads.tag(tag) : NO_POSTS);
  const [first] = mediaTiles(useAllChecked(found.value?.posts ?? [], 1));
  const picture = first?.src ?? news?.stories.find(({ image }) => image)?.image ?? news?.about?.photo?.url ?? null;
  const line = news?.stories[0]?.title ?? news?.about?.description ?? (trend.category && EXPLORE_CATEGORIES[trend.category]);
  // Bluesky's own list doesn't say how many people that is.
  const many = trend.source === "bluesky" ? t`Trending on Bluesky` : posts !== null ? postCount(posts, compact.format(posts)) : people !== null ? peopleToday(people) : null;
  return (
    <button type="button" onClick={() => (tag ? openTrend(name, tag) : onQuery(name))} className="flex w-full flex-col overflow-hidden rounded-[34px] border border-hair bg-surface text-left">
      <span className="relative grid h-[150px] w-full flex-none place-items-center bg-chip text-ink/20">
        <Icon name="hash" size={56}/>
        {picture && <LinkPreviewImage src={picture} className="absolute inset-0 h-full w-full object-cover"/>}
        {pace && <span className={`absolute left-3.5 top-3 rounded-full px-2 py-[3px] font-mono text-[10.5px] uppercase tracking-[0.05em] text-white ${pace === "hot" ? "bg-[#9a4a2c]" : "bg-[#16150f]"}`}>{pace === "hot" ? t({ message: "Hot", comment: "A trend that many more people than usual use" }) : t({ message: "New", comment: "A trend that hardly anyone used before" })}</span>}
      </span>
      <TintedPart as="span" picture={picture} className="w-full flex-1">
        <span className="relative block px-4.5 pb-4 pt-3">
          <span className="block break-words font-serif text-[21px] font-semibold leading-[1.2] tracking-[-0.015em] text-pretty">{name}</span>
          {line && <span className="mt-1.5 line-clamp-2 text-[14px] leading-[1.42] text-ink2">{line}</span>}
          <span className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink2">
            {many && <span className="font-mono text-[11.5px]">{many}</span>}
            {networks.map((network) => <span key={network} className="flex items-center gap-1.5"><i className={`h-1.5 w-1.5 rounded-full ${NETWORKS[network][1]}`}/>{NETWORKS[network][0]}</span>)}
          </span>
        </span>
      </TintedPart>
    </button>
  );
}

/** A hashtag in a list, with how many people use it. */
function TagRow({ trend, onQuery }: { trend: ExploreTrend; onQuery: (query: string) => void }) {
  return (
    <button type="button" onPointerDown={() => trend.tag && prefetchKept([exploreLoads.tag(trend.tag), entityLoads.trend(trend.name)])} onClick={() => (trend.tag ? openTrend(trend.name, trend.tag) : onQuery(trend.name))} className="flex min-h-[52px] w-full items-center gap-3 border-b border-hair px-3.5 py-2 text-left last:border-0">
      <span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-semibold">{trend.name}</span><span className="block text-[13px] leading-[1.35] text-ink2">{trendDetail(trend)}</span></span>
      {trend.posts !== null && <span className="shrink-0 font-mono text-[10px] text-ink2">{postCount(trend.posts, compact.format(trend.posts))}</span>}
    </button>
  );
}

function Browse({ onQuery }: { onQuery: (query: string) => void }) {
  const [category, setCategory] = useState<ExploreCategory | null>(null);
  const trends = useKept(exploreLoads.trends(category));
  const tags = useKept(exploreLoads.popularTags(category));
  useKeywordFiltersVersion();
  const trending = trends.value && allowedTrends(trends.value);
  // What is trending is listed there; the rest is what people use as much as ever.
  const rising = new Set(trends.value?.map((trend) => trend.name.toLocaleLowerCase()));
  const busy = tags.value ? allowedTrends(tags.value).filter((trend) => !rising.has(trend.name.toLocaleLowerCase())).slice(0, 5) : null;
  const people = useKept(exploreLoads.suggested());
  const [all, setAll] = useState(false);
  const packs = useKept(exploreLoads.packs());
  const suggested = people.value && allowedPeople(people.value);
  const suggestedPacks = allowedPacks(packs.value ?? []);
  // The posts of what is listed are loaded ahead, a few at a time from the top, so a tapped hashtag opens to them.
  const ahead = [...(trending ?? []), ...(busy ?? [])].flatMap(({ tag }) => (tag ? [tag] : [])).join(" ");
  useEffect(() => {
    if (ahead) prefetchKept(ahead.split(" ").map((tag) => exploreLoads.tag(tag)));
  }, [ahead]);
  const named = trending?.flatMap(({ name, tag }) => (tag ? [name] : [])).join("\n") ?? "";
  useEffect(() => {
    if (named) prefetchKept(named.split("\n").map((name) => entityLoads.trend(name)));
  }, [named]);
  return (
    <>
      <Yours/>
      <CategoryChips picked={category} onPick={(next) => { setCategory(next); setAll(false); }}/>
      <section>
        <PartHeading aside={t`Across your networks`}>{t`Trending.`}</PartHeading>
        {trending?.length
          ? <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-3 px-3.5">{trending.slice(0, all ? undefined : FIRST_TRENDS).map((trend) => <TrendCard key={`${trend.source}:${trend.name}`} trend={trend} onQuery={onQuery}/>)}</div>
          : <div className="px-4"><div className={LIST}><Note onRetry={trends.error ? trends.retry : undefined}>{trends.error ?? (!trending ? t`Loading trends…` : category ? t`Nothing in ${EXPLORE_CATEGORIES[category]} is trending right now.` : t`Nothing is trending yet.`)}</Note></div></div>}
        {!all && (trending?.length ?? 0) > FIRST_TRENDS && <div className="pt-3 text-center"><button type="button" onClick={() => setAll(true)} className="min-h-[36px] text-[13px] font-semibold text-accent"><Trans>Show more</Trans></button></div>}
      </section>
      {(tags.error || busy === null || busy.length > 0) && <section className="pt-7">
        <PartHeading>{t`Popular hashtags.`}</PartHeading>
        <div className={INSET_LIST}>
          {tags.error ? <Note onRetry={tags.retry}>{tags.error}</Note>
            : !busy ? <Note><Trans>Loading hashtags…</Trans></Note>
            : busy.map((trend) => <TagRow key={trend.name} trend={trend} onQuery={onQuery}/>)}
        </div>
      </section>}
      <TrendingLinks key={`links-${category ?? "all"}`} category={category}/>
      <PopularPosts key={category ?? "all"} category={category}/>
      <section className="pt-7">
        <PartHeading>{t`Suggested for you.`}</PartHeading>
        <div className={INSET_LIST}>
          {people.error ? <Note onRetry={people.retry}>{people.error}</Note>
            : !suggested ? <Note><Trans>Finding people…</Trans></Note>
            : suggested.length ? suggested.map((person) => <AccountRow key={person.id} account={person} line={personLine(person)}/>)
            : <Note><Trans>No suggestions right now.</Trans></Note>}
        </div>
      </section>
      {suggestedPacks.length > 0 && <section className="pt-7">
        <PartHeading aside={<button type="button" onClick={() => go("/starter-packs/")} className="flex-none text-[13px] font-semibold text-accent"><Trans>See all</Trans></button>}>{t`Starter packs.`}</PartHeading>
        <div className={INSET_LIST}>
          {suggestedPacks.slice(0, 4).map((pack) => (
            <button key={pack.uri} type="button" onClick={() => go(packPath(pack.uri))} className="flex min-h-[58px] w-full items-center gap-3 border-b border-hair px-3.5 text-left last:border-0">
              {pack.avatar ? <span className="h-10 w-10 shrink-0 rounded-[11px] bg-cover bg-center" style={{ backgroundImage: cssImage(pack.avatar) }}/> : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] bg-chip text-ink2"><Icon name="users-three" size={18}/></span>}
              <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold"><InYourLanguage text={pack.name} hint={pack.description}/></span><span className="block truncate text-[12px] text-ink2">{[pack.members === null ? null : peopleCount(pack.members), pack.curatorHandle && t`by ${pack.curatorHandle}`].filter(Boolean).join(" · ")}</span></span>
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
  if (typed.length < 2 || typed === "#") return <div className="px-1.5"><Note><Trans>Type at least two characters.</Trans></Note></div>;
  if (settled !== typed) return <div className="px-1.5"><Note><Trans>Searching…</Trans></Note></div>;
  // "nfl" and "#nfl" are one search; capitals stay, because they show where the words of "FinalFantasy" are.
  const words = typed.replace(/^#/, "").trim();
  return <Results key={words} query={words}/>;
}
