import { expect, it, vi } from "vitest";
import { LIVE_FEED_TABS } from "../../lib/api/feed";
import type { Post } from "../../lib/api/types";
import { readClips, readNewClips } from "./useClipFeed";

const post = (id: string, video?: Post["video"]) => ({ id, video }) as Post;
const clip = (id: string) => post(id, { src: `https://a.example/${id}.mp4` });
const signal = new AbortController().signal;

it("reads on until it has enough videos, and leaves GIFs and other posts out", async () => {
  const load = vi.fn()
    .mockResolvedValueOnce({ posts: [post("text"), clip("a"), post("gif", { src: "https://a.example/g.mp4", loop: true })], nextCursor: "2" })
    .mockResolvedValueOnce({ posts: ["b", "c", "d", "e", "f"].map(clip), nextCursor: "3" });
  const result = await readClips(LIVE_FEED_TABS[0]!, "start", signal, load);
  expect(result.found.map(({ id }) => id)).toEqual(["a", "b", "c", "d", "e", "f"]);
  expect(result.cursor).toBe("3");
  expect(load).toHaveBeenCalledTimes(2);
});

it("stops after a few pages without videos, and goes on from there", async () => {
  const load = vi.fn(async (_tab: unknown, cursor?: string) => ({ posts: [post(`t${cursor}`)], nextCursor: `${cursor}+` }));
  const result = await readClips(LIVE_FEED_TABS[0]!, "s", signal, load);
  expect(load).toHaveBeenCalledTimes(5);
  expect(result).toEqual({ found: [], cursor: "s+++++" });
});

it("keeps what it found when a page fails", async () => {
  const load = vi.fn().mockResolvedValueOnce({ posts: [clip("a")], nextCursor: "2" }).mockRejectedValueOnce(new Error("Offline"));
  expect(await readClips(LIVE_FEED_TABS[0]!, "start", signal, load)).toMatchObject({ found: [{ id: "a" }], cursor: "2", error: "Offline" });
});

it("finds the videos that came in since the first page was read, going back until a post it knows", async () => {
  const load = vi.fn()
    .mockResolvedValueOnce({ posts: [clip("n1"), post("t1")], nextCursor: "2" })
    .mockResolvedValueOnce({ posts: [clip("n2"), post("known")], nextCursor: "3" });
  const result = await readNewClips(LIVE_FEED_TABS[0]!, new Set(["known"]), load);
  expect(result.found.map(({ id }) => id)).toEqual(["n1", "n2"]);
  expect([...result.top]).toEqual(["n1", "t1"]);
  expect(load).toHaveBeenCalledTimes(2);
});

it("doesn't go back further than a few pages for new videos", async () => {
  const load = vi.fn(async () => ({ posts: [post("t")], nextCursor: "again" }));
  await readNewClips(LIVE_FEED_TABS[0]!, new Set(["known"]), load);
  expect(load).toHaveBeenCalledTimes(3);
});
