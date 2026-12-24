import { expect, it } from "vitest";
import { toPost, toReply } from "./feed";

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
