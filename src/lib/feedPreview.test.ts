import { beforeEach, expect, it, vi } from "vitest";
import type { ExploreTrend } from "./api/explore";
import type { Post } from "./api/types";

const kept = vi.hoisted(() => ({ filters: [] as unknown[] }));
vi.mock("./api/keywordFilterSync", () => ({ readKeywordFilters: () => kept.filters }));
const { feedPreviewOf, pageShowable, pictureOf, previewSteps, viewerFrames } = await import("./feedPreview");
beforeEach(() => { kept.filters = []; });

const NOW = Date.parse("2026-12-27T12:00:00Z");
const post = (who: string, text: string, over: Partial<Post> = {}): Post =>
  ({ id: `${who}:${text}`, kind: "text", author: { name: who, handle: `@${who}` }, when: "1h", text, thread: [], reactions: [], replies: 0, ...over }) as Post;
const live = (likes: number, hoursAgo = 1, byFollowed?: true) =>
  ({ live: { likes, reposts: 0, createdAt: new Date(NOW - hoursAgo * 3_600_000).toISOString(), byFollowed } as Post["live"] });
const trend = (name: string, tag: string | null = null) => ({ name, tag }) as ExploreTrend;
const preview = (posts: Post[], trends: ExploreTrend[] = []) => feedPreviewOf(posts, trends, "Subscribed feeds", NOW);
const shown = (posts: Post[]) => preview(posts)?.posts.map(({ post: { author }, why }) => `${author.name} ${why}`) ?? null;

it("keeps the feed's order, one post of each person, while nothing is known of what is popular", () => {
  expect(shown(["a", "b", "a", "c", "d", "e", "f"].map((who, index) => post(who, `A post long enough, number ${index}`))))
    .toEqual(["a other", "b other", "c other", "d other", "e other"]);
});

it("takes turns between popular and new posts when the reader follows nobody in the feed, what is popular now before what was", () => {
  expect(shown([
    post("quiet", "Hardly anyone saw this", live(1)), post("pinned", "Welcome to this feed, read me", live(900, 24 * 60)),
    post("now", "Everybody likes this today", live(80)), post("yesterday", "Everybody liked this then", live(120, 26)),
  ])).toEqual(["now popular", "quiet new", "yesterday popular", "pinned popular"]);
});

it("keeps two places for new posts in a feed full of popular ones, and says new only of the last day", () => {
  const busy = ["a", "b", "c", "d", "e", "f"].map((who, index) => post(who, `Everybody likes number ${index}`, live(400 - index, 5)));
  expect(shown([...busy, post("fresh", "Posted a moment ago", live(0, 0)), post("newer", "Posted a while ago", live(1, 2))]))
    .toEqual(["a popular", "fresh new", "b popular", "newer new", "c popular"]);
  expect(shown([post("old", "Nobody liked this then", live(1, 50)), post("star", "Everybody likes this today", live(90))])).toEqual(["star popular", "old other"]);
});

it("takes turns between people the reader follows and popular posts, a new quiet one by them included", () => {
  expect(shown([
    post("star", "Everybody likes this today", live(500)), post("friend", "I just posted this here", live(0, 1, true)),
    post("other", "Many people like this too", live(300)), post("pal", "Older words of a friend", live(4, 30, true)),
    post("third", "One more friend of theirs", live(2, 40, true)),
  ])).toEqual(["friend follow", "star popular", "pal follow", "other popular", "third follow"]);
});

it("leaves out every post that has something to open first", () => {
  const words = "Some words to read";
  const covered = [
    { cw: "Spoilers" }, { sensitive: true },
    { moderation: { action: "cover", reasons: [] } }, { moderation: { action: "blur-media", reasons: [] } }, { moderation: { action: "hide", reasons: [] } },
    { authorModeration: { action: "blur-media", reasons: [] } },
  ] as Partial<Post>[];
  expect(shown([...covered.map((over, index) => post(`p${index}`, words, over)), post("spoiler", "He was ||the butler|| all along"), post("short", "Hm.")])).toBeNull();
  expect(shown([post("fine", words, { moderation: { action: "inform", reasons: [] } })])).toEqual(["fine other"]);
});

