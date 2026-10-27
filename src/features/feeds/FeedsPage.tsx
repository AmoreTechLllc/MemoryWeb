import { useMemo, useState } from "react";
import { f7 } from "framework7-react";
import Icon from "../../components/ui/Icon";
import PostCard from "../../components/PostCard";
import Screen from "../../components/Screen";
import { useShell } from "../../components/shell";
import { go } from "../../lib/nav";
import { posts } from "../../mocks/posts";
import { useSavedPosts } from "../../lib/savedPosts";
import { designPhoto } from "../../lib/designAssets";
import { isSettingEnabled } from "../../lib/settings";

type Feed = { name: string; by: string; kind: string; description: string; seed: string; likes: string; postIds: string[]; banner?: string };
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
const stories = [
  { name: "Discourse", seed: "paper-hero-1", newPosts: "28 new posts", topics: ["Harbour seawall", "Council budget", "Tide gauge data", "Ferry timetable", "Winter closures"] },
  { name: "Quiet Posters", seed: "paper-enlarger", newPosts: "You follow @priya", topic: "Expired film", snippet: "Six months of proofs pinned to one wall. It finally looks like a body of work. #expiredfilm", who: "Priya Raman" },
  { name: "Discover", seed: "paper-bench", newPosts: "Popular · 96 likes", topic: "Lighthouse access", snippet: "Old light is open to the public again from Saturday. Interior stair, no booking.", who: "Sam Idris" },
];

function readFollowed(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem("paper-followed-feeds") ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch { return []; }
}

