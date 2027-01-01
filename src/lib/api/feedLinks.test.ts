import { describe, expect, it } from "vitest";
import { previewCardOf } from "./linkPreview";
import { toPost, toReply } from "./feed";

const BRIDGED = "https://bsky.brid.gy/ap/did:plc:mok27ketgdszo7xbmhlqwncv";
const item = (over = {}) => toPost({ source: "activitypub", objectUri: "https://a.example/1", content: "Hi", authorName: "Demilente", authorWebId: BRIDGED, ...over })!;

describe("handles", () => {
  it("are the account's own, for authors and reposters", () => {
    const handle = "@demilente.bsky.social@bsky.brid.gy";
    const post = item({ authorHandle: handle, repostGroup: { count: 1, actors: [{ actorId: BRIDGED, displayName: "Demilente", handle }] } });
    expect(post.author).toMatchObject({ name: "Demilente", handle });
    expect(post.repostBy?.handle).toBe(handle);
  });
  it("stand under the name the author chose, on both networks", () => {
    const ada = { authorDisplayName: "Ada :verified:", authorHandle: "@ada.example" };
    expect(item({ ...ada, source: "atproto", authorName: "ada.example", authorWebId: "did:plc:a" }).author).toMatchObject({ name: "Ada", handle: "@ada.example" });
    expect(item({ ...ada, authorName: "ada@s.example", authorHandle: "@ada@s.example" }).author).toMatchObject({ name: "Ada", handle: "@ada@s.example" });
    expect(item({ ...ada, authorDisplayName: null, source: "atproto", authorName: "ada.example", authorWebId: "did:plc:a" }).author.name).toBe("ada.example");
  });
  it("never show a DID as a username when the account's own isn't known", () => {
    expect(item().author.handle).toBe("bsky.brid.gy");
    expect(item({ authorHandle: "@did:plc:x@bsky.brid.gy" }).author.handle).toBe("bsky.brid.gy");
    expect(item({ authorWebId: "https://s.example/users/ada" }).author.handle).toBe("@ada@s.example");
  });
});

describe("links", () => {
  it("shows the preview a Bluesky post carries", () => {
    const post = item({ source: "atproto", atUri: "at://a/1", linkCard: { url: "https://www.a.example/x", title: "X", image: "javascript:1" } });
    expect(post).toMatchObject({ kind: "link", linkCard: { url: "https://www.a.example/x", domain: "a.example", title: "X" } });
    expect(post.linkCard?.image).toBeUndefined();
    // Read for the page's authors only.
    expect(post.previewUrl).toBe("https://www.a.example/x");
  });
  it("moves the text's links by the space taken off its start", () => {
    const post = item({ source: "atproto", atUri: "at://a/1", content: "  #art", textLinks: [{ start: 2, end: 6, type: "tag", value: "art" }, { start: 0, end: 2, type: "tag", value: "x" }, { start: 2, end: 6, type: "link", value: "javascript:1" }] });
    expect(post.live?.textLinks).toEqual([{ start: 0, end: 4, type: "tag", value: "art" }]);
  });
  it("asks for a preview only of a post without media, a warning or a sensitive mark", () => {
    const content = "https://youtu.be/x";
    expect(item({ content }).previewUrl).toBe(content);
    expect(toReply(item({ content })).previewUrl).toBe(content);
    expect(item({ content, media: [{ type: "image", url: "https://a.example/1.png" }] }).previewUrl).toBeUndefined();
    expect(item({ content, summary: "Spoilers" }).previewUrl).toBeUndefined();
    expect(item({ content, contentSafety: { sensitive: true }, moderation: { action: "none", reasons: [] } }).previewUrl).toBeUndefined();
    expect(item({ content, moderation: { action: "cover", reasons: [] } }).previewUrl).toBeUndefined();
  });
});

it("makes no card that says no more than the link does", () => {
  expect(previewCardOf("https://www.a.example/x", { title: "www.a.example" })).toBeNull();
  expect(previewCardOf("https://www.a.example/x", { title: "X", image: "http://a.example/i.png" })).toMatchObject({ domain: "a.example", title: "X", image: undefined });
});
