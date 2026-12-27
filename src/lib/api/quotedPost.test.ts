import { expect, it } from "vitest";
import { actorImageAlt, withImageAlt } from "./profile";
import { toPost, toReply } from "./feed";

const uri = "https://a.example/notes/1";
const quoted = { source: "activitypods", objectUri: "https://b.example/notes/2", content: "First", authorName: "Bo", authorWebId: "https://b.example/users/bo", contentSafety: { sensitive: true, contentWarning: "Spiders" }, moderation: { action: "none", reasons: [] }, media: [{ type: "image", url: "https://m.example/2.jpg", alt: "A web" }] };
const post = (extra: object) => toPost({ source: "activitypods", objectUri: uri, authorId: null, content: "Look https://b.example/notes/2", authorName: "Ana", authorWebId: "https://a.example/users/ana", ...extra })!;

it("shows the quoted post with its own warning and media, one level deep", () => {
  const shown = post({ quoted: { uri: quoted.objectUri, post: { ...quoted, quoted: { uri: "https://c.example/3", post: quoted } } } });
  expect(shown.quoted?.post).toMatchObject({ text: "First", cw: "Spiders", images: [{ src: "https://m.example/2.jpg", alt: "A web" }] });
  expect(shown.quoted?.post?.quoted).toBeUndefined();
  expect(shown.cw).toBeUndefined();
  // Its address in the words gets no link preview beside it.
  expect(shown.previewUrl).toBeUndefined();
  expect(toReply(shown).quoted).toBe(shown.quoted);
});

it("says a quote can't be shown, and keeps the preview of its address then", () => {
  const shown = post({ quoted: { uri: quoted.objectUri, post: null } });
  expect(shown.quoted).toEqual({ uri: quoted.objectUri, post: null });
  expect(shown.previewUrl).toBe("https://b.example/notes/2");
  for (const wrong of [undefined, null, "x", { post: quoted }]) expect(post({ quoted: wrong }).quoted).toBeUndefined();
});

it("a video another server made from a GIF loops, and a real GIF is marked as one", () => {
  const media = (entry: object) => post({ media: [entry] });
  expect(media({ type: "video", url: "https://m.example/v", presentation: "gif", alt: "A wave" })).toMatchObject({ kind: "gif", video: { loop: true, alt: "A wave" } });
  expect(media({ type: "video", url: "https://m.example/v" }).video?.loop).toBeUndefined();
  expect(media({ type: "gif", url: "https://m.example/media/proxy/x/y", poster: "https://m.example/s" })).toMatchObject({ kind: "gif", images: [{ gif: true, still: "https://m.example/s" }] });
});

it("reads and changes how a profile picture is described, and nothing else about it", () => {
  const icon = { type: "Image", mediaType: "image/png", url: "https://a.example/me.png", summary: "Me" };
  expect(actorImageAlt(icon)).toBe("Me");
  expect(actorImageAlt("https://a.example/me.png")).toBe("");
  expect(withImageAlt(icon, " Ana, smiling ")).toEqual({ type: "Image", mediaType: "image/png", url: "https://a.example/me.png", name: "Ana, smiling" });
  expect(withImageAlt("https://a.example/me.png", "Ana")).toEqual({ type: "Image", url: "https://a.example/me.png", name: "Ana" });
  expect(withImageAlt({ ...icon, name: "Me" }, "")).toEqual({ type: "Image", mediaType: "image/png", url: "https://a.example/me.png" });
  expect(withImageAlt(undefined, "x")).toBeUndefined();
});
