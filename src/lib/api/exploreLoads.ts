import { fetchPopularPosts, fetchSuggestedPeople, fetchTrendingLinks, fetchTrends, type ExploreCategory } from "./explore";
import { fetchTagActivity, fetchTagPage } from "./feed";
import { prefetchKept } from "./kept";
import { fetchPackSuggestions } from "./starterPacks";

/** Each part of Explore: the key it is kept under and how it is loaded. */
export const exploreLoads = {
  trends: (category: ExploreCategory | null) => ({ key: `trends:${category ?? ""}`, load: () => fetchTrends("trending", category) }),
  popularTags: (category: ExploreCategory | null) => ({ key: `tags:${category ?? ""}`, load: () => fetchTrends("popular-tags", category) }),
  popularPosts: (category: ExploreCategory | null) => ({ key: `popular:${category ?? ""}`, load: () => fetchPopularPosts(category) }),
  links: (category: ExploreCategory | null) => ({ key: `links:${category ?? ""}`, load: () => fetchTrendingLinks(category) }),
  suggested: () => ({ key: "suggested", load: () => fetchSuggestedPeople() }),
  packs: () => ({ key: "packs", load: () => fetchPackSuggestions() }),
  tag: (tag: string, words = tag) => ({ key: `tag:${tag}:${words.toLocaleLowerCase()}`, load: () => fetchTagPage(tag, "start", { words }) }),
  tagActivity: (tag: string, words = tag) => ({ key: `tag-activity:${tag}:${words.toLocaleLowerCase()}`, load: () => fetchTagActivity(tag, words) }),
};

/** Loads what Explore shows first, so it is there when it is opened. */
export function prefetchExplore() {
  prefetchKept([exploreLoads.trends(null), exploreLoads.popularTags(null), exploreLoads.popularPosts(null)]);
}
