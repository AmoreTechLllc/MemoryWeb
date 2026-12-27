import { beforeEach, expect, it, vi } from "vitest";
import type { Post } from "./api/types";

const kept = vi.hoisted(() => ({ filters: [] as unknown[] }));
vi.mock("./api/keywordFilterSync", () => ({ readKeywordFilters: () => kept.filters }));
const { feedPreviewOf, previewSteps, viewerFrames } = await import("./feedPreview");
beforeEach(() => { kept.filters = []; });

const post = (who: string, text: string, over: Partial<Post> = {}): Post =>
  ({ id: `${who}:${text}`, kind: "text", author: { name: who, handle: `@${who}` }, when: "1h", text, thread: [], reactions: [], replies: 0, ...over }) as Post;
const texts = (posts: Post[]) => feedPreviewOf(posts, "Subscribed feeds")?.posts.map(({ text }) => text) ?? null;

it("shows one post of each person, four at most, in the feed's order", () => {
  const posts = ["a", "b", "a", "c", "d", "e"].map((who, index) => post(who, `A post long enough, number ${index}`));
  expect(texts(posts)).toEqual([0, 1, 3, 4].map((index) => `A post long enough, number ${index}`));
});

it("leaves out every post that has something to open first", () => {
  const words = "Some words to read";
  const covered = [
    { cw: "Spoilers" }, { sensitive: true },
    { moderation: { action: "cover", reasons: [] } }, { moderation: { action: "blur-media", reasons: [] } }, { moderation: { action: "hide", reasons: [] } },
    { authorModeration: { action: "blur-media", reasons: [] } },
  ] as Partial<Post>[];
  expect(texts([...covered.map((over, index) => post(`p${index}`, words, over)), post("spoiler", "He was ||the butler|| all along"), post("short", "Hm.")])).toBeNull();
  expect(texts([post("fine", words, { moderation: { action: "inform", reasons: [] } })])).toEqual([words]);
});

it("leaves out posts any keyword filter matches, a warning one too", () => {
  kept.filters = [{ id: "1", word: "election", group: "", action: "warn", reach: 0, scope: "Text and tags", expires: "Never", paused: false, whole: true, contexts: ["Subscribed feeds"] }];
  expect(texts([post("a", "The election is on again"), post("b", "The harbour is quiet today")])).toEqual(["The harbour is quiet today"]);
});

it("names hashtags that several people use, however they write them", () => {
  const preview = feedPreviewOf([
    post("a", "Clear skies tonight #Astronomy #astronomy"), post("b", "Saturn at last #astronomy #Saturn"), post("c", "Rings! #saturn #astronomy"),
    post("bot", "Buy this now #deal"), post("bot", "Buy this too #deal"),
  ], "Subscribed feeds")!;
  expect(preview.tags).toEqual([{ tag: "Astronomy", posts: 3 }, { tag: "Saturn", posts: 2 }]);
  expect(previewSteps(preview).slice(0, 2)).toEqual(["cover", "tags"]);
});

it("has no step for hashtags when there are none", () => {
  const preview = feedPreviewOf([post("a", "Only words in this one")], "Subscribed feeds")!;
  expect(previewSteps(preview)).toHaveLength(2);
  // The full-screen preview still opens with what the feed says about itself.
  expect(viewerFrames(preview, "Birds and more birds")).toEqual(["about", preview.posts[0]]);
  expect(viewerFrames(preview, null)).toEqual(preview.posts);
});
