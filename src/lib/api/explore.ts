import { shownName } from "../shownName";
import { t } from "@lingui/core/macro";
import { apiRequest } from "./client";
import { namesFrom, type EntityName } from "./entities";
import { requestPosts, sessionGeneration, toPosts } from "./feed";
import type { LinkCard, Post } from "./types";
import { isHttpUrl } from "../sanitizeHtml";

/** The API's topic categories, in the order they are offered. */
export const EXPLORE_CATEGORIES = {
  news: t`News`, sports: t`Sports`, entertainment: t`Entertainment`, music: t`Music`, gaming: t`Gaming`, tech: t`Tech`,
  science: t`Science`, arts: t`Arts`, life: t`Life`, nature: t`Nature`, business: t`Business`, "social-web": t`Social web`,
} as const;
export type ExploreCategory = keyof typeof EXPLORE_CATEGORIES;

/** Someone the Explore page lists, on the fediverse or on Bluesky's network, without those the account blocks or mutes. */
export type ExplorePerson = {
  /** What follows them and opens their profile: the actor URI, or the DID. */
  id: string;
  protocol: "ap" | "at";
  actorUri: string | null;
  did: string | null;
  handle: string | null;
  name: string | null;
  avatarUrl: string | null;
  note: string | null;
  /** A group or community, which people post to together. */
  group?: true;
  following: boolean;
  /** On suggestions: how many people you follow follow this account, when known. */
  followedByCount?: number;
};

export type ExploreTrend = {
  name: string;
  /** The hashtag without #; null for a topic that is not one. */
  tag: string | null;
  /** Different people posting it in the last day, as Paper's relays see it. */
  people: number | null;
  posts: number | null;
  networks: ("ap" | "at")[];
  /** relays: counted from every relay Paper reads. bluesky: Bluesky's own trends. */
  source: "relays" | "bluesky";
  category: ExploreCategory | null;
  /** new: hardly anyone used it in the week before. hot: many times its usual day. */
  pace?: "new" | "hot";
};

/** A post that is popular now, on the networks it was seen on (both when it is bridged). */
export type PopularPost = { post: Post; category: ExploreCategory | null; networks: ("ap" | "at")[] };

/** A page of another site about the same event. */
export type Coverage = { url: string; title: string; description: string | null; image: string | null; people: number };

/** A web page many people shared in the last day, on the networks it was counted on. */
export type TrendingLink = {
  url: string;
  title: string;
  description: string | null;
  image: string | null;
  people: number;
  networks?: ("ap" | "at")[];
  category: ExploreCategory | null;
  /** Other sites' pages about the same event. */
  coverage: Coverage[];
  /** People, places and other things the title names, where it is sure who or what is meant. */
  names: EntityName[];
};

const list = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

/** `partial` is true when one of the networks didn't answer in time. */
const peopleOf = (value: unknown) => list<ExplorePerson>(value).map((person) => (person.name ? { ...person, name: shownName(person.name) } : person));

export async function searchPeople(q: string, signal?: AbortSignal): Promise<{ people: ExplorePerson[]; partial: boolean }> {
  const result = await apiRequest<{ data?: ExplorePerson[]; partial?: boolean }>(`explore/people?${new URLSearchParams({ q })}`, { signal });
  return { people: peopleOf(result.data), partial: result.partial === true };
}

/** trending: what clearly rises above its usual level. popular-tags: the hashtags most people use, rising or not. */
export async function fetchTrends(kind: "trending" | "popular-tags", category: ExploreCategory | null, signal?: AbortSignal): Promise<ExploreTrend[]> {
  const query = new URLSearchParams({ limit: "10", ...(category ? { category } : {}) });
  return list<ExploreTrend>((await apiRequest<{ data?: ExploreTrend[] }>(`explore/${kind}?${query}`, { signal })).data);
}

/** Popular posts from the fediverse and Bluesky's network in one order, best first. */
export async function fetchPopularPosts(category: ExploreCategory | null, signal?: AbortSignal): Promise<PopularPost[]> {
  const query = new URLSearchParams({ limit: "20", ...(category ? { category } : {}) });
  const askedIn = sessionGeneration();
  const entries = list<{ item?: unknown; category?: ExploreCategory | null; networks?: unknown }>(((await requestPosts(`explore/popular?${query}`, { signal })) as { data?: unknown }).data);
  const posts = toPosts(entries.map((entry) => entry?.item), askedIn);
  return entries.flatMap((entry, index) => {
    const post = posts[index];
    return post ? [{ post, category: entry.category ?? null, networks: list<"ap" | "at">(entry.networks) }] : [];
  });
}

export const cardOfTrend = (link: TrendingLink): LinkCard => ({
  url: link.url,
  domain: new URL(link.url).hostname.replace(/^www\./, ""),
  title: link.title,
  description: link.description ?? undefined,
  image: link.image ?? undefined,
});

/** Pages many people share now, best first. */
export async function fetchTrendingLinks(category: ExploreCategory | null, signal?: AbortSignal): Promise<TrendingLink[]> {
  const query = new URLSearchParams({ limit: "10", ...(category ? { category } : {}) });
  return list<TrendingLink>((await apiRequest<{ data?: TrendingLink[] }>(`explore/links?${query}`, { signal })).data)
    .filter((link) => isHttpUrl(link?.url) && typeof link.title === "string" && link.people > 0)
    .map((link) => ({ ...link, coverage: coverageFrom(link.coverage), names: namesFrom(link.names) }));
}

export const coverageFrom = (value: unknown): Coverage[] =>
  list<Coverage>(value).filter((page) => isHttpUrl(page?.url) && typeof page.title === "string" && page.title !== "");

export async function fetchSuggestedPeople(signal?: AbortSignal): Promise<ExplorePerson[]> {
  return peopleOf((await apiRequest<{ data?: ExplorePerson[] }>("explore/suggested", { signal })).data);
}
