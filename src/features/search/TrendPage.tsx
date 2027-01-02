import { plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import type { Router } from "framework7/types";
import { EntityFacts, EntityRows, StoryRows } from "../../components/Entities";
import Picture from "../../components/Picture";
import { PostTile } from "../../components/QuotedPost";
import Screen from "../../components/Screen";
import Icon from "../../components/ui/Icon";
import Note from "../../components/ui/Note";
import { entityLoads, shownNews } from "../../lib/api/entities";
import { exploreLoads } from "../../lib/api/exploreLoads";
import { askRelationships, useRelationship } from "../../lib/api/follows";
import { peekKept } from "../../lib/api/kept";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import { useSignedInUserId } from "../../lib/api/session";
import { showBars } from "../../lib/barScroll";
import { siteOf } from "../../lib/coverage";
import { asTag } from "../../lib/hashtags";
import { linkCount, photoCount, videoCount } from "../../lib/i18n/counts";
import { compact, number } from "../../lib/i18n/format";
import { blursAuthor } from "../../lib/moderationView";
import { go, goBackToOpener, openPost, openResults, openTag } from "../../lib/nav";
import { webAddress } from "../../lib/share";
import { mediaTiles, posters, relatedTags, topPosts, type Poster } from "../../lib/trendStory";
import { useKept } from "../../lib/useKept";
import AccountRow from "./AccountRow";
import { shownGroups } from "./found";
import { ClearButton, RoundButton, SearchTop } from "./SearchField";
import StoryCards, { type StoryCard } from "./StoryCards";
import { useAllChecked } from "../../lib/mediaChecks";

const TILES = "flex flex-col gap-2.5";
/** The first ones by name: "Ana, Ben and 3 more". */
function some(names: string[]): string {
  const [first, second, third] = names;
  if (names.length < 2) return first ?? "";
  if (names.length === 2) return t`${first} and ${second}`;
  return names.length === 3 ? t`${first}, ${second} and ${third}` : t`${first}, ${second} and ${names.length - 2} more`;
}

function PosterRow({ poster: { author, posts } }: { poster: Poster }) {
  const known = useRelationship(author.id);
  return (
    <AccountRow tile line={plural(posts, { one: `${compact.format(posts)} post about this`, other: `${compact.format(posts)} posts about this` })} follows={known !== undefined && !known.isSelf}
      account={{ id: author.id, name: author.name, handle: author.handle, avatarUrl: author.avatar ?? null, following: known?.following ?? false, requested: known?.requested ?? false }}/>
  );
}

function PeopleTiles({ people }: { people: Poster[] }) {
  const ids = people.map(({ author }) => author.id).join(" ");
  useEffect(() => { void askRelationships(ids.split(" ")); }, [ids]);
  return <div className={TILES}>{people.map((poster) => <PosterRow key={poster.author.id} poster={poster}/>)}</div>;
}

function OpenTrend({ name, tag, words, onAll }: { name: string; tag: string; words?: string; onAll: () => void }) {
  useKeywordFiltersVersion();
  const loads = entityLoads.trend(name);
  // What was known when the trend opened comes first; what comes later goes behind the posts, so the first card isn't missed.
  const [known] = useState(() => peekKept(loads.key) !== null);
  const news = shownNews(useKept(loads).value);
  const found = useKept(exploreLoads.tag(tag, words));
  const groups = shownGroups(useKept(exploreLoads.people(words ?? name.replace(/^[#＃]/, ""))).value?.people);
  const posts = found.value?.posts ?? [];
  const top = topPosts(posts);
  const tiles = mediaTiles(useAllChecked(posts));
  const clips = tiles.filter(({ video }) => video).length;
  const makers = new Set(tiles.map(({ post }) => post.author.id ?? post.author.handle)).size;
  const people = posters(posts);
  const tags = relatedTags(posts, tag);
  const [first] = top;

  // Each card has a picture (as designed): its own, else the next of those that came with the posts and the news.
  const pool = [...new Set([...tiles.map(({ src }) => src), ...(news?.stories ?? []).flatMap(({ image }) => image ?? [])])];
  let next = 0;
  const picture = (own?: string | null) => own ?? (pool.length > 0 ? pool[next++ % pool.length] : null);

  const about: StoryCard[] = news?.about ? [{
    key: "about", icon: "info", label: t({ message: "About", comment: "Card: who or what this is" }), picture: news.about.photo?.url ?? null, face: news.about.kind === "person", size: news.about.intro ? "medium" : "large",
    body: <EntityFacts about={news.about} heading={2}/>,
    source: { title: news.about.name, detail: news.about.wikipedia ? t`Wikidata and Wikipedia` : "Wikidata", picture: news.about.picture },
    share: news.about.wikipedia ?? undefined,
  }] : [];
  const cards: StoryCard[] = [
    ...(known ? about : []),
    ...(!found.value || first ? [{
      key: "posts", icon: "quotes", label: t`Top posts`, picture: picture(),
      body: found.error ? <Note onRetry={found.retry}>{found.error}</Note> : !first ? <Note><Trans>Loading posts…</Trans></Note>
        : <div className={TILES}>{top.map(({ post }) => <PostTile key={post.id} story post={post} context="Discover" className="rounded-[18px]"/>)}</div>,
      ...(first ? {
        source: { title: first.post.author.name, detail: first.post.author.handle, picture: blursAuthor(first.post) ? null : first.post.author.avatar, person: first.post.author.name },
        post: first.post, share: first.post.live && webAddress(first.post.live.uri),
      } : { source: { title: name, detail: t`Finding posts on both networks` } }),
    }] : []),
    ...(known ? [] : about),
    ...(tiles.length > 0 ? [{
      key: "media", icon: "image", label: t`Photos & video`, many: String(tiles.length), picture: picture(), size: "medium" as const,
      body: <div className="grid grid-cols-2 gap-2">{tiles.map(({ post, src, alt, video }) => (
        <button key={src} type="button" aria-label={alt ? t`Open the post by ${post.author.name}: ${alt}` : t`Open the post by ${post.author.name}`} onClick={() => openPost(post)} className="relative aspect-square w-full overflow-hidden rounded-[14px] bg-chip">
          <Picture src={src} alt="" loading="lazy" className="h-full w-full object-cover"/>
          {video && <span className="absolute bottom-2 left-2 grid h-[30px] w-[30px] place-items-center rounded-full bg-black/55 text-white"><Icon name="play" size={13} filled/></span>}
        </button>
      ))}</div>,
      source: {
        title: some([...(clips < tiles.length ? [photoCount(tiles.length - clips)] : []), ...(clips > 0 ? [videoCount(clips)] : [])]),
        detail: plural(makers, { one: `From ${number(makers)} person`, other: `From ${number(makers)} people` }), picture: tiles[0].src,
      },
    }] : []),
    ...(news?.stories.length ? [{
      key: "news", icon: "globe-simple", label: t`News`, many: linkCount(news.stories.length), picture: picture(news.stories[0].image),
      body: <div className={TILES}><StoryRows tiles stories={news.stories}/></div>,
      source: { title: news.stories[0].title, detail: siteOf(news.stories[0].url), picture: news.stories[0].image }, share: news.stories[0].url,
    }] : []),
    ...(news?.others.length ? [{
      key: "who", icon: "book-open-text", label: t`Who’s who`, picture: picture(),
      body: <div className={TILES}><EntityRows tiles names={news.others}/></div>,
      source: { title: some(news.others.map((other) => other.name)), detail: t`Named in the same news`, picture: news.others[0].picture },
    }] : []),
    ...(groups.length > 0 ? [{
      key: "groups", icon: "users-three", label: t`Groups`, many: String(groups.length), picture: picture(),
      body: <div className={TILES}>{groups.map((group) => <AccountRow key={group.id} tile account={group} line={group.note}/>)}</div>,
      source: { title: groups[0].name ?? groups[0].handle ?? t`Groups`, detail: t`Groups you can join`, picture: groups[0].avatarUrl },
    }] : []),
    ...(people.length > 1 ? [{
      key: "people", icon: "user", label: t`People`, many: String(people.length), picture: picture(),
      body: <PeopleTiles people={people}/>,
      source: { title: some(people.map(({ author }) => author.name)), detail: t`Posting about this most`, picture: people[0].author.avatar, person: people[0].author.name },
    }] : []),
    ...(tags.length > 0 ? [{
      key: "tags", icon: "hash", label: t`Related tags`, picture: picture(),
      body: <div className="flex flex-wrap gap-2">{tags.map((one) => <button key={one} type="button" onClick={() => openTag(one.toLocaleLowerCase())} className="min-h-[38px] max-w-full truncate rounded-full bg-surface px-3.5 text-[14px] font-semibold">#{one}</button>)}</div>,
      source: { title: tags.length === 1 ? `#${tags[0]}` : t`#${tags[0]} and ${tags.length - 1} more`, detail: t`Tags people use with this` },
    }] : []),
  ];
  return cards.length > 0 ? <StoryCards cards={cards} onAll={onAll}/> : <div className="flex-1"><Note><Trans>No posts found.</Trans></Note></div>;
}

/**
 * A trend, or what was searched for, as cards (design: Explore Screen, story): what it is about, when that is sure, the posts that drew
 * most, pictures, the news and whom it names, groups, who posts most, and hashtags people use with it.
 */
export default function TrendPage({ f7route }: { f7route?: Router.Route }) {
  const name = (f7route?.query?.name ?? "").trim().slice(0, 100);
  const words = f7route?.query?.words?.trim().slice(0, 100) || undefined;
  const tag = asTag(f7route?.query?.tag ?? name);
  const userId = useSignedInUserId();
  const all = () => openResults(words ?? name);
  // Explore may have been scrolled down to the trend, which hides the tab bar, and nothing on this page scrolls it back.
  useEffect(showBars, []);
  return (
    <Screen ownHeader contentClassName="app-own-insets app-trend">
      <h1 className="sr-only">{name}</h1>
      <SearchTop onBack={() => goBackToOpener("/search/")} end={tag && <RoundButton icon="list-bullets" label={t`All results`} onPress={all}/>}>
        <button type="button" aria-label={t`Change the search: ${name}`} onClick={all} className="min-w-0 flex-1 truncate text-left text-[15px] text-ink">{name}</button>
        <ClearButton onPress={() => go("/search/")}/>
      </SearchTop>
      {!tag ? <Note><Trans>This isn’t a trend.</Trans></Note>
        : userId === null ? <Note><Trans>Sign in to see what people say about this.</Trans></Note>
        : <OpenTrend key={`${userId} ${tag} ${words ?? ""}`} name={name} tag={tag} words={words} onAll={all}/>}
    </Screen>
  );
}
