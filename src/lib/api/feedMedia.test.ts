import { expect, it } from "vitest";
import { coveredKind } from "../warningCover";
import { rememberedPost, sessionGeneration, toPost, toPosts, toReply } from "./feed";

const item = (media: unknown[], over = {}) => toPost({
  source: "activitypub", objectUri: "https://a.example/1", content: "Hi", media,
  contentSafety: { sensitive: true, contentWarning: null, selfLabels: [] },
  moderation: { action: "blur-media", reasons: [{ kind: "sensitive", action: "blur-media" }] }, ...over,
})!;

it("keeps an audio attachment and its sensitive mark", () => {
  const post = item([{ type: "audio", url: "https://a.example/1.mp3", alt: "Tide" }]);
  expect(post).toMatchObject({ kind: "audio", audio: { src: "https://a.example/1.mp3", alt: "Tide" }, sensitive: true, sensitiveVeiled: true });
  expect(toReply(post)).toMatchObject({ audio: { src: "https://a.example/1.mp3" }, sensitive: true });
});

it("never makes a player from an address that isn't http(s)", () => {
  expect(item([{ type: "audio", url: "javascript:alert(1)" }]).audio).toBeUndefined();
});

it("tells a reply's video or GIF from a photo", () => {
  expect(toReply(item([{ type: "video", url: "https://a.example/1.mp4", poster: "https://a.example/1.png" }])).mediaKind).toBe("video");
  expect(toReply(item([{ type: "image", url: "https://a.example/1.png" }])).mediaKind).toBe("photo");
});

it("plays a video, with or without a still image", () => {
  const withStill = item([{ type: "video", url: "https://a.example/1.mp4", poster: "https://a.example/1.png", alt: "Tide", width: 1080, height: 1920 }]);
  expect(withStill).toMatchObject({ kind: "video", video: { src: "https://a.example/1.mp4", poster: "https://a.example/1.png", alt: "Tide" }, images: [{ src: "https://a.example/1.png" }], alt: "Tide", ratio: "1080 / 1350" });
  const bare = item([{ type: "video", url: "https://a.example/1.mp4" }]);
  expect(bare).toMatchObject({ kind: "video", video: { src: "https://a.example/1.mp4" }, sensitive: true });
  expect(bare.images).toBeUndefined();
  expect(toReply(bare)).toMatchObject({ mediaKind: "video", video: { src: "https://a.example/1.mp4" } });
  expect(coveredKind(bare)).toBe("video");
});

it("loops a GIF kept as a video, and moves one kept as a picture", () => {
  expect(item([{ type: "gif", url: "https://a.example/1.mp4", poster: "https://a.example/1.png" }])).toMatchObject({ kind: "gif", video: { loop: true } });
  const picture = item([{ type: "gif", url: "https://a.example/1.gif", poster: "https://a.example/1.png" }]);
  expect(picture).toMatchObject({ kind: "gif", images: [{ src: "https://a.example/1.gif", still: "https://a.example/1.png" }] });
  expect(picture.video).toBeUndefined();
});

it("keeps photos and a video of one post apart, and never plays an address that isn't http(s)", () => {
  const both = item([{ type: "image", url: "https://a.example/1.png" }, { type: "video", url: "https://a.example/1.mp4", poster: "https://a.example/p.png" }]);
  expect(both).toMatchObject({ kind: "photo", images: [{ src: "https://a.example/1.png" }], video: { src: "https://a.example/1.mp4" } });
  expect(item([{ type: "video", url: "javascript:alert(1)", poster: "https://a.example/p.png" }]).video).toBeUndefined();
});

it("says which followed hashtag a For You post is there for, but not where the post is opened from it", () => {
  const post = item([], { objectUri: "https://a.example/via", viaHashtag: "vinyl" });
  expect(post.viaTag).toBe("vinyl");
  expect(item([]).viaTag).toBeUndefined();
  toPosts([{ source: "activitypub", objectUri: "https://a.example/via", content: "Hi", viaHashtag: "vinyl" }], sessionGeneration());
  expect(rememberedPost("https://a.example/via")).toMatchObject({ text: "Hi", viaTag: undefined });
});

it("carries captions of a video or a sound, only by Memory's own path", () => {
  const captions = [{ language: "en", url: "/media/captions/abc_-.def", automatic: true }, { language: "fr", url: "https://tube.example/fr.vtt" }, { url: "/media/captions/x.y" }];
  const kept = [{ language: "en", url: "/media/captions/abc_-.def", automatic: true }];
  expect(item([{ type: "video", url: "https://a.example/1.mp4", captions }]).video?.captions).toEqual(kept);
  expect(item([{ type: "audio", url: "https://a.example/1.mp3", captions }]).audio?.captions).toEqual(kept);
  expect(item([{ type: "video", url: "https://a.example/1.mp4", captions: "x" }]).video).not.toHaveProperty("captions");
});

it("opens the files of a post that isn't public where Memory gives them, and no other path", () => {
  const path = "/media/private/7f9c2ba4-e88f-4d3c-9a41-0c5f6b1d2e3f.20001.abcDEF_-";
  const { slides } = item([{ type: "image", url: path }, { type: "video", url: path }, { type: "audio", url: path }]);
  expect(slides?.map((slide) => (slide.video ?? slide.image ?? slide.audio).src.endsWith(`/v1${path}`))).toEqual([true, true, true]);
  expect(item([{ type: "image", url: "/media/private/../../logout" }]).images).toBeUndefined();
  expect(item([{ type: "image", url: "/v1/posts" }]).images).toBeUndefined();
});
