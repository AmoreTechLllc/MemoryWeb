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
  const post = await rereadPost(uri, false);
  expect([post?.text, post?.linkCard, rememberedPost(uri)?.text]).toEqual(["New words", undefined, "New words"]);
  apiRequest.mockRejectedValueOnce(new Error("down"));
  expect(await rereadPost(uri, false)).toBeUndefined();
  expect(rememberedPost(uri)).toBeUndefined();
});

it("takes a sensitive mark off kept media, and puts one on, as the edit said", async () => {
  const { fetchThreadPage, rereadPost } = await import("./feed");
  const uri = "https://pod.example/me/data/2";
  const row = (extra: object = {}) => ({ id: 2, objectUri: uri, source: "activitypods", postType: "note", content: "Pic", createdAt: "2026-12-26T05:00:00Z", authorHandle: "@me@pod.example", ...extra });
  const media = { media: [{ type: "image", url: "https://pod.example/p.jpg" }] };
  const moderation = { action: "blur-media", reasons: [{ kind: "sensitive", action: "warn" }] };
  apiRequest.mockResolvedValueOnce({ root: null, items: [row({ ...media, contentSafety: { sensitive: true }, moderation })], replyCount: 1 });
  await fetchThreadPage("https://pod.example/me/data/parent");
  apiRequest.mockResolvedValue({ root: row(), items: [], replyCount: 0 });
  expect(await rereadPost(uri, false)).toMatchObject({ images: [{ src: "https://pod.example/p.jpg" }], sensitive: undefined, sensitiveVeiled: undefined, moderation: undefined });
  expect(await rereadPost(uri, true)).toMatchObject({ sensitive: true, sensitiveVeiled: true });
});

it("says who may answer in the API's words, and never loosens a choice it doesn't know", async () => {
  const { REPLY_CHOICES, replyLimit } = await import("./publish");
  expect(REPLY_CHOICES.map(replyLimit)).toEqual(["everyone", "following", "mentioned", "nobody"]);
  for (const unknown of ["", "Followers", "constructor"]) expect(replyLimit(unknown)).toBe("nobody");
});
