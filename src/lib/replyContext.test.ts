// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { toPost } from "./api/feed";
import { foldedNames, lineOf, wordsOf } from "./replyContext";

const link = (name: string, host = "a.example") => ({ text: `@${name}`, href: `https://${host}/@${name}` });
const html = (...people: ReturnType<typeof link>[]) => people.map(({ text, href }) => `<span class="h-card"><a href="${href}" class="u-url mention">${text}</a></span>`).join(" ");
const replyTo = { uri: "https://a.example/1", authorId: "https://a.example/users/ada", authorName: "Ada", authorHandle: "@ada@a.example", mentions: [link("bo", "b.example")] };
const reply = (content: string, more: object = {}) => toPost({
  type: "post", source: "activitypods", objectUri: "https://c.example/2", authorWebId: "https://c.example/users/cy", authorName: "Cy",
  replyParentUri: replyTo.uri, content, replyTo, ...more,
})!;

describe("a reply on its own", () => {
  it("names whom it answers and leaves out the names the conversation brought", () => {
    const post = reply(`<p>${html(link("ada"), link("bo", "b.example"), link("dee"))} hello <a href="https://x.example/">x</a></p>`);
    expect(post.live?.replyTo).toEqual({ name: "Ada", id: "https://a.example/users/ada" });
    expect(wordsOf(post).text).toBe("@dee hello x");
    expect(wordsOf(post).textLinks?.map(({ start, value }) => [start, value])).toEqual([[0, "@dee@a.example"], [11, "https://x.example/"]]);
    expect(lineOf(post)).toBe("Reply to Ada: @dee hello x");
    // Filters, search and edits still read every word.
    expect(post.text).toBe("@ada @bo @dee hello x");
  });

  it("keeps the names when the post above isn't known", () => {
    const post = reply(`<p>${html(link("ada"))} hello</p>`, { replyTo: undefined });
    expect(post.live?.replyTo).toBeUndefined();
    expect(post.live?.parentUri).toBe(replyTo.uri);
    expect(wordsOf(post).text).toBe("@ada hello");
    expect(lineOf(post)).toBe("@ada hello");
  });

  it("takes no answer from a post that isn't a reply", () => {
    const post = reply(`<p>${html(link("ada"))} hello</p>`, { replyParentUri: null });
    expect(post.live?.replyTo).toBeUndefined();
    expect(wordsOf(post).text).toBe("@ada hello");
  });

  it("names the author of a Bluesky post by their handle and leaves the words alone", () => {
    const post = toPost({ type: "post", source: "atproto", atUri: "at://did:plc:c/app.bsky.feed.post/2", authorWebId: "did:plc:c", authorName: "cy.example", replyParentUri: "at://did:plc:a/app.bsky.feed.post/1", content: "@ada.example hi", replyTo: { uri: "at://did:plc:a/app.bsky.feed.post/1", authorId: "did:plc:a", authorName: "ada.example", authorHandle: null, mentions: [] } })!;
    expect(post.live?.replyTo).toEqual({ name: "ada.example", id: "did:plc:a" });
    expect(wordsOf(post).text).toBe("@ada.example hi");
  });
});

describe("a reply in Activity", () => {
  const place = { mentions: [link("ada"), link("dee"), link("bo", "b.example")], replyTo };

  it("leaves out only the accounts the conversation brought", () => {
    expect(foldedNames("@ada @dee @bo yes", place)).toBe("@dee yes");
    // The same short name on another server is someone else.
    expect(foldedNames("@ada yes", { mentions: [link("ada", "z.example")], replyTo })).toBe("@ada yes");
  });

  it("keeps the text when it can't tell, or when it is only names", () => {
    expect(foldedNames("@ada yes", undefined)).toBe("@ada yes");
    expect(foldedNames("@ada yes", { mentions: [link("ada")], replyTo: null })).toBe("@ada yes");
    expect(foldedNames("@ada, yes", place)).toBe("@ada, yes");
    expect(foldedNames("@ada @bo", { mentions: [link("ada"), link("bo", "b.example")], replyTo })).toBe("@ada @bo");
  });
});
