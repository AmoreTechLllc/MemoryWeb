import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import Icon from "../../components/ui/Icon";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import Screen from "../../components/Screen";
import { useShell } from "../../components/shell";
import { go } from "../../lib/nav";
import { posts } from "../../mocks/posts";
import { designPhoto } from "../../lib/designAssets";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import { useSettingEnabled } from "../../lib/settings";
import { useSignedInUserId } from "../../lib/api/session";
import LiveFeeds from "./LiveFeeds";
import { feedCount } from "../../lib/i18n/counts";

type Feed = { name: string; by: string; kind: string; description: string; seed: string; likes: string; postIds?: string[]; banner?: string; category?: string; discovery?: boolean };
const feedCatalog: Feed[] = [
  { name: "Quiet Posters", by: "Why · @why.bsky.team", kind: "skyfeed.xyz", description: "Posts from people who write rarely and at length. No reposts, no quote dunks, nothing that has been boosted more than twice.", seed: "paper-bench", likes: "286", postIds: ["p2", "p5", "p7", "p3"], banner: "paper-bench" },
  { name: "Discover", by: "Bluesky · @bsky.app", kind: "discover.bsky.app", description: "The default algorithmic feed. Popular posts from across the network, tuned by what you have opened and replied to.", seed: "paper-discover", likes: "8.4k", postIds: ["p1", "p4", "p6", "p8", "p2"], banner: "paper-hero-2" },
  { name: "Catch Up", by: "SkyFeed · @skyfeed.xyz", kind: "skyfeed.xyz", description: "Everything from your follows since you last opened Paper, oldest first, so a long absence still reads in order.", seed: "paper-catchup", likes: "1.2k", postIds: ["p3", "p1", "p7"] },
  { name: "Harbour Watch", by: "Your feed", kind: "paper.social", description: "My own feed: every filing, hearing and cost revision on the harbour redevelopment, plus the people who cover it.", seed: "paper-harbour", likes: "840", postIds: ["p1", "p4", "p9"], banner: "paper-hero-1" },
  { name: "Expired Film", by: "Della Nwankwo · @della.paper", kind: "surf.social", description: "Rolls past their date, pushed and pulled. Proofs and contact sheets welcome, gear talk is not.", seed: "paper-enlarger", likes: "3.1k", postIds: ["p5", "p7", "p10"], banner: "paper-enlarger" },
  { name: "Discourse", by: "Bossett · @bossett.social", kind: "bossett.social", description: "Whatever the network is arguing about today, ranked by how many people replied rather than how many liked.", seed: "paper-discourse", likes: "2.4k", postIds: ["p4", "p2", "p1"] },
  { name: "Fediverse Newswire", by: "We Distribute · @wedistribute.org", kind: "surf.social", description: "Reporting on Mastodon, Bluesky and the wider fediverse, from a newsroom that only covers the fediverse.", seed: "paper-newswire", likes: "1.9k", postIds: ["p6", "p8", "p3"], banner: "paper-hero-3" },
  { name: "Mutuals", by: "SkyFeed · @skyfeed.xyz", kind: "skyfeed.xyz", description: "Only people who follow you back. Small, slow and quiet by design.", seed: "paper-mutuals", likes: "740", postIds: ["p7", "p5", "p2"] },
];
const discoveryFeeds: Feed[] = [
  { name: "The Darkroom", by: "Priya Raman · @priya@darkroom.ghost.io", kind: "surf.social", description: "Printers, developers and the people still mixing their own fixer. Process over gear, always.", seed: "Photographic printing BW 645.jpg", likes: "14.2k", discovery: true, category: "Featured" },
  { name: "Coastal Kent", by: "Kent Shoreline · @shoreline@kent.social", kind: "surf.social", description: "Tide reports, erosion surveys and the volunteers who keep count, from Whitstable down to Dungeness.", seed: "Shingle Beach at Dungeness - geograph.org.uk - 776778.jpg", likes: "9.8k", discovery: true, category: "Featured" },
  { name: "Workshop Hours", by: "Theo Ruiz · @theo.builds", kind: "surf.social", description: "Woodworkers, metalworkers and fixers showing the work in progress, mistakes included.", seed: "Workbench.jpg", likes: "6.4k", discovery: true, category: "Featured" },
  { name: "Night Sky", by: "Femi Adeyemi · @astrokit.bsky.social", kind: "graze.social", description: "Aurora alerts, meteor showers and backyard telescopes, from amateur astronomers.", seed: "Milky Way Arch.jpg", likes: "24.8k", discovery: true, category: "Featured" },
  { name: "Garden Birds", by: "Lucy Hartley · @birdcount.bsky.social", kind: "bsky.app", description: "Feeder sightings, birdsong recordings and the occasional blurry kingfisher.", seed: "Erithacus rubecula with cocked head.jpg", likes: "19.1k", discovery: true, category: "Featured" },
  { name: "NBA Nightly", by: "Rosa Beltrán · @rosab@hoops.social", kind: "surf.social", description: "Every NBA game as it happens, from people who watched the whole thing rather than the highlights.", seed: "Basketball through hoop.jpg", likes: "18.6k", discovery: true, category: "Sports fans" },
  { name: "Matchday", by: "Sam Okafor · @samokafor.bsky.social", kind: "bsky.app", description: "Premier League match threads, team news and arguments that go on long after.", seed: "Wembley Stadium interior.jpg", likes: "31.4k", discovery: true, category: "Sports fans" },
  { name: "Tactics Board", by: "DeShawn Carter · @deshawn.bsky.social", kind: "skyfeed.xyz", description: "Coaches and analysts on why a game went the way it did. Diagrams encouraged.", seed: "Football pitch.jpg", likes: "8.2k", discovery: true, category: "Sports fans" },
  { name: "Women's Football", by: "Ellie Marsh · @elliemarsh.bsky.social", kind: "surf.social", description: "WSL, Liga F and the international game.", seed: "USWNT.jpg", likes: "12.7k", discovery: true, category: "Sports fans" },
  { name: "Sourdough Club", by: "Inês Duarte · @ines@cooking.social", kind: "surf.social", description: "Starters, crumb shots and long ferments. Beginners welcome.", seed: "Sourdough bread.jpg", likes: "16.3k", discovery: true, category: "Food" },
  { name: "Allotment Kitchen", by: "Ruth Adeyemi · @plot42.bsky.social", kind: "surf.social", description: "Cooking whatever came up this week, from the people who grew it.", seed: "Vegetable garden.jpg", likes: "7.6k", discovery: true, category: "Food" },
  { name: "Night Market", by: "Wei Lin · @weilin@food.social", kind: "surf.social", description: "Street food, hawker stalls and late kitchens.", seed: "Shilin Night Market.jpg", likes: "11.2k", discovery: true, category: "Food" },
  { name: "Open Web Builders", by: "Open Web Collective · @openweb.bsky.social", kind: "skyfeed.xyz", description: "Developers building on ATProto and ActivityPub. Release notes, specs and postmortems.", seed: "Network cables.jpg", likes: "15.8k", discovery: true, category: "Tech insiders" },
  { name: "Platform Rules", by: "Amara Osei · @amaraosei.bsky.social", kind: "surf.social", description: "Regulation, moderation and the courts, explained by people who read the filings.", seed: "Royal Courts of Justice.jpg", likes: "5.4k", discovery: true, category: "Tech insiders" },
  { name: "Repertory Screenings", by: "Marco Lenz · @marcolenz.bsky.social", kind: "surf.social", description: "What is showing at independent and repertory cinemas this week.", seed: "Prince Charles Cinema.jpg", likes: "8.9k", discovery: true, category: "Binge watchers" },
  { name: "Subtitled", by: "Kat Feld · @katfeld.bsky.social", kind: "surf.social", description: "International film and television, with legal viewing recommendations.", seed: "Clapperboard.jpg", likes: "22.1k", discovery: true, category: "Binge watchers" },
  { name: "Box Set Club", by: "Jonah Pryce · @jonahpryce.bsky.social", kind: "surf.social", description: "One series a month, watched and discussed an episode at a time. Spoilers tagged.", seed: "Old television.jpg", likes: "10.5k", discovery: true, category: "Binge watchers" },
];
const allFeeds = [...feedCatalog, ...discoveryFeeds];
const defaultFollowedFeeds = feedCatalog.map((feed) => feed.name);

