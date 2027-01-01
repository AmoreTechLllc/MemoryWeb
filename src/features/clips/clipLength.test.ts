import { expect, it, vi } from "vitest";
import { fetchClipsPage, LIVE_FEED_TABS, toPost, type ClipSource } from "../../lib/api/feed";
import type { Post } from "../../lib/api/types";
import { fitsClips, noteLength } from "./clipLength";

const feed: ClipSource = LIVE_FEED_TABS[0]!;
const hashtag: ClipSource = { ...feed, tag: "tide", words: "tide" };
const clip = (id: string, over: Partial<Post> = {}) => ({ id, video: { src: `https://a.example/${id}.mp4` }, ...over }) as Post;

it("leaves out a video that proves longer than 3 minutes, unless it is popular or looked up", () => {
  expect(noteLength("https://a.example/short.mp4", 180.4)).toBe(false);
  expect(noteLength("https://a.example/unknown.mp4", NaN)).toBe(false);
  expect(noteLength("https://a.example/long.mp4", 240)).toBe(true);
  expect(noteLength("https://a.example/live.mp4", Infinity)).toBe(true);
  expect(["short", "unknown", "long", "live"].filter((id) => fitsClips(feed, clip(id)))).toEqual(["short", "unknown"]);
  expect(fitsClips(feed, clip("long", { popularVideo: true }))).toBe(true);
  expect(fitsClips(hashtag, clip("long"))).toBe(true);
});

it("knows a popular video by Memory's mark", () => {
  const item = { source: "activitypub", objectUri: "https://a.example/1", content: "Hi" };
  expect(toPost({ ...item, popularVideo: true })?.popularVideo).toBe(true);
  expect(toPost(item)?.popularVideo).toBeUndefined();
});

it("asks Memory for videos only, and for a hashtag's when one was looked up", async () => {
  const asked: URLSearchParams[] = [];
  vi.stubGlobal("fetch", vi.fn(async (request: Request | string) => {
    asked.push(new URL(typeof request === "string" ? request : request.url, "https://paper.example").searchParams);
    return Response.json({ items: [], nextCursor: null, hasMore: false });
  }));
  try {
    await fetchClipsPage(LIVE_FEED_TABS.find(({ id }) => id === "bluesky")!);
    await fetchClipsPage(hashtag, "next");
  } finally {
    vi.unstubAllGlobals();
  }
  expect(Object.fromEntries(asked[0]!)).toMatchObject({ clips: "true", source: "atproto", mode: "chronological", cursor: "start" });
  expect(Object.fromEntries(asked[1]!)).toMatchObject({ clips: "true", hashtag: "tide", words: "tide", context: "search", cursor: "next" });
});
