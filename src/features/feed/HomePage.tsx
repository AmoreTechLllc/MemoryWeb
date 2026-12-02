import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { go } from "../../lib/nav";
import PostCard from "../../components/PostCard";
import Screen from "../../components/Screen";
import { useShell } from "../../components/shell";
import {
  feedLabel,
  feedTabs,
  heroStories,
  mates,
  postsForFeed,
} from "../../mocks/home";
import { posts } from "../../mocks/posts";
import FeedTabs from "./FeedTabs";
import HeroCarousel from "./HeroCarousel";
import StoryRings from "./StoryRings";
import StoryViewer from "./StoryViewer";
import TodayDeck from "./TodayDeck";
import ComposeFab from "../../components/ComposeFab";
import { useSettingEnabled } from "../../lib/settings";
import { matchedKeywordFilter } from "../../lib/keywordFilters";

export default function HomePage() {
  const showStoryPreviews = useSettingEnabled("story-home", true);
  const { platform, openDrawer } = useShell();
  const [feed, setFeed] = useState("friends");
  const [seen, setSeen] = useState<Set<string>>(() => new Set());
  const [viewer, setViewer] = useState<number | null>(null);
  const [, setFilterRevision] = useState(0);
  useEffect(() => { const refresh = () => setFilterRevision((value) => value + 1); window.addEventListener("paper-keyword-filters-change", refresh); return () => window.removeEventListener("paper-keyword-filters-change", refresh); }, []);

  const radius = platform === "ios" ? 34 : 32;
  const tab = feedTabs.find((t) => t.id === feed) ?? feedTabs[0];
  const filterContext = feed === "friends" ? "Home feed" : feed === "discover" ? "Discover" : "Subscribed feeds";
  const list = postsForFeed(feed).map((post) => ({ post, filter: matchedKeywordFilter(post, filterContext) })).filter(({ filter }) => filter?.action !== "drop");

  const markSeen = useCallback((id: string) => {
    setSeen((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);
  const closeViewer = useCallback(() => setViewer(null), []);

  return (
    <Screen ownHeader edgeToEdge fab={<ComposeFab platform={platform} />}>
      <HeroCarousel
        items={heroStories}
        radius={radius}
        onMenu={openDrawer}
        onBell={() => go("/activity/")}
        onSearch={() => go("/search/")}
        onOpen={(h) => go(`/post/${h.postId ?? "p1"}/`)}
      />

      {/* Slides up under the rounded bottom of the hero */}
      <div
        className="relative z-[1] bg-surface"
        style={{ marginTop: -radius, paddingTop: radius }}
      >
        {showStoryPreviews && <StoryRings mates={mates} seen={seen} onOpen={setViewer} />}
        <TodayDeck
          posts={posts.slice(0, 5)}
          onOpen={(post) => go(`/post/${post.id}/`)}
        />
      </div>

      <FeedTabs tabs={feedTabs} active={feed} onPick={setFeed} />

      <div className="flex items-baseline justify-between gap-3 px-5 pb-2 pt-[15px]">
        <span className="font-mono text-[11px] uppercase tracking-[0.05em] text-ink2">
          {feedLabel(tab)}
        </span>
        <span className="whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.036em] text-ink2">
          {list.length} posts
        </span>
      </div>

      <div className="flex flex-col gap-px border-y border-rule bg-rule">
          {list.map(({ post: p, filter }) => (
          <PostCard
            key={p.id}
            post={p}
              keywordFilter={filter}
            onOpen={() => go(`/post/${p.id}/`)}
          />
        ))}
      </div>

      {/* Portal to <body> so the full-screen viewer isn't clipped by the scrolling page */}
      {viewer !== null &&
        createPortal(
          <StoryViewer
            mates={mates}
            startIndex={viewer}
            onSeen={markSeen}
            onClose={closeViewer}
          />,
          document.body,
        )}
    </Screen>
  );
}