function readFollowed(): string[] {
  try {
    const stored = localStorage.getItem("paper-followed-feeds");
    if (stored === null) return defaultFollowedFeeds;
    const value: unknown = JSON.parse(stored);
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch { return []; }
}

/** Signed in, the page is the account's own; signed out, it shows samples, as Home does. */
export default function FeedsPage() {
  const accountId = useSignedInUserId();
  return accountId === null ? <SampleFeeds/> : <LiveFeeds key={accountId}/>;
}

function SampleFeeds() {
  const { openDrawer } = useShell();
  const [followed, setFollowed] = useState<string[]>(readFollowed);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [feedQuery, setFeedQuery] = useState("");
  const [, setFilterRevision] = useState(0);
  useEffect(() => { const refresh = () => setFilterRevision((value) => value + 1); window.addEventListener("paper-keyword-filters-change", refresh); return () => window.removeEventListener("paper-keyword-filters-change", refresh); }, []);
  const selected = allFeeds.find((feed) => feed.name === selectedName);
  const selectedPosts = selected ? (selected.postIds ?? ["p1", "p4", "p6", "p8", "p2"]).map((id) => posts.find((post) => post.id === id)).filter((post) => post !== undefined).map((post) => ({ post, filter: matchedKeywordFilter(post, selected.name === "Discover" ? "Discover" : "Subscribed feeds") })).filter(({ filter }) => filter?.action !== "drop") : [];
  const query = feedQuery.trim().toLowerCase();
  const matchingFeeds = query ? allFeeds.filter((feed) => `${feed.name} ${feed.by} ${feed.description} ${feed.kind}`.toLowerCase().includes(query)) : [];
  const myFeeds = allFeeds.filter((feed) => followed.includes(feed.name));
  const featuredFeeds = allFeeds.filter((feed) => feed.category === "Featured");
  const interestsFeeds = ["The Darkroom", "Coastal Kent", "Repertory Screenings", "Allotment Kitchen", "Tactics Board"].map((name) => allFeeds.find((feed) => feed.name === name)).filter((feed): feed is Feed => !!feed);
  const topicGroups = ["Sports fans", "Food", "Tech insiders", "Binge watchers"].map((title) => ({ title, feeds: allFeeds.filter((feed) => feed.category === title) }));

  const toggleFollow = (name: string) => setFollowed((current) => {
    const next = current.includes(name) ? current.filter((item) => item !== name) : [...current, name];
    try { localStorage.setItem("paper-followed-feeds", JSON.stringify(next)); } catch { /* current session still works */ }
    return next;
  });

  if (selected) {
    const isFollowing = followed.includes(selected.name);
    return (
      <Screen ownHeader contentClassName="pb-[calc(68px+env(safe-area-inset-bottom))]">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-rule bg-surface px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+12px)]"><button type="button" aria-label={t`Back to feeds`} onClick={() => setSelectedName(null)} className="grid h-8.5 w-8.5 place-items-center rounded-full bg-chip"><Icon name="arrow-left" size={18}/></button><span className="min-w-0 flex-1 truncate font-mono text-[11px] uppercase tracking-wider text-ink2">{selected.name}</span><button type="button" aria-label={t`Open menu`} onClick={openDrawer} className="grid h-8.5 w-8.5 place-items-center rounded-full bg-chip"><Icon name="dots-three" size={18}/></button></header>
        {selected.banner && <div className="relative h-38 bg-cover bg-center" style={{ backgroundImage: `url("${designPhoto(selected.banner, 900)}")` }}><div className="absolute inset-0 bg-linear-to-b from-black/10 to-black/60"/></div>}
        <section className={`relative border-b border-rule px-5 pb-4 ${selected.banner ? "-mt-8" : "pt-5"}`}>
          <div className="flex items-end justify-between gap-3"><div className="grid h-17 w-17 shrink-0 place-items-center rounded-2xl border-4 border-bg bg-cover bg-center text-white" style={{ backgroundImage: `url("${designPhoto(selected.seed, 220)}")` }}><Icon name="squares-four" size={24}/></div><button type="button" aria-pressed={isFollowing} onClick={() => toggleFollow(selected.name)} className={`mb-1 rounded-full border px-4 py-2 text-xs font-semibold ${isFollowing ? "border-rule bg-chip text-ink2" : "border-accent bg-accent text-white"}`}>{isFollowing ? t`Following` : t`Follow feed`}</button></div>
          <h1 className="mt-3 font-serif text-[27px] font-semibold tracking-tight">{selected.name}</h1><p className="mt-1 font-mono text-[10px] text-ink2"><Trans>{selected.kind} · liked by {selected.likes} people</Trans></p><p className="mt-3 text-[13px] leading-relaxed">{selected.description}</p><p className="mt-3 text-xs text-ink2"><Trans>Created by <span className="font-semibold text-ink">{selected.by}</span></Trans></p><div className="mt-4 border-t border-hair pt-3 font-mono text-[9px] uppercase tracking-wider text-ink2"><Trans>{selectedPosts.length} sample posts · custom feed</Trans></div>
        </section>
        <PostList>{selectedPosts.map(({ post, filter }) => <PostCard key={post.id} post={post} keywordFilter={filter} onOpen={() => go(`/post/${post.id}/`)}/>)}</PostList>
      </Screen>
    );
  }

  return (
    <Screen ownHeader contentClassName="pb-[calc(68px+env(safe-area-inset-bottom))]">
      <header className="px-4 pb-4 pt-[calc(env(safe-area-inset-top)+12px)]"><h1 className="font-serif text-[28px] font-semibold tracking-tight"><Trans>Feeds.</Trans></h1><p className="mt-1.5 text-[13.5px] leading-relaxed text-ink2"><Trans>Custom feeds from Bluesky and Surf. You assemble these. Nothing enters Home that you did not choose.</Trans></p></header>
      <label className="mx-4 mb-5 flex h-10 items-center gap-2 rounded-xl bg-chip px-3 text-ink2"><Icon name="magnifying-glass" size={17}/><input value={feedQuery} onChange={(event) => setFeedQuery(event.target.value)} placeholder={t`Search feeds`} aria-label={t`Search feeds`} className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink2"/>{query && <button type="button" aria-label={t`Clear search`} onClick={() => setFeedQuery("")}><Icon name="x" size={17}/></button>}</label>
      {query ? <><p className="px-4 pb-2 font-mono text-[10px] uppercase tracking-wider text-ink2">{feedCount(matchingFeeds.length)}</p><div className="divide-y divide-rule border-y border-rule">{matchingFeeds.map((feed, index) => <div key={feed.name} className="flex min-h-16 items-center gap-3 px-4 py-2.5"><span className="w-4 text-center font-mono text-xs text-ink2">{index + 1}</span><button type="button" aria-label={t`Open ${feed.name}`} onClick={() => setSelectedName(feed.name)} className="h-13 w-13 shrink-0 rounded-xl bg-cover bg-center" style={{ backgroundImage: `url("${designPhoto(feed.seed, 160)}")` }}/><button type="button" onClick={() => setSelectedName(feed.name)} className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-semibold">{feed.name}</span><span className="block truncate text-[13px] text-ink2"><Trans>{feed.by} · {feed.likes} likes</Trans></span></button><button type="button" aria-label={followed.includes(feed.name) ? t`Unfollow ${feed.name}` : t`Follow ${feed.name}`} aria-pressed={followed.includes(feed.name)} onClick={() => toggleFollow(feed.name)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-rule"><Icon name={followed.includes(feed.name) ? "check" : "plus"} size={16}/></button></div>)}</div>{matchingFeeds.length === 0 && <p className="px-8 py-9 text-center text-[13.5px] text-ink2"><Trans>No feeds match that yet. Try a topic, a person or a site.</Trans></p>}</> : <>
        <section className="mb-7"><div className="flex items-baseline justify-between px-4 pb-3"><h2 className="font-serif text-[22px] font-semibold tracking-tight"><Trans>Your feeds</Trans></h2><span className="font-mono text-[10px] uppercase tracking-wider text-ink2">{feedCount(myFeeds.length)}</span></div><div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">{myFeeds.length ? myFeeds.map((feed) => <FeedTile key={feed.name} feed={feed} followed={followed} onOpen={() => setSelectedName(feed.name)} onToggle={() => toggleFollow(feed.name)}/>) : <p className="px-1 py-5 text-[13px] text-ink2"><Trans>Feeds you follow will appear here.</Trans></p>}</div></section>
        <section className="mb-7"><div className="px-4 pb-3"><h2 className="font-serif text-[22px] font-semibold tracking-tight"><Trans>Featured</Trans></h2><p className="mt-1 text-[13.5px] leading-relaxed text-ink2"><Trans>Feeds gather people, publications, podcasts and channels around one subject.</Trans></p></div><div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">{featuredFeeds.map((feed) => <article key={feed.name} className="relative flex h-[348px] w-[276px] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-[22px] bg-cover bg-center text-white shadow-lg" style={{ backgroundImage: `linear-gradient(180deg,rgba(12,11,9,.05) 20%,rgba(12,11,9,.88) 100%),url("${designPhoto(feed.banner || feed.seed, 900)}")` }}><span className="absolute left-3 top-3 rounded-md bg-black/40 px-2 py-1 font-mono text-[9px] uppercase tracking-wider">{feed.kind}</span><button type="button" aria-label={followed.includes(feed.name) ? t`Unfollow ${feed.name}` : t`Follow ${feed.name}`} aria-pressed={followed.includes(feed.name)} onClick={() => toggleFollow(feed.name)} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/20 backdrop-blur"><Icon name={followed.includes(feed.name) ? "check" : "plus"} size={17}/></button><button type="button" onClick={() => setSelectedName(feed.name)} className="text-left"><span className="px-4 font-mono text-[10px] uppercase tracking-wider text-white/85"><Trans>Popular · {feed.likes} likes</Trans></span><span className="mt-2 block px-4 font-serif text-[26px] font-semibold leading-tight">{feed.name}</span><span className="mt-2 block px-4 pb-4 text-[13px] leading-snug text-white/85">{feed.description}</span><span className="flex items-center gap-2 px-4 pb-4 text-xs font-semibold">{feed.by}</span></button></article>)}</div></section>
        <section className="mb-7"><div className="px-4 pb-3"><h2 className="font-serif text-[22px] font-semibold tracking-tight"><Trans>Based on Your Interests</Trans></h2><p className="mt-1 text-[13.5px] text-ink2"><Trans>Suggested from the interests you picked and the hashtags featured on your profile.</Trans></p></div><div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">{interestsFeeds.map((feed) => <FeedTile key={feed.name} feed={feed} followed={followed} onOpen={() => setSelectedName(feed.name)} onToggle={() => toggleFollow(feed.name)}/>)}</div></section>
        <section className="mb-7"><div className="flex items-baseline justify-between px-4 pb-3"><h2 className="font-serif text-[22px] font-semibold tracking-tight"><Trans>Trending feeds</Trans></h2></div><div className="divide-y divide-rule border-y border-rule">{["Matchday", "Open Web Builders", "Sourdough Club", "Subtitled", "Coastal Kent"].map((name) => allFeeds.find((feed) => feed.name === name)).filter((feed): feed is Feed => !!feed).map((feed, index) => <div key={feed.name} className="flex min-h-16 items-center gap-3 px-4 py-2.5"><span className="w-4 text-center font-mono text-xs text-ink2">{index + 1}</span><button type="button" aria-label={t`Open ${feed.name}`} onClick={() => setSelectedName(feed.name)} className="h-13 w-13 shrink-0 rounded-xl bg-cover bg-center" style={{ backgroundImage: `url("${designPhoto(feed.seed, 160)}")` }}/><button type="button" onClick={() => setSelectedName(feed.name)} className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-semibold">{feed.name}</span><span className="block truncate text-[13px] text-ink2"><Trans>{feed.by} · {feed.likes} likes</Trans></span></button><button type="button" aria-label={followed.includes(feed.name) ? t`Unfollow ${feed.name}` : t`Follow ${feed.name}`} aria-pressed={followed.includes(feed.name)} onClick={() => toggleFollow(feed.name)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-rule"><Icon name={followed.includes(feed.name) ? "check" : "plus"} size={16}/></button></div>)}</div></section>
        {topicGroups.map((group) => <section key={group.title} className="mb-7"><div className="px-4 pb-3"><h2 className="font-serif text-[22px] font-semibold tracking-tight">{group.title}</h2></div><div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">{group.feeds.map((feed) => <FeedTile key={feed.name} feed={feed} followed={followed} onOpen={() => setSelectedName(feed.name)} onToggle={() => toggleFollow(feed.name)}/>)}</div></section>)}
      </>}
    </Screen>
  );
}

