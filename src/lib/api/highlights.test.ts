import { expect, test, vi } from "vitest";
import { showableSlides } from "../../features/feed/useHeroSlides";
import { leaveLess, returnLess } from "../leaving";
import { toPost } from "./feed";
import { wrotePage } from "./pageAuthors";
import { lengthOf, titleOf, toHeroSlide } from "./highlights";

const filters = vi.hoisted(() => ({ list: [] as unknown[] }));
vi.mock("./keywordFilterSync", () => ({ readKeywordFilters: () => filters.list, keywordFiltersKnown: async () => undefined }));

const post = (extra: Record<string, unknown> = {}) => toPost({
  source: "atproto", atUri: "at://did:plc:a/app.bsky.feed.post/1", authorWebId: "did:plc:a", authorName: "a.example", content: "First line\nsecond", createdAt: new Date().toISOString(), likeCount: 1200, ...extra,
});
const entry = (extra: Record<string, unknown> = {}) => ({
  kind: "podcast", url: "https://pod.example/1", title: "An episode", description: null, image: "https://pod.example/1.jpg", site: "pod.example",
  article: false, show: "The Show", audio: "https://pod.example/1.mp3", durationSeconds: 1815, people: 4, followed: false, ...extra,
});

test("a podcast has its show, length and sound", () => {
  expect(toHeroSlide(entry(), post())).toMatchObject({
    id: "https://pod.example/1", kind: "podcast", why: "The Show · 30 min", title: "An episode", meta: "now · 4 shared this", audio: "https://pod.example/1.mp3",
    link: { url: "https://pod.example/1", domain: "pod.example" },
  });
});

test("a post's own video is named by its words and opens the post", () => {
  const slide = toHeroSlide(entry({ kind: "video", url: null, title: null, site: null, show: null, audio: null, durationSeconds: null, people: 1 }), post());
  expect(slide).toMatchObject({ kind: "video", title: "First line", meta: "now · 1.2K likes", why: undefined, link: undefined, audio: undefined });
});

test("an article is told from a link, and only a podcast plays", () => {
  expect(toHeroSlide(entry({ kind: "link", article: true }), post())).toMatchObject({ kind: "article", audio: undefined });
  expect(toHeroSlide(entry({ kind: "link" }), post())?.kind).toBe("link");
});

test("nothing is shown without a post, a safe picture or a page", () => {
  expect(toHeroSlide(entry(), null)).toBeNull();
  for (const bad of [{ image: "http://a.example/1.jpg" }, { image: null }, { url: "javascript:alert(1)" }, { url: null }, { kind: "poll" }]) expect(toHeroSlide(entry(bad), post())).toBeNull();
  expect(toHeroSlide(entry({ audio: "http://a.example/1.mp3" }), post())?.audio).toBeUndefined();
  expect(toHeroSlide(null, post())).toBeNull();
});

test("slides that would need a warning, or whose page a filter matches, are left out", () => {
  const plain = toHeroSlide(entry(), post())!;
  const warned = toHeroSlide(entry(), post({ summary: "Spoilers" }))!;
  expect(showableSlides([plain, warned])).toEqual([plain]);
  // Less like this: gone from the carousel as from the feeds.
  leaveLess(plain.post!.live!.uri);
  expect(showableSlides([plain])).toEqual([]);
  returnLess(plain.post!.live!.uri);
  filters.list = [{ word: "episode", action: "warn", contexts: ["Home feed"], group: "", paused: false }];
  expect(showableSlides([plain])).toEqual([]);
  filters.list = [];
});

test("lengths and titles", () => {
  expect([45, 1815, 3600, 3900, 0, "x"].map(lengthOf)).toEqual(["45 sec", "30 min", "1 hr", "1 hr 5 min", undefined, undefined]);
  expect(titleOf("\n  Hello  \nmore")).toBe("Hello");
  expect(titleOf("word ".repeat(60)).length).toBeLessThanOrEqual(141);
});

test("an episode from a podcast platform is shown with its show, without a post", () => {
  const source = { platform: "castopod", publishedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(), account: { id: "https://pod.example/@show", handle: "@show@pod.example" } };
  const slide = toHeroSlide(entry({ source, item: null }), null)!;
  expect(slide).toMatchObject({ who: "The Show", handle: "@show@pod.example", why: "Castopod · 30 min", meta: "2d", avatar: "https://pod.example/1.jpg", audio: "https://pod.example/1.mp3" });
  expect(slide.post).toBeUndefined();
  expect(toHeroSlide(entry({ source, kind: "link" }), null)).toBeNull();
  expect(toHeroSlide(entry({ source, title: "" }), null)).toBeNull();
  expect(toHeroSlide(entry({ source }), post())).toMatchObject({ who: "a.example", why: "The Show · 30 min" });
  expect(showableSlides([slide])).toEqual([slide]);
  filters.list = [{ word: "the show", action: "drop", contexts: ["Home feed"], group: "", paused: false }];
  expect(showableSlides([slide])).toEqual([]);
  filters.list = [];
});

test("an article keeps who made it apart from who shares it", () => {
  const author = { id: "did:plc:b", ids: ["did:plc:b", "https://b.example/users/bob"], name: "Bob", handle: "@bob.example", avatarUrl: "https://b.example/bob.jpg" };
  const slide = toHeroSlide(entry({ kind: "link", article: true, authors: [author], authorName: "Bob B." }), post())!;
  expect(slide).toMatchObject({ who: "a.example", link: { authorName: "Bob B.", authors: [{ id: "did:plc:b", name: "Bob", avatar: "https://b.example/bob.jpg" }] } });
  expect(wrotePage({ linkCard: slide.link, author: slide.post!.author }, slide.post!.author.id)).toBe(false);
  const his = toHeroSlide(entry({ kind: "link", article: true, authors: [{ ...author, ids: ["did:plc:a"] }] }), post())!;
  expect(wrotePage({ linkCard: his.link, author: his.post!.author }, his.post!.author.id)).toBe(true);
  expect(toHeroSlide(entry({ kind: "link" }), post())!.link).toMatchObject({ authors: undefined, authorName: undefined });
});

test("a video says whose it is, who reposted it, what it is about and that it has captions", () => {
  const video = { kind: "video", url: null, title: null, site: null, show: null, audio: null, durationSeconds: null, people: 1 };
  const people = [{ id: "a", name: "Ada", avatar: null }, { id: "b", name: "Bo", avatar: null }];
  expect(toHeroSlide(entry({ ...video, topic: "tides", captions: ["en"], repostedBy: people }), post())).toMatchObject({ ownVideo: true, captioned: true, why: "#tides", repostedBy: { name: "Ada", others: 1 } });
  const linked = toHeroSlide(entry({ kind: "video", site: "youtube.com", show: null, captions: null, repostedBy: [] }), post())!;
  expect([linked.ownVideo, linked.captioned, linked.repostedBy, linked.why]).toEqual([undefined, undefined, undefined, "youtube.com · 30 min"]);
  // Older servers say nothing of it.
  expect(toHeroSlide(entry(video), post())).toMatchObject({ ownVideo: true, why: undefined });
});
