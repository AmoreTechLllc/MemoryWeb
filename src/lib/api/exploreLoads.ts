import { fetchPopularPosts, fetchSuggestedPeople, searchPeople, fetchTrendingLinks, fetchTrends, type ExploreCategory } from "./explore";
import { fetchTagActivity, fetchTagPage, type PostScope } from "./feed";
import { prefetchKept } from "./kept";
import { fetchPackSuggestions } from "./starterPacks";

/** Each part of Explore: the key it is kept under and how it is loaded. */
export const exploreLoads = {
  trends: (category: ExploreCategory | null) => ({ key: `trends:${category ?? ""}`, load: () => fetchTrends("trending", category) }),
  popularTags: (category: ExploreCategory | null) => ({ key: `tags:${category ?? ""}`, load: () => fetchTrends("popular-tags", category) }),
  popularPosts: (category: ExploreCategory | null) => ({ key: `popular:${category ?? ""}`, load: () => fetchPopularPosts(category) }),
  links: (category: ExploreCategory | null) => ({ key: `links:${category ?? ""}`, load: () => fetchTrendingLinks(category) }),
  suggested: () => ({ key: "suggested", load: () => fetchSuggestedPeople() }),
  people: (query: string) => ({ key: `people:${query.toLocaleLowerCase()}`, load: () => searchPeople(query) }),
  packs: () => ({ key: "packs", load: () => fetchPackSuggestions() }),
  tag: (tag: string, words = tag, scope: PostScope = {}) => ({
    key: `tag:${tag}:${words}${Object.values(scope).some(Boolean) ? `:${scope.network ?? ""}:${scope.within ?? ""}:${scope.following ? "following" : ""}` : ""}`,
    load: () => fetchTagPage(tag, "start", { words, scope }),
  }),
  tagActivity: (tag: string, words = tag) => ({ key: `tag-activity:${tag}:${words}`, load: () => fetchTagActivity(tag, words) }),
};

/** Loads what Explore shows, from the top, so it is there when it is opened. */
export function prefetchExplore() {
  prefetchKept([exploreLoads.trends(null), exploreLoads.popularTags(null), exploreLoads.popularPosts(null), exploreLoads.links(null), exploreLoads.suggested()]);
}