export default function FeedsPage() {
  const { openDrawer } = useShell();
  const { savedIds } = useSavedPosts();
  const [followed, setFollowed] = useState<string[]>(readFollowed);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const selected = feedCatalog.find((feed) => feed.name === selectedName);
  const selectedPosts = useMemo(() => selected ? selected.postIds.map((id) => posts.find((post) => post.id === id)).filter((post) => post !== undefined) : [], [selected]);
  const savedCount = savedIds.length;

  const toggleFollow = (name: string) => setFollowed((current) => {
    const next = current.includes(name) ? current.filter((item) => item !== name) : [...current, name];
    try { localStorage.setItem("paper-followed-feeds", JSON.stringify(next)); } catch { /* current session still works */ }
    return next;
  });

  if (selected) {
    const isFollowing = followed.includes(selected.name);
    return (
      <Screen ownHeader contentClassName="pb-[calc(68px+env(safe-area-inset-bottom))]">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-rule bg-surface px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+12px)]"><button type="button" aria-label="Back to feeds" onClick={() => setSelectedName(null)} className="grid h-8.5 w-8.5 place-items-center rounded-full bg-chip"><Icon name="arrow-left" size={18}/></button><span className="min-w-0 flex-1 truncate font-mono text-[11px] uppercase tracking-wider text-ink2">{selected.name}</span><button type="button" aria-label="Open menu" onClick={openDrawer} className="grid h-8.5 w-8.5 place-items-center rounded-full bg-chip"><Icon name="dots-three" size={18}/></button></header>
        {selected.banner && <div className="relative h-38 bg-cover bg-center" style={{ backgroundImage: `url("${designPhoto(selected.banner, 900)}")` }}><div className="absolute inset-0 bg-linear-to-b from-black/10 to-black/60"/></div>}
        <section className={`relative border-b border-rule px-5 pb-4 ${selected.banner ? "-mt-8" : "pt-5"}`}>
          <div className="flex items-end justify-between gap-3"><div className="grid h-17 w-17 shrink-0 place-items-center rounded-2xl border-4 border-bg bg-cover bg-center text-white" style={{ backgroundImage: `url("${designPhoto(selected.seed, 220)}")` }}><Icon name="squares-four" size={24}/></div><button type="button" aria-pressed={isFollowing} onClick={() => toggleFollow(selected.name)} className={`mb-1 rounded-full border px-4 py-2 text-xs font-semibold ${isFollowing ? "border-rule bg-chip text-ink2" : "border-accent bg-accent text-white"}`}>{isFollowing ? "Following" : "Follow feed"}</button></div>
          <h1 className="mt-3 font-serif text-[27px] font-semibold tracking-tight">{selected.name}</h1><p className="mt-1 font-mono text-[10px] text-ink2">{selected.kind} · liked by {selected.likes} people</p><p className="mt-3 text-[13px] leading-relaxed">{selected.description}</p><p className="mt-3 text-xs text-ink2">Created by <span className="font-semibold text-ink">{selected.by}</span></p><div className="mt-4 border-t border-hair pt-3 font-mono text-[9px] uppercase tracking-wider text-ink2">{selectedPosts.length} sample posts · custom feed</div>
        </section>
        <div className="flex flex-col gap-px border-y border-rule bg-rule">{selectedPosts.map((post) => <PostCard key={post.id} post={post} onOpen={() => go(`/post/${post.id}/`)}/>)}</div>
      </Screen>
    );
  }

  return (
    <Screen ownHeader contentClassName="pb-[calc(68px+env(safe-area-inset-bottom))]">
      <header className="flex items-center gap-3 px-5 pb-2 pt-[calc(env(safe-area-inset-top)+10px)]"><button type="button" onClick={openDrawer} aria-label="Open menu" className="grid h-9 w-9 place-items-center rounded-full bg-chip"><Icon name="sidebar-simple" size={18}/></button><h1 className="flex-1 font-serif text-[28px] font-semibold tracking-tight">Feeds</h1><button type="button" aria-label="View saved posts" onClick={() => f7.views.main.router.navigate("/saved/")} className="relative grid h-9 w-9 place-items-center rounded-full bg-chip"><Icon name="bookmark-simple" size={18}/>{savedCount > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 font-mono text-[9px] text-white">{savedCount}</span>}</button></header>
      <p className="px-5 pb-4 text-[12.5px] leading-relaxed text-ink2">Custom feeds from Bluesky and Surf. You assemble these. Nothing enters Home that you did not choose.</p>
      {isSettingEnabled("story-feeds", true) && <div className="no-scrollbar flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-5 pb-4.5">{stories.map((story, index) => <button key={story.name} type="button" onClick={() => setSelectedName(story.name)} className={`relative flex h-53 w-42.5 shrink-0 snap-start flex-col overflow-hidden border text-left ${index === 1 ? "border-hair" : "border-rule"} ${story.snippet ? "bg-[#100f0d] text-white" : "bg-surface text-ink"}`} style={story.snippet ? { backgroundImage: `linear-gradient(180deg,rgba(10,9,8,.22),rgba(10,9,8,.88)),url("${designPhoto(story.seed, 420)}")`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>
        <span className={`absolute right-2.25 top-2.25 z-1 h-1.75 w-1.75 rounded-full ${story.snippet ? "bg-white" : "bg-accent"}`}/>
        {story.topics ? <span className="flex flex-1 flex-col justify-center gap-1.25 px-3 pt-3">{story.topics.map((topic, topicIndex) => <span key={topic} className={`w-fit max-w-full truncate rounded-full px-2.5 py-1 text-[11px] font-medium text-white shadow-sm ${topicIndex % 2 === 0 ? "self-start bg-[#6364ff]" : "self-end bg-[#bd563f]"}`} style={{ transform: `rotate(${[-4,3,-2,5,-3][topicIndex]}deg)` }}>{topic}</span>)}</span> : <span className="relative flex flex-1 flex-col gap-1.75 overflow-hidden px-3 pt-3"><span className="w-fit rounded-full border border-white/25 bg-white/15 px-2 py-0.75 font-mono text-[7.5px] uppercase tracking-wider">{story.topic}</span><span className="line-clamp-5 font-serif text-[13.5px] leading-[1.34]">{story.snippet}</span><span className="mt-auto text-[10.5px] font-semibold text-white/80">{story.who}</span></span>}
        <span className={`relative px-3 pb-3 pt-2 ${story.snippet ? "text-white" : "text-ink"}`}><span className="mb-1.75 flex items-center gap-0.75">{Array.from({ length: story.topics?.length ? 1 + 3 : 3 }, (_, dot) => <span key={dot} className={`h-0.75 rounded-sm ${dot === (index === 0 ? 0 : index) ? "w-2.25" : "w-0.75"} ${story.snippet ? (dot === index ? "bg-white" : "bg-white/40") : (dot === index ? "bg-accent" : "bg-rule")}`}/>)}</span><span className="block font-serif text-[17px] font-semibold tracking-tight">{story.name}</span><span className={`mt-0.5 block font-mono text-[9px] tracking-wide ${story.snippet ? "text-white/70" : "text-ink2"}`}>{story.newPosts}</span></span>
      </button>)}</div>}
      <div className="grid grid-cols-2 gap-px border-y border-rule bg-rule">
        {feedCatalog.map((feed) => {
          const isFollowing = followed.includes(feed.name);
          return <article key={feed.name} className="relative flex h-36.5 flex-col justify-end overflow-hidden bg-cover bg-center" style={{ backgroundImage: `url("${designPhoto(feed.seed, 500)}")` }}>
            <button type="button" aria-label={`Open ${feed.name}`} onClick={() => setSelectedName(feed.name)} className="absolute inset-0 text-left"><span className="absolute inset-0 bg-linear-to-b from-black/10 to-black/75"/></button>
            <div className="pointer-events-none relative z-1 px-3.25 pb-3.25 text-white"><h2 className="font-serif text-[19px] font-semibold leading-tight tracking-tight">{feed.name}</h2><p className="mt-0.75 truncate font-mono text-[9px] tracking-[0.08em] text-white/75">{feed.by}</p><p className="mt-0.5 font-mono text-[8.5px] uppercase tracking-[0.09em] text-white/55">{feed.kind}</p></div>
            <button type="button" aria-label={isFollowing ? `Unfollow ${feed.name}` : `Follow ${feed.name}`} aria-pressed={isFollowing} onClick={() => toggleFollow(feed.name)} className={`absolute right-2.5 top-2.5 z-2 grid h-6 w-6 place-items-center rounded-full backdrop-blur ${isFollowing ? "bg-accent text-white" : "bg-white/25 text-white"}`}><Icon name={isFollowing ? "check" : "plus"} size={13}/></button>
          </article>;
        })}
      </div>
      <p className="px-5 pt-4.5 pb-6.5 font-mono text-[9px] uppercase tracking-widest text-ink2">Tap a feed to open it</p>
    </Screen>
  );
}
