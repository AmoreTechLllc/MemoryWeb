// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import type { Post } from "./types";
import { featuredFeeds, feedRise } from "../feedText";

const asked: string[] = [];
let answer: unknown = {};
let posts: ((path: string) => unknown) | null = null;
let request: ((path: string, init?: RequestInit) => Promise<unknown>) | null = null;
vi.mock("./client", () => ({
  MemoryApiRequestError: class extends Error { constructor(message: string, readonly status: number, readonly code: string) { super(message); } },
  apiRequest: async (path: string, init?: RequestInit) => { asked.push(path); return request ? request(path, init) : answer; },
}));
vi.mock("./feed", () => ({
  FEED_PAGE_SIZE: 20,
  requestPosts: async (path: string) => { asked.push(path); return posts ? posts(path) : answer; },
  sessionGeneration: () => 0,
  toPosts: (items: { id?: string }[]) => items.map((item) => (item.id ? item : null)),
}));
const { FEEDS_GATHERING, feedPath, fetchFeedInfo, fetchFeedPosts, fetchFeedsExplore, isFeedUri, sendFeedFeedback, toFeed } = await import("./feeds");

const uri = (name: string) => `at://did:plc:maker/app.bsky.feed.generator/${name}`;
const raw = (name: string, extra = {}) => ({ uri: uri(name), protocol: "at", name, description: "About it", avatarUrl: "https://img.example/a.jpg", creator: { did: "did:plc:maker", handle: "@maker.example" }, likes: 5, ...extra });
const feed = (name: string, extra = {}) => toFeed(raw(name, extra))!;

beforeEach(() => { asked.length = 0; posts = null; });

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

it("reads a feed without naming the reader where naming them doesn't work, and goes on that way", async () => {
  const named = (path: string) => new URLSearchParams(path.split("?")[1]).get("personal") === "1";
  posts = (path) => (named(path) ? { status: "sign-in" } : { status: "ok", items: [{ id: "1" }], hasMore: true, nextCursor: "c" });
  const first = await fetchFeedPosts(uri("a"), true);
  expect(first).toMatchObject({ status: "ok", posts: [{ id: "1" }] });
  await fetchFeedPosts(uri("a"), true, first.nextCursor!);
  expect(asked.map(named)).toEqual([true, false, false]);
  expect(new URLSearchParams(asked[2]!.split("?")[1]).get("cursor")).toBe("c");
  // One that is made for each reader has nothing to show without them.
  posts = () => ({ status: "sign-in" });
  expect(await fetchFeedPosts(uri("a"), true)).toMatchObject({ status: "sign-in", posts: [] });
});

it("sends a reader's feedback with what the feed gave for the post, and trusts only answers it knows", async () => {
  const sent = vi.fn<(path: string, init?: RequestInit) => Promise<unknown>>(async () => answer);
  const post = { id: "at://did:plc:a/app.bsky.feed.post/1", live: { uri: "at://did:plc:a/app.bsky.feed.post/1", feedToken: "{\"reqId\":\"r\"}" } } as Post;
  request = sent;
  answer = { status: "sent" };
  expect(await sendFeedFeedback(uri("a"), post, "less")).toBe("sent");
  expect(sent.mock.calls[0]![0]).toBe("feeds/feedback");
  expect(JSON.parse(sent.mock.calls[0]![1]!.body as string)).toEqual({ uri: uri("a"), post: post.id, event: "less", token: "{\"reqId\":\"r\"}" });
  answer = { status: "whatever" };
  expect(await sendFeedFeedback(uri("a"), { ...post, live: { ...post.live!, feedToken: undefined } }, "more")).toBe("unavailable");
  expect(JSON.parse(sent.mock.calls[1]![1]!.body as string)).not.toHaveProperty("token");
  request = null;
  expect(feed("a", { takesFeedback: true }).takesFeedback).toBe(true);
  expect(feed("a").takesFeedback).toBe(false);
});
