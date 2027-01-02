import { t } from "@lingui/core/macro";
import { apiRequest, MemoryApiRequestError } from "./client";
import type { ExploreCategory } from "./explore";
import { FEED_PAGE_SIZE, requestPosts, sessionGeneration, toPosts } from "./feed";
import { isFeedUri } from "../feedUri";
import { isHttpUrl } from "../sanitizeHtml";
import type { Post } from "./types";
import { shownName } from "../shownName";

/** A custom feed someone made: today on ATProto; "ap" is for ActivityPub once it has a standard for feeds. */
export type CustomFeed = {
  uri: string;
  protocol: "at" | "ap";
  /** "paper": served by Paper or by another app of its architecture. */
  madeWith: "paper" | null;
  name: string;
  description: string | null;
  avatarUrl: string | null;
  creator: { did: string; handle: string | null; name: string | null; avatarUrl: string | null };
  /** The host that runs it. */
  service: string | null;
  likes: number;
  /** Different people who liked it in the last day; null when that isn't counted. */
  likesToday: number | null;
  category: ExploreCategory | null;
  video: boolean;
  /** It only works when it knows who reads. */
  personal: boolean;
  /** Its maker takes "more like this" and "less like this". */
  takesFeedback: boolean;
  lastPostAt: string | null;
};

export type FeedsExplore = {
  popular: CustomFeed[];
  trending: CustomFeed[];
  /** By the account's interests and hashtags. */
  forYou: CustomFeed[];
  fromFollows: CustomFeed[];
  paper: CustomFeed[];
  /** Made with Surf (surf.social). */
  surf: CustomFeed[];
  categories: { category: ExploreCategory; feeds: CustomFeed[] }[];
};

/** Code of the error that stands for a directory with nothing in it. */
export const FEEDS_GATHERING = "FEEDS_GATHERING";

export { isFeedUri };

/** Where a feed opens. */
export const feedPath = (uri: string) => `/feed/?${new URLSearchParams({ uri })}`;

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const number = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null);
const picture = (value: unknown) => (isHttpUrl(value) ? value : null);

/** A feed from the API, or null when it lacks what a row needs. */
export function toFeed(value: unknown): CustomFeed | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const creator = (raw.creator && typeof raw.creator === "object" ? raw.creator : {}) as Record<string, unknown>;
  const uri = text(raw.uri);
  const name = text(raw.name);
  const did = text(creator.did);
  if (!uri || !name || !did) return null;
  return {
    uri,
    protocol: raw.protocol === "ap" ? "ap" : "at",
    madeWith: raw.madeWith === "paper" ? "paper" : null,
    name,
    description: text(raw.description),
    avatarUrl: picture(raw.avatarUrl),
    creator: { did, handle: text(creator.handle)?.replace(/^@/, "") ?? null, name: shownName(text(creator.name) ?? "") || null, avatarUrl: picture(creator.avatarUrl) },
    service: text(raw.service),
    likes: number(raw.likes) ?? 0,
    likesToday: number(raw.likesToday),
    category: text(raw.category) as ExploreCategory | null,
    video: raw.video === true,
    personal: raw.personal === true,
    takesFeedback: raw.takesFeedback === true,
    lastPostAt: text(raw.lastPostAt),
  };
}

const feedsIn = (value: unknown): CustomFeed[] =>
  (Array.isArray(value) ? value : []).map(toFeed).filter((feed): feed is CustomFeed => feed !== null);

/** What the Feeds page offers. Fails with FEEDS_GATHERING while there is nothing, so that answer isn't kept. */
export async function fetchFeedsExplore(): Promise<FeedsExplore> {
  const data = (await apiRequest<{ data?: Record<string, unknown> }>("feeds/explore")).data ?? {};
  const found: FeedsExplore = {
    popular: feedsIn(data.popular),
    trending: feedsIn(data.trending),
    forYou: feedsIn(data.forYou),
    fromFollows: feedsIn(data.fromFollows),
    paper: feedsIn(data.paper),
    surf: feedsIn(data.surf),
    categories: (Array.isArray(data.categories) ? data.categories : []).flatMap((entry: { category?: unknown; feeds?: unknown } | null) => {
      const feeds = feedsIn(entry?.feeds);
      return typeof entry?.category === "string" && feeds.length ? [{ category: entry.category as ExploreCategory, feeds }] : [];
    }),
  };
  if (!found.popular.length && !found.paper.length && !found.categories.length) {
    throw new MemoryApiRequestError(t`No feeds to show yet. Paper may still be gathering them.`, 503, FEEDS_GATHERING);
  }
  return found;
}

/** What a search for feeds found; adultLeftOut: feeds for adults matched too and are hidden from this account. */
export interface FoundFeeds { feeds: CustomFeed[]; nextCursor: string | null; adultLeftOut: boolean }

