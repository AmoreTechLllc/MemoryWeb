// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { featuredFeeds, feedRise } from "../feedText";
import { readPersonalFeeds, writePersonalFeed } from "../personalFeeds";

const asked: string[] = [];
let answer: unknown = {};
vi.mock("./client", () => ({
  MemoryApiRequestError: class extends Error { constructor(message: string, readonly status: number, readonly code: string) { super(message); } },
  apiRequest: async (path: string) => { asked.push(path); return answer; },
}));
vi.mock("./feed", () => ({
  FEED_PAGE_SIZE: 20,
  requestPosts: async (path: string) => { asked.push(path); return answer; },
  sessionGeneration: () => 0,
  toPosts: (items: { id?: string }[]) => items.map((item) => (item.id ? item : null)),
}));
const { FEEDS_GATHERING, feedPath, fetchFeedInfo, fetchFeedPosts, fetchFeedsExplore, isFeedUri, toFeed } = await import("./feeds");

const uri = (name: string) => `at://did:plc:maker/app.bsky.feed.generator/${name}`;
const raw = (name: string, extra = {}) => ({ uri: uri(name), protocol: "at", name, description: "About it", avatarUrl: "https://img.example/a.jpg", creator: { did: "did:plc:maker", handle: "@maker.example" }, likes: 5, ...extra });
const feed = (name: string, extra = {}) => toFeed(raw(name, extra))!;

beforeEach(() => { asked.length = 0; });

it("reads a feed, and leaves out one without a name or with an unsafe picture address", () => {
  expect(feed("a")).toMatchObject({ name: "a", madeWith: null, likesToday: null, personal: false, creator: { handle: "maker.example", name: null } });
  expect(toFeed(raw(""))).toBeNull();
  expect(toFeed(null)).toBeNull();
  expect(feed("a", { avatarUrl: "javascript:alert(1)" }).avatarUrl).toBeNull();
});

it("tells feeds from lists, and opens one by its address", () => {
  expect(isFeedUri(uri("a"))).toBe(true);
  expect(isFeedUri("at://did:plc:maker/app.bsky.graph.list/a")).toBe(false);
  expect(new URL(feedPath(uri("a")), "https://paper.example").searchParams.get("uri")).toBe(uri("a"));
});

it("fails while there is nothing to offer, so the empty answer isn't kept", async () => {
  answer = { data: { popular: [], categories: [] } };
  await expect(fetchFeedsExplore()).rejects.toMatchObject({ code: FEEDS_GATHERING });
  answer = { data: { popular: [raw("a"), {}], surf: [raw("s")], categories: [{ category: "news", feeds: [raw("b")] }, { category: "arts", feeds: [] }] } };
  const found = await fetchFeedsExplore();
  expect(found.popular.map(({ name }) => name)).toEqual(["a"]);
  expect(found.surf.map(({ name }) => name)).toEqual(["s"]);
  expect(found.trending).toEqual([]);
  expect(found.categories.map(({ category }) => category)).toEqual(["news"]);
});

it("answers what is known of the feeds asked for, in that order", async () => {
  answer = { data: [raw("b"), raw("a")] };
  expect((await fetchFeedInfo([uri("a"), "following", uri("gone"), uri("b"), uri("a")])).map(({ name }) => name)).toEqual(["a", "b"]);
  expect(new URLSearchParams(asked[0]!.split("?")[1]).getAll("uri")).toEqual([uri("a"), uri("gone"), uri("b")]);
  asked.length = 0;
  expect(await fetchFeedInfo([])).toEqual([]);
  expect(asked).toEqual([]);
  await fetchFeedInfo(Array.from({ length: 120 }, (_, index) => uri(`f${index}`)));
  expect(asked.map((path) => new URLSearchParams(path.split("?")[1]).getAll("uri").length)).toEqual([50, 50, 20]);
});

it("names the reader only when told to", async () => {
  answer = { status: "ok", items: [{ id: "1" }, {}], hasMore: true, nextCursor: "c", arriving: 2 };
  expect(await fetchFeedPosts(uri("a"), false)).toEqual({ status: "ok", posts: [{ id: "1" }], nextCursor: "c", arriving: 2 });
  await fetchFeedPosts(uri("a"), true, "c");
  expect(asked.map((path) => new URLSearchParams(path.split("?")[1]).get("personal"))).toEqual([null, "1"]);
  answer = { status: "surprise", hasMore: false, nextCursor: "c" };
  expect(await fetchFeedPosts(uri("a"), false)).toMatchObject({ status: "unavailable", nextCursor: null });
});

it("features what is made with Paper, then one feed of each subject, another each day", () => {
  const categories = [
    { category: "news" as const, feeds: [feed("n1", { personal: true }), feed("n2"), feed("n3")] },
    { category: "arts" as const, feeds: [feed("a1", { avatarUrl: null }), feed("a2")] },
  ];
  const names = (day: number) => featuredFeeds({ paper: [feed("p")], categories }, day * 86_400_000).map(({ name }) => name);
  expect(names(0)).toEqual(["p", "n2", "a2"]);
  expect(names(1)).toEqual(["p", "a2", "n3"]);
  expect(featuredFeeds({ paper: [], categories: [] })).toEqual([]);
});

it("says how many people took to a feed today, when that is counted", () => {
  expect(feedRise(feed("a", { likesToday: 1 }))).toBe("Liked or followed by 1 person today");
  expect(feedRise(feed("a"))).toBe("5 likes");
});

it("keeps for each account which feeds may know it", () => {
  const stored = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) });
  writePersonalFeed(1, uri("a"), true);
  writePersonalFeed(1, uri("b"), true);
  writePersonalFeed(1, uri("a"), false);
  expect(readPersonalFeeds(1)).toEqual([uri("b")]);
  expect(readPersonalFeeds(2)).toEqual([]);
});
