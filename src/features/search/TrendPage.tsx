import { useRef, useState, type ReactNode } from "react";
import type { Router } from "framework7/types";
import { EntityFacts, EntityRows, StoryRows } from "../../components/Entities";
import LinkPreviewImage from "../../components/LinkPreviewImage";
import Picture from "../../components/Picture";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import Screen from "../../components/Screen";
import Icon from "../../components/ui/Icon";
import Note from "../../components/ui/Note";
import { entityLoads, shownNews } from "../../lib/api/entities";
import { exploreLoads } from "../../lib/api/exploreLoads";
import { peekKept } from "../../lib/api/kept";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import { useSignedInUserId } from "../../lib/api/session";
import { asTag } from "../../lib/hashtags";
import { goBackToOpener, openPost, openTag } from "../../lib/nav";
import { mediaTiles, topPosts } from "../../lib/trendStory";
import { useKept } from "../../lib/useKept";

type Card = { key: string; icon: string; label: string; image?: string | null; face?: boolean; tall?: boolean; body: ReactNode };
const LIST = "overflow-hidden rounded-[18px] border border-rule bg-surface";

/** The cards of a trend, side by side: a swipe or a tap on the line above goes to another. */
function Cards({ cards }: { cards: Card[] }) {
  const strip = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(cards[0].key);
  const place = Math.max(0, cards.findIndex(({ key }) => key === shown));
  const show = (index: number) => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    strip.current?.scrollTo({ left: index * strip.current.clientWidth, behavior: still ? "auto" : "smooth" });
  };
  return (
    <>
      {cards.length > 1 && <div role="group" aria-label="Cards" className="flex flex-none items-center gap-1 px-4">
        {cards.map(({ key, icon, label }, index) => (
          <button key={key} type="button" aria-label={label} aria-current={index === place || undefined} onClick={() => show(index)} className={`flex h-9 items-center ${index === place ? "flex-none" : "min-w-0 flex-1"}`}>
            {index === place
              ? <span className="flex h-[26px] items-center rounded-full bg-ink px-2.5 text-bg"><Icon name={icon} size={14} filled/></span>
              : <span className={`h-1 w-full rounded-full ${index < place ? "bg-ink" : "bg-rule"}`}/>}
          </button>
        ))}
      </div>}
      <div ref={strip} onScroll={({ currentTarget: { scrollLeft, clientWidth } }) => { const key = cards[Math.round(scrollLeft / clientWidth)]?.key; if (key) setShown(key); }}
        className="no-scrollbar flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain">
        {cards.map(({ key, icon, label, image, face, tall, body }) => (
          <section key={key} aria-label={label} inert={key !== shown} className="h-full w-full flex-none snap-start snap-always px-3 pb-2 pt-1">
            <div className="no-scrollbar h-full overflow-y-auto overscroll-y-contain rounded-[28px] border border-hair bg-tint">
              {image && <LinkPreviewImage src={image} className={`${tall ? "h-[56%] max-h-[calc(100%-190px)]" : "h-[34%]"} min-h-[130px] w-full object-cover ${face ? "bg-white object-[50%_20%]" : ""}`}/>}
              <div className="flex flex-col items-start gap-3 px-3.5 pb-4 pt-3.5">
                <h2 className="flex h-[26px] items-center gap-1.5 rounded-full bg-chip px-2.5 font-mono text-[11.5px]"><Icon name={icon} size={12} className="text-accent-ico"/>{label}</h2>
                <div className="w-full">{body}</div>
              </div>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

function OpenTrend({ name, tag }: { name: string; tag: string }) {
  useKeywordFiltersVersion();
  const loads = entityLoads.trend(name);
  // What was known when the trend opened comes first; what comes later goes behind the posts, so nothing moves away.
  const [known] = useState(() => peekKept(loads.key) !== null);
  const news = shownNews(useKept(loads).value);
  const found = useKept(exploreLoads.tag(tag));
  const posts = found.value?.posts ?? [];
  const top = topPosts(posts);
  const tiles = mediaTiles(posts);
  const about: Card[] = news?.about ? [{ key: "about", icon: "info", label: "About", image: news.about.photo?.url, face: news.about.kind === "person", tall: true, body: <div className="px-1"><EntityFacts about={news.about} heading={2}/></div> }] : [];
  const cards: Card[] = [
    ...(known ? about : []),
    ...(!found.value || top.length > 0 ? [{
      key: "posts", icon: "quotes", label: "Top posts",
      body: found.error ? <Note onRetry={found.retry}>{found.error}</Note> : !found.value ? <Note>Loading posts…</Note>
        : <div className={LIST}><PostList flat>{top.map(({ post, filter }) => <PostCard key={post.id} post={post} keywordFilter={filter} filterContext="Discover" onOpen={() => openPost(post)}/>)}</PostList></div>,
    }] : []),
    ...(known ? [] : about),
    ...(news?.stories.length ? [{ key: "news", icon: "globe-simple", label: "In the news", image: news.stories[0].image, body: <div className={LIST}><StoryRows stories={news.stories}/></div> }] : []),
    ...(news?.others.length ? [{ key: "who", icon: "users-three", label: "Who’s who", body: <div className={LIST}><EntityRows names={news.others}/></div> }] : []),
    ...(tiles.length > 0 ? [{
      key: "media", icon: "image", label: "Photos & video",
      body: <div className="grid grid-cols-2 gap-2">{tiles.map(({ post, src, alt, video }) => (
        <button key={src} type="button" aria-label={`Open the post by ${post.author.name}${alt ? `: ${alt}` : ""}`} onClick={() => openPost(post)} className="relative aspect-square w-full overflow-hidden rounded-[16px] bg-chip">
          <Picture src={src} alt="" loading="lazy" className="h-full w-full object-cover"/>
          {video && <span className="absolute bottom-2 left-2 grid h-[30px] w-[30px] place-items-center rounded-full bg-black/55 text-white"><Icon name="play" size={13} filled/></span>}
        </button>
      ))}</div>,
    }] : []),
  ];
  return cards.length > 0 ? <Cards cards={cards}/> : <div className="flex-1"><Note>No posts found.</Note></div>;
}

/**
 * A trend as cards (design: Explore Screen, story): what it is about, when that is sure, the posts that drew most, the
 * news, who and what it names, and its pictures. Every post is one tap away.
 */
export default function TrendPage({ f7route }: { f7route?: Router.Route }) {
  const name = (f7route?.query?.name ?? "").trim().slice(0, 100);
  const tag = asTag(f7route?.query?.tag ?? name);
  const userId = useSignedInUserId();
  return (
    <Screen ownHeader contentClassName="app-own-insets app-trend">
      <header className="flex flex-none items-center gap-2.5 px-3.5 pb-1.5 pt-[calc(env(safe-area-inset-top)+8px)]">
        <button type="button" aria-label="Back" onClick={() => goBackToOpener("/search/")} className="grid h-9.5 w-9.5 shrink-0 place-items-center rounded-full bg-chip"><Icon name="arrow-left" size={16}/></button>
        <h1 className="min-w-0 flex-1 truncate font-serif text-[21px] font-semibold tracking-[-0.015em]">{name}</h1>
        {tag && <button type="button" onClick={() => openTag(tag)} className="min-h-[38px] flex-none rounded-full bg-chip px-3.5 text-[13px] font-semibold">All posts</button>}
      </header>
      {!tag ? <Note>This isn’t a trend.</Note>
        : userId === null ? <Note>Sign in to see what people say about this.</Note>
        : <OpenTrend key={`${userId} ${tag}`} name={name} tag={tag}/>}
    </Screen>
  );
}
