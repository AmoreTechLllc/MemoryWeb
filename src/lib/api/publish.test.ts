import { expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("./client", () => ({ apiRequest: (...args: unknown[]) => apiRequest(...args), MODERATION_CHANGED_EVENT: "x" }));
vi.stubGlobal("window", new EventTarget());

it("drops a post's earlier words and link card after an edit", async () => {
  const { fetchThreadPage, rememberedPost, rereadPost } = await import("./feed");
  const uri = "https://pod.example/me/data/1";
  const row = (content: string, extra: object = {}) => ({ id: 1, objectUri: uri, source: "activitypods", postType: "note", content, createdAt: "2026-12-26T05:00:00Z", authorHandle: "@me@pod.example", authorName: "Me", ...extra });
  apiRequest.mockResolvedValueOnce({ root: null, items: [row("Old words", { linkCard: { url: "https://a.example/x", title: "Old card" } })], replyCount: 1 });
  await fetchThreadPage("https://pod.example/me/data/parent");
  expect(rememberedPost(uri)?.text).toBe("Old words");
  apiRequest.mockResolvedValueOnce({ root: row("New words"), items: [], replyCount: 0 });
  const post = await rereadPost(uri);
  expect([post?.text, post?.linkCard, rememberedPost(uri)?.text]).toEqual(["New words", undefined, "New words"]);
  apiRequest.mockRejectedValueOnce(new Error("down"));
  expect(await rereadPost(uri)).toBeUndefined();
  expect(rememberedPost(uri)).toBeUndefined();
});