export async function searchFeeds(q: string, cursor: string | null = null, signal?: AbortSignal): Promise<FoundFeeds> {
  const query = new URLSearchParams({ q, ...(cursor ? { cursor } : {}) });
  const answer = await apiRequest<{ data?: unknown; nextCursor?: unknown; adultLeftOut?: unknown }>(`feeds/search?${query}`, { signal });
  return { feeds: feedsIn(answer.data), nextCursor: text(answer.nextCursor), adultLeftOut: answer.adultLeftOut === true };
}

/** Feeds the API tells about at once. */
const MOST_INFO = 50;

/** What these feeds are, in the order asked; one that is gone is left out. */
export async function fetchFeedInfo(uris: string[]): Promise<CustomFeed[]> {
  const asked = [...new Set(uris.filter(isFeedUri))];
  const pages = Array.from({ length: Math.ceil(asked.length / MOST_INFO) }, (_, page) => asked.slice(page * MOST_INFO, (page + 1) * MOST_INFO));
  const answers = await Promise.all(pages.map((page) => apiRequest<{ data?: unknown }>(`feeds/info?${new URLSearchParams(page.map((uri) => ["uri", uri]))}`)));
  const found = new Map(answers.flatMap((answer) => feedsIn(answer.data)).map((feed) => [feed.uri, feed]));
  return asked.flatMap((uri) => found.get(uri) ?? []);
}

/** sign-in: the feed gives nothing useful without knowing who reads. unavailable: its server didn't answer. */
export type FeedStatus = "ok" | "sign-in" | "gone" | "unavailable";
export type FeedPosts = { status: FeedStatus; posts: Post[]; nextCursor: string | null; /** Posts still on their way to Memory. */ arriving: number };

const STATUSES: ReadonlySet<unknown> = new Set<FeedStatus>(["ok", "sign-in", "gone", "unavailable"]);

/** Marks the place in a feed that was read without naming the reader although they may be named. */
const UNNAMED = "unnamed:";

/**
 * One page of a feed, in the feed's own order. `personal` tells the feed's operator which account reads it. Where that
 * doesn't work, as for an account without an ATProto identity, a feed that is the same for everyone is read without it.
 */
export async function fetchFeedPosts(uri: string, personal: boolean, cursor?: string): Promise<FeedPosts> {
  if (!personal) return readFeedPosts(uri, false, cursor);
  // A place in the feed only holds for the way it was read.
  if (cursor?.startsWith(UNNAMED)) return unnamed(await readFeedPosts(uri, false, cursor.slice(UNNAMED.length)));
  const named = await readFeedPosts(uri, true, cursor);
  if (cursor || (named.status !== "sign-in" && named.status !== "unavailable")) return named;
  const open = await readFeedPosts(uri, false).catch(() => null);
  return open?.status === "ok" ? unnamed(open) : named;
}

/** A page that was read without naming the reader, for one whom feeds know: the pages after it are read the same way. */
export const unnamed = (page: FeedPosts): FeedPosts => ({ ...page, nextCursor: page.nextCursor && UNNAMED + page.nextCursor });

async function readFeedPosts(uri: string, personal: boolean, cursor?: string): Promise<FeedPosts> {
  const query = new URLSearchParams({ uri, limit: String(FEED_PAGE_SIZE), ...(cursor ? { cursor } : {}), ...(personal ? { personal: "1" } : {}) });
  const askedIn = sessionGeneration();
  const answer = (await requestPosts(`feeds/posts?${query}`)) as Record<string, unknown> | null;
  const items = Array.isArray(answer?.items) ? answer.items : [];
  return {
    status: STATUSES.has(answer?.status) ? (answer!.status as FeedStatus) : "unavailable",
    posts: toPosts(items, askedIn).filter((post): post is Post => post !== null),
    nextCursor: answer?.hasMore === true ? text(answer.nextCursor) : null,
    arriving: number(answer?.arriving) ?? 0,
  };
}

/** Tells a feed what the reader wants of its posts, as their account. Only for a reader who lets feeds know them. */
export async function sendFeedFeedback(uri: string, post: Post, event: "more" | "less"): Promise<"sent" | "refused" | "unavailable"> {
  const token = post.live?.feedToken;
  const { status } = await apiRequest<{ status?: unknown }>("feeds/feedback", { method: "POST", body: JSON.stringify({ uri, post: post.live?.uri ?? post.id, event, ...(token ? { token } : {}) }) });
  return status === "sent" || status === "refused" ? status : "unavailable";
}

/** What the Feeds screens keep: the key each is kept under and how it is loaded. */
export const feedLoads = {
  explore: () => ({ key: "feeds", load: fetchFeedsExplore }),
  info: (uris: string[]) => ({ key: `feed-info:${uris.join(" ")}`, load: () => fetchFeedInfo(uris) }),
  /** The page after the first, for choosing what a preview shows. */
  morePosts: (uri: string, cursor: string) => ({ key: `feed-more:${uri}`, load: () => fetchFeedPosts(uri, false, cursor) }),
  posts: (uri: string, personal: boolean) => ({ key: `feed:${personal ? "me:" : ""}${uri}`, load: () => fetchFeedPosts(uri, personal) }),
};