it("leaves out posts any keyword filter matches, a warning one too", () => {
  kept.filters = [{ id: "1", word: "election", group: "", action: "warn", reach: 0, scope: "Text and tags", expires: "Never", paused: false, whole: true, contexts: ["Subscribed feeds"] }];
  expect(shown([post("a", "The election is on again", live(500)), post("b", "The harbour is quiet today")])).toEqual(["b other"]);
});

it("judges a linked page by the filters of the moment, one added after it was read too", () => {
  const card = { url: "https://news.example/1", domain: "news.example", title: "The election, explained", image: "https://news.example/1.jpg" };
  expect(pageShowable(card, "Subscribed feeds")).toBe(true);
  kept.filters = [{ id: "1", word: "election", group: "", action: "warn", reach: 0, scope: "Text and tags", expires: "Never", paused: false, whole: true, contexts: ["Subscribed feeds"] }];
  expect(pageShowable(card, "Subscribed feeds")).toBe(false);
});

it("names hashtags that several people use, however they write them, with a picture of the first", () => {
  const found = preview([
    post("a", "Clear skies tonight #Astronomy #astronomy"), post("b", "Saturn at last #astronomy #Saturn", { images: [{ src: "https://x.example/saturn.jpg" }] }),
    post("c", "Rings! #saturn #astronomy"), post("bot", "Buy this now #deal"), post("bot", "Buy this too #deal"),
  ])!;
  expect(found.topics).toEqual([{ name: "Astronomy", hashtag: true, posts: 3 }, { name: "Saturn", hashtag: true, posts: 2 }]);
  expect(found.topicPicture).toBe("https://x.example/saturn.jpg");
  expect(previewSteps(found).slice(0, 2)).toEqual(["cover", "topics"]);
});

it("names what trends across the networks when the feed talks about it, as whole words and once", () => {
  const found = preview(
    [post("a", "Watching the super  bowl with friends"), post("b", "My #SuperBowl snacks are ready"), post("c", "A bowl of soup, nothing else"), post("d", "C++ is trending? (yes)")],
    [trend("Super Bowl"), trend("C++"), trend("Soup Day"), trend("bow")],
  )!;
  expect(found.topics).toEqual([{ name: "Super Bowl", hashtag: false, posts: 2 }, { name: "C++", hashtag: false, posts: 1 }]);
});

it("has no step for topics when there are none", () => {
  const found = preview([post("a", "Only words in this one")])!;
  expect(previewSteps(found)).toHaveLength(2);
  // The full-screen preview still opens with what the feed says about itself.
  expect(viewerFrames(found, "Birds and more birds")).toEqual(["about", found.posts[0]]);
  expect(viewerFrames(found, null)).toEqual(found.posts);
});

it("never puts a moving GIF behind a preview", () => {
  const gif = { src: "https://m.example/a.gif", gif: true };
  const page = (image: string) => ({ image }) as Post["linkCard"];
  expect(pictureOf({ images: [gif] })).toBeUndefined();
  expect(pictureOf({ images: [{ ...gif, still: "https://m.example/a.jpg" }] })).toBe("https://m.example/a.jpg");
  expect(pictureOf({ images: [gif, { src: "https://m.example/b.jpg" }] })).toBe("https://m.example/b.jpg");
  expect(pictureOf({ images: [gif], linkCard: page("https://m.example/page.png") })).toBe("https://m.example/page.png");
  expect(pictureOf({ linkCard: page("https://m.example/page.gif?size=2") })).toBeUndefined();
});

it("judges a reply by its own words, not by the names it starts with", () => {
  const reply = (who: string, words: string) => {
    const known = live(5);
    return post(who, `@someone.example.social ${words}`, { live: { ...known.live, shown: { text: words } } as Post["live"] });
  };
  expect(shown([reply("short", "yes"), reply("long", "I saw one there this morning")])).toEqual(["long new"]);
});