function FeedTile({ feed, followed, onOpen, onToggle }: { feed: Feed; followed: string[]; onOpen: () => void; onToggle: () => void }) {
  const isFollowing = followed.includes(feed.name);
  const previewsEnabled = useSettingEnabled("story-feeds", true);
  const previewPosts = (feed.postIds ?? []).map((id) => posts.find((post) => post.id === id)).filter((post): post is (typeof posts)[number] => !!post);
  const [previewIndex, setPreviewIndex] = useState(0);
  useEffect(() => {
    if (!previewsEnabled || previewPosts.length < 2) return;
    const timer = window.setInterval(() => setPreviewIndex((current) => (current + 1) % previewPosts.length), 5000);
    return () => window.clearInterval(timer);
  }, [previewsEnabled, previewPosts.length]);
  const preview = previewPosts[previewIndex];
  return <article className="flex w-[132px] shrink-0 snap-start flex-col gap-2">
    <div className="relative aspect-square overflow-hidden rounded-[17px] bg-cover bg-center" style={{ backgroundImage: `url("${designPhoto(feed.banner || feed.seed, 420)}")` }}>
      <button type="button" aria-label={t`Open ${feed.name}${previewsEnabled && preview ? t`, preview: ${preview.text.slice(0, 72)}` : ""}`} onClick={onOpen} className="absolute inset-0 bg-linear-to-b from-black/5 to-black/45">
        {previewsEnabled && preview && <span key={preview.id} className="absolute inset-x-2 bottom-2 line-clamp-3 rounded-[10px] bg-black/55 px-2 py-1.5 text-left font-serif text-[10px] leading-[1.25] text-white">{preview.text}</span>}
      </button>
      <button type="button" aria-label={isFollowing ? t`Unfollow ${feed.name}` : t`Follow ${feed.name}`} aria-pressed={isFollowing} onClick={onToggle} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/30 text-white backdrop-blur"><Icon name={isFollowing ? "check" : "plus"} size={15}/></button>
    </div>
    <button type="button" onClick={onOpen} className="px-0.5 text-left"><span className="line-clamp-2 block text-[14px] font-semibold leading-tight">{feed.name}</span><span className="mt-0.5 block truncate text-[12px] text-ink2">{feed.by}</span></button>
  </article>;
}
