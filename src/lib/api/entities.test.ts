import { afterEach, expect, test, vi } from "vitest";
import { mediaTiles, topPosts } from "../trendStory";
import * as client from "./client";
import { entityLoads, fetchEntity, fetchKnownAs, fetchTrendNews, isEntityId, namesFrom, shownNews } from "./entities";
import type { Post } from "./types";

afterEach(() => vi.restoreAllMocks());
const ana = { id: "Q42", name: "Ana Beltrán", description: "footballer", kind: "person", picture: "https://commons.wikimedia.org/a.jpg" };
const answer = (data: unknown) => vi.spyOn(client, "apiRequest").mockResolvedValue({ data });

test("names are kept once, and only those an app can open", () => {
  expect(namesFrom([ana, ana, { ...ana, id: "x" }, { ...ana, id: "Q43", kind: "idea" }, null, { ...ana, id: "Q44", picture: "javascript:1" }]).map(({ id, picture }) => [id, picture]))
    .toEqual([["Q42", ana.picture], ["Q44", null]]);
  expect(namesFrom(undefined)).toEqual([]);
  expect(isEntityId("Q0")).toBe(false);
});

test("a profile's person needs a name and an item, and is nobody for most accounts", async () => {
  answer({ id: "Q42", name: "Ana", kind: "person", stories: 2, signals: ["verified"] });
  expect(await fetchKnownAs("did:plc:a")).toMatchObject({ about: { id: "Q42", name: "Ana" }, stories: 2 });
  answer({ id: "Q42", name: "Ana", kind: "person", stories: "many" });
  expect((await fetchKnownAs("did:plc:a"))?.stories).toBe(0);
  answer(null);
  expect(await fetchKnownAs("did:plc:a")).toBeNull();
});

test("a page needs its entity, and links only to Wikipedia as such", async () => {
  answer({ ...ana, photo: { url: "https://commons.wikimedia.org/a.jpg" }, intro: "Ana is a footballer.", wikipedia: "https://en.wikipedia.org.evil.example/wiki/Ana", stories: [{ url: "https://news.example/a", title: "Ana leaves" }] });
  expect(await fetchEntity("Q42")).toMatchObject({ about: { id: "Q42", photo: null, intro: null, wikipedia: null }, stories: [{ coverage: [] }], others: [], account: null });
  answer({});
  await expect(fetchEntity("Q42")).rejects.toThrow();
});

test("a trend nothing is known about has no cards of its own", async () => {
  answer({ about: null, stories: [], others: [ana] });
  expect(shownNews(await fetchTrendNews("tides"))).toBeNull();
  answer({ about: ana, stories: [], others: [] });
  expect(shownNews(await fetchTrendNews("tides"))?.about?.name).toBe("Ana Beltrán");
  const article = { ...ana, intro: "Ana swims.", wikipedia: "https://en.wikipedia.org/wiki/Ana" };
  answer({ about: article, stories: [], others: [] });
  expect(shownNews(await fetchTrendNews("tides"))?.about).toMatchObject({ intro: "Ana swims.", wikipedia: article.wikipedia });
  expect(entityLoads.trend("#Tides").key).toBe(entityLoads.trend("tides").key);
});

const post = (id: string, more: Partial<Post> = {}): Post => ({ id, kind: "photo", author: { id, name: id, handle: `@${id}` }, when: "", text: "", thread: [], reactions: [], replies: 0, images: [{ src: `https://img.example/${id}.jpg` }], ...more });

test("top posts come by what they drew, one per person", () => {
  const live = (likes: number) => ({ uri: "", source: "atproto" as const, likes, reposts: 0, likedByYou: false, repostedByYou: false }) as Post["live"];
  const posts = [post("a", { live: live(1) }), post("b", { live: live(9) }), post("a2", { author: { id: "a", name: "a", handle: "@a" }, live: live(5) }), post("c")];
  expect(topPosts(posts).map(({ post: { id } }) => id)).toEqual(["b", "a2", "c"]);
});

test("pictures that would be behind a warning never become a tile", () => {
  const posts = [post("a"), post("b", { cw: "blood" }), post("c", { sensitive: true }), post("d", { moderation: { action: "blur-media", reasons: [] } }), post("e", { moderation: { action: "inform", reasons: [] } }),
    post("f", { kind: "video", video: { src: "https://v.example/f.mp4", poster: "https://img.example/f.jpg" }, images: [{ src: "https://img.example/f.jpg" }] })];
  expect(mediaTiles(posts).map(({ post: { id }, video }) => [id, video])).toEqual([["a", false], ["e", false], ["f", true]]);
});

test("the first to open a profile gets the answer when it is there, and an unfinished one isn't kept as nobody", async () => {
  vi.useFakeTimers();
  try {
    const asked = vi.spyOn(client, "apiRequest").mockResolvedValueOnce({ data: null, pending: true }).mockResolvedValueOnce({ data: ana, pending: false });
    const known = fetchKnownAs("did:plc:a");
    await vi.runAllTimersAsync();
    expect(await known).toMatchObject({ about: { id: "Q42" } });
    expect(asked).toHaveBeenCalledTimes(2);

    asked.mockReset().mockResolvedValue({ data: null, pending: true });
    const never = expect(fetchKnownAs("did:plc:b")).rejects.toThrow();
    await vi.runAllTimersAsync();
    await never;
    expect(asked).toHaveBeenCalledTimes(5);

    const found = { name: "Ana", handle: "@ana.example", ids: ["did:plc:a"], id: "did:plc:a" };
    asked.mockReset().mockResolvedValueOnce({ data: { ...ana, account: null, accountPending: true } }).mockResolvedValue({ data: { ...ana, account: found, accountPending: false } });
    const account = entityLoads.theirAccount("Q42").load();
    await vi.runAllTimersAsync();
    expect(await account).toMatchObject({ handle: "@ana.example" });
  } finally {
    vi.useRealTimers();
  }
});
