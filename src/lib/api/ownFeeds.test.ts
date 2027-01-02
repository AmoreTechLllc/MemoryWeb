// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("./client", async (original) => ({ ...(await original<object>()), apiRequest }));
vi.mock("./keywordFilterSync", () => ({ keywordFiltersKnown: () => Promise.resolve() }));
// The hook's view of the store, without rendering.
vi.mock("react", async (original) => ({ ...(await original<object>()), useEffect: () => undefined, useCallback: (call: unknown) => call, useSyncExternalStore: (_: unknown, snapshot: () => unknown) => snapshot() }));
const { MemoryApiRequestError } = await import("./client");
const { clearApiSession, saveApiSession } = await import("./session");
const { createOwnFeed, deleteOwnFeed, fetchOwnFeedPosts, loadOwnFeeds, updateOwnFeed, useOwnFeeds } = await import("./ownFeeds");

const signIn = (id: number) => saveApiSession({ token: `t${id}`, expiresAt: new Date(Date.now() + 3_600_000).toISOString(), user: { id } } as unknown as Parameters<typeof saveApiSession>[0]);
const feed = (id: string, more: object = {}) => ({ id, name: `Feed ${id}`, description: null, onHome: false, include: [{ type: "word", value: "NieR" }], exclude: [], together: false, order: "newest", ...more });
const input = { name: "Games", description: "", onHome: true, include: [{ type: "word" as const, value: "NieR" }], exclude: [], together: false, order: "newest" };
const useNames = () => useOwnFeeds().feeds?.map(({ name }) => name);

beforeEach(() => {
  clearApiSession();
  signIn(1);
  apiRequest.mockReset();
});

it("reads the feeds once, and keeps up with what is made, changed and deleted", async () => {
  apiRequest.mockResolvedValueOnce({ data: { feeds: [feed("a", { include: [{ type: "word", value: "NieR" }, { type: "meaning", value: "calm" }] }), { id: 4 }], accounts: { "did:plc:theo": { name: null, handle: "@theo.example", avatar: "javascript:x" } } } });
  await loadOwnFeeds();
  await loadOwnFeeds();
  expect(apiRequest).toHaveBeenCalledTimes(1);
  // What this version doesn't know is left out.
  expect(useOwnFeeds().feeds).toEqual([{ ...feed("a"), avatarUrl: null, bannerUrl: null, publishedAs: null }]);
  expect(useOwnFeeds().people.get("did:plc:theo")).toEqual({ name: "theo.example", handle: "theo.example", avatarUrl: null });
  apiRequest.mockResolvedValueOnce({ data: { feed: feed("b", { name: "Games" }), accounts: {} } });
  await createOwnFeed(input);
  expect(useNames()).toEqual(["Feed a", "Games"]);
  apiRequest.mockResolvedValueOnce({ data: { feed: feed("a", { onHome: true }), accounts: {} } });
  await updateOwnFeed("a", { onHome: true });
  expect(apiRequest).toHaveBeenLastCalledWith("feeds/mine/a", { method: "PATCH", body: '{"onHome":true}' });
  expect(useOwnFeeds().feeds?.[0]?.onHome).toBe(true);
  // Already gone on another device: gone here too.
  apiRequest.mockRejectedValueOnce(new MemoryApiRequestError("gone", 404, "FEED_NOT_FOUND"));
  await deleteOwnFeed("a");
  expect(useNames()).toEqual(["Games"]);
});

it("a list read before a save doesn't hide what was saved", async () => {
  let answer: (value: unknown) => void = () => undefined;
  apiRequest.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
  const reading = loadOwnFeeds();
  apiRequest.mockResolvedValueOnce({ data: { feed: feed("new"), accounts: {} } });
  await createOwnFeed(input);
  apiRequest.mockResolvedValueOnce({ data: { feeds: [feed("old"), feed("new")], accounts: {} } });
  answer({ data: { feeds: [feed("old")], accounts: {} } });
  await reading;
  await vi.waitFor(() => expect(useNames()).toEqual(["Feed old", "Feed new"]));
});

it("never shows one account's feeds to the next", async () => {
  apiRequest.mockResolvedValueOnce({ data: { feeds: [feed("a")], accounts: {} } });
  await loadOwnFeeds();
  let answer: (value: unknown) => void = () => undefined;
  apiRequest.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
  const saving = createOwnFeed(input);
  signIn(2);
  expect(useOwnFeeds().feeds).toBeNull();
  answer({ data: { feed: feed("b"), accounts: {} } });
  await expect(saving).rejects.toThrow();
  expect(useOwnFeeds().feeds).toBeNull();
});

it("passes on what Memory says about a missing permission", async () => {
  apiRequest.mockRejectedValueOnce(new MemoryApiRequestError("Allow it on your Pod", 403, "FEEDS_ACCESS_REQUIRED"));
  await loadOwnFeeds();
  expect(useOwnFeeds().problem).toBe("Allow it on your Pod");
});

it("says with each post what it is there for, and only when asked", async () => {
  const at = (id: string, because: object) => ({ atUri: `at://did:plc:theo/app.bsky.feed.post/${id}`, source: "atproto", content: "NieR", authorName: "Theo", authorId: "did:plc:theo", createdAt: "2026-12-27T00:00:00Z", because });
  apiRequest.mockResolvedValue({ items: [null, at("1", { type: "word", value: "NieR" }), at("2", { type: "account", value: "did:plc:theo" })], hasMore: true, nextCursor: "c", leftOut: 3, arriving: true });
  const page = await fetchOwnFeedPosts(input, "from", true);
  expect(page.posts.map(({ because }) => because)).toEqual(["NieR", "Theo"]);
  expect(page).toMatchObject({ nextCursor: "c", leftOut: 3, arriving: 1 });
  expect(JSON.parse(apiRequest.mock.lastCall![1].body)).toEqual({ include: input.include, exclude: [], together: false, order: "newest", limit: 20, cursor: "from" });
  expect((await fetchOwnFeedPosts(input)).posts[0]!.because).toBeUndefined();
});
