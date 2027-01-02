// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as client from "./api/client";
import type { Post } from "./api/types";
import * as session from "./api/session";
import { clipTaste, clipsSeen, eraseClipTaste, learnMeanings, leftSoon, nextClips, noteSeen, noteTap, noteWatching, setClipLearning, tasteOfClip, watchedEnough } from "./clipTaste";

const DAY_MS = 86_400_000;
let user: number | undefined = 1;
/** A meaning that is all in one direction: clips of one direction are about the same. */
const meaning = (direction: number) => btoa(String.fromCharCode(...Array.from({ length: 256 }, (_, i) => (i === direction ? 127 : 0))));
const clip = (id: string, direction: number | null = null, { author = id, about = [] as string[], near = undefined as [string, number][] | undefined } = {}) => ({
  id, author: { id: author, name: author, handle: author },
  live: { uri: `https://a.example/${id}`, taste: { numbers: direction === null ? null : meaning(direction), about, near } },
}) as unknown as Post;
const order = (posts: Post[], count = posts.length, listed: string[] = []) => nextClips(posts, listed, count, clipTaste(null), clipsSeen()).map(({ id }) => id);

beforeEach(() => {
  user = 1;
  vi.useFakeTimers({ now: Date.UTC(2027, 0, 2) });
  vi.spyOn(session, "readApiSession").mockImplementation(() => (user === undefined ? null : { user: { id: user } }) as never);
});
afterEach(() => {
  eraseClipTaste({ all: true });
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("tells most of a clip from a little of it, whatever its length", () => {
  expect(watchedEnough(8, 10)).toBe(true);
  expect(watchedEnough(7, 10)).toBe(false);
  expect(watchedEnough(48, 170)).toBe(true);
  expect(watchedEnough(500, Infinity)).toBe(false);
  expect(watchedEnough(5, NaN)).toBe(false);
  // Hardly seen, or never played, says nothing.
  expect(leftSoon(0, 30)).toBe(false);
  expect(leftSoon(0.3, 30)).toBe(false);
  expect(leftSoon(1, 30)).toBe(true);
  expect(leftSoon(3, 30)).toBe(false);
  // A quarter of a very short one is no haste.
  expect(leftSoon(1.5, 5)).toBe(false);
});

it("is newest first until something was learnt, and brings more of what was liked sooner", () => {
  const posts = [clip("a", 1), clip("b", 2), clip("c", 3), clip("d", 4), clip("e", 1), clip("f", 7)];
  expect(order(posts)).toEqual(["a", "b", "c", "d", "e", "f"]);
  noteTap(clip("liked", 7), "like", true);
  expect(order(posts)[0]).toBe("f");
});

it("weighs a save over a like, a like over watching, and forgets a like that is taken back", () => {
  const strength = () => clipTaste(null)!.more[0]!.weight;
  const one = clip("one", 1);
  noteWatching(one, "watch");
  const watched = strength();
  noteTap(one, "like", true);
  const liked = strength();
  noteTap(one, "save", true);
  expect(strength()).toBeGreaterThan(liked);
  expect(liked).toBeGreaterThan(watched);
  noteTap(one, "save", false);
  noteTap(one, "like", false);
  expect(strength()).toBe(watched);
});

it("counts a clip left soon a little against others like it, and not once it was watched", () => {
  noteWatching(clip("left", 5), "skip");
  const taste = clipTaste(null)!;
  expect(taste.more).toHaveLength(0);
  expect(taste.less[0]!.weight).toBeLessThan(0.2);
  noteWatching(clip("left", 5), "watch");
  noteWatching(clip("left", 5), "skip");
  expect(clipTaste(null)!.less).toHaveLength(0);
});

it("shows a clip seen on an earlier visit later, and hides none", () => {
  const posts = Array.from({ length: 45 }, (_, i) => clip(`p${i}`));
  noteSeen(posts[0]!);
  const now = order(posts);
  expect(now).toHaveLength(45);
  expect(now.indexOf("p0")).toBeGreaterThan(30);
});

it("doesn't put more than two in a row by one person", () => {
  const posts = [...["1", "2", "3", "4"].map((id) => clip(id, null, { author: "ada" })), clip("5"), clip("6")];
  noteTap(clip("x", null, { author: "ada" }), "save", true);
  expect(order(posts).slice(0, 3)).toEqual(["1", "2", "5"]);
  // Those already listed count too.
  expect(order(posts, 1, ["1", "2"])).toEqual(["5"]);
});

it("keeps it under the account, on this device alone, and erases it when it is turned off", async () => {
  const sent = vi.spyOn(client, "apiRequest");
  noteTap(clip("one", 1), "like", true);
  vi.advanceTimersByTime(2000);
  expect(localStorage.getItem("paper-clip-taste:1")).toContain("a.example/one");
  user = 2;
  expect(clipTaste(null)).toBeNull();
  noteTap(clip("two", 2), "like", true);
  vi.advanceTimersByTime(2000);
  user = 1;
  expect([...clipsSeen()]).toEqual(["https://a.example/one"]);
  setClipLearning(false);
  expect(localStorage.getItem("paper-clip-taste:1")).toBeNull();
  expect(localStorage.getItem("paper-clip-taste:2")).not.toBeNull();
  noteTap(clip("three", 3), "like", true);
  vi.advanceTimersByTime(2000);
  expect(clipTaste(null)).toBeNull();
  expect(sent).not.toHaveBeenCalled();
});

it("doesn't bring back what another tab erased", () => {
  noteTap(clip("one", 1), "like", true);
  vi.advanceTimersByTime(2000);
  noteTap(clip("two", 1), "like", true);
  localStorage.removeItem("paper-clip-taste:1");
  window.dispatchEvent(new StorageEvent("storage", { key: "paper-clip-taste:1", newValue: null }));
  vi.advanceTimersByTime(2000);
  expect(clipTaste(null)).toBeNull();
  expect(localStorage.getItem("paper-clip-taste:1")).toBeNull();
});

it("forgets how clips were watched after 30 days and taps after 90", () => {
  noteWatching(clip("watched", 1), "watch");
  noteTap(clip("liked", 2), "like", true);
  vi.setSystemTime(Date.now() + 31 * DAY_MS);
  expect(clipTaste(null)!.more).toHaveLength(1);
  vi.setSystemTime(Date.now() + 60 * DAY_MS);
  expect(clipTaste(null)).toBeNull();
});

it("asks what clips are about by address alone, and stops where there is nothing to know", async () => {
  const asked = vi.spyOn(client, "apiRequest").mockResolvedValue({ data: { complete: true, posts: [{ post: "https://a.example/late", numbers: meaning(9), about: ["#cats"] }] } } as never);
  const posts = [clip("late"), clip("wordless"), clip("known", 1)];
  noteTap(posts[0]!, "like", true);
  await learnMeanings(posts);
  expect(JSON.parse(String(asked.mock.calls[0]![1]!.body))).toEqual({ posts: ["https://a.example/late", "https://a.example/wordless"] });
  expect(tasteOfClip(posts[0]!)?.about).toEqual(["#cats"]);
  // What was liked before that was known counts with it now.
  expect(clipTaste(null)!.more).toHaveLength(1);
  await learnMeanings(posts);
  expect(asked).toHaveBeenCalledTimes(1);
});

it("brings what people who like the same videos like sooner, and tells nobody what was liked", () => {
  const sent = vi.spyOn(client, "apiRequest");
  const near: [string, number][] = [["https://a.example/liked", 0.12]];
  const posts = [...["a", "b", "c", "d", "e"].map((id) => clip(id)), clip("shared", null, { near }), clip("other", null, { near: [["https://a.example/unknown", 0.9]] })];
  expect(order(posts)).toEqual(["a", "b", "c", "d", "e", "shared", "other"]);
  noteWatching(clip("liked"), "skip");
  expect(order(posts)[0]).toBe("a");
  noteTap(clip("liked"), "like", true);
  expect(order(posts)[0]).toBe("shared");
  expect(order(posts).at(-1)).toBe("other");
  // The other way round: the liked one knew it, and this one came without.
  noteTap(clip("liked", null, { near: [["https://a.example/e", 0.12]] }), "like", true);
  expect(order(posts).slice(0, 2).sort()).toEqual(["e", "shared"]);
  expect(sent).not.toHaveBeenCalled();
});
