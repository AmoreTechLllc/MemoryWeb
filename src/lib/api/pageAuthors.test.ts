import { describe, expect, it } from "vitest";
import { previewCardOf } from "./linkPreview";
import { toPost } from "./feed";
import { creatorTag, isPageAuthor, pageAuthorsOf, siteOf, wrotePage } from "./pageAuthors";

const ana = { id: "https://s.example/users/ana", ids: ["https://s.example/users/ana", "did:plc:abc"], name: "Ana", handle: "@ana@s.example", avatarUrl: "javascript:1", locked: true, isSelf: false, following: false, requested: true };

describe("page authors", () => {
  it("keeps at most three complete ones, with safe pictures", () => {
    expect(pageAuthorsOf([ana, { id: "x" }, null])).toEqual([{ id: ana.id, ids: ana.ids, name: "Ana", handle: "@ana@s.example", avatar: undefined, locked: true, isSelf: false, following: false, requested: true }]);
    expect(pageAuthorsOf([ana, ana, ana, ana])).toHaveLength(3);
    expect(pageAuthorsOf([])).toBeUndefined();
    expect(pageAuthorsOf("ana")).toBeUndefined();
  });
  it("are enough for a card on their own", () => {
    expect(previewCardOf("https://a.example/x", { title: "a.example", authors: [ana] })?.authors).toHaveLength(1);
  });
  it("are recognised in replies by any of their ids", () => {
    const authors = pageAuthorsOf([ana]);
    expect(isPageAuthor(authors, "did:plc:abc")).toBe(true);
    expect(isPageAuthor(authors, "did:plc:other")).toBe(false);
    expect(isPageAuthor(authors, undefined)).toBe(false);
    expect(isPageAuthor(undefined, "did:plc:abc")).toBe(false);
  });
});

it("reads a site from what was typed or pasted", () => {
  expect(siteOf(" https://www.Example.com/about?x=1 ")).toBe("www.example.com");
  expect(siteOf("example.com")).toBe("example.com");
  for (const bad of ["", "example", "two words.com", "https://user@example.com", "10.0.0.1", "ftp://x.example"]) expect(siteOf(bad)).toBeNull();
});

it("writes the tag a page needs", () => {
  expect(creatorTag('@ana@s.example')).toBe('<meta name="fediverse:creator" content="@ana@s.example">');
});

describe("wrotePage", () => {
  const card = { url: "https://news.example/a", domain: "news.example", title: "A" };
  const author = { id: "https://news.example/users/ana", name: "Ana", handle: "@ana@news.example" };
  it("knows the poster of a page that is the post itself, but not the poster of someone else's page", () => {
    expect(wrotePage({ author, linkCard: { ...card, own: true } }, author.id)).toBe(true);
    expect(wrotePage({ author, linkCard: { ...card, own: true } }, "https://news.example/users/ben")).toBe(false);
    expect(wrotePage({ author, linkCard: card }, author.id)).toBe(false);
    const bob = pageAuthorsOf([{ id: "did:plc:bob", ids: ["did:plc:bob"], name: "Bob", handle: "@bob.bsky.social" }]);
    expect(wrotePage({ author, linkCard: { ...card, authors: bob } }, author.id)).toBe(false);
    expect(wrotePage({ author, linkCard: { ...card, authors: bob } }, "did:plc:bob")).toBe(true);
    expect(wrotePage({ author: { ...author, id: undefined }, linkCard: { ...card, own: true } }, undefined)).toBe(false);
  });
});

it("doesn't take a post's word that a page elsewhere is its poster's article", () => {
  const post = (more: object) => toPost({ content: "Tides", title: "Tides", postType: "article", authorName: "Alice", ...more })?.linkCard;
  expect(post({ atUri: "at://did:plc:alice/site.standard.document/1", canonicalUrl: "https://bob.example/tides" })).toMatchObject({ url: "https://bob.example/tides", own: undefined });
  expect(post({ objectUri: "https://links.example/post/1", canonicalUrl: "https://bob.example/tides" })?.own).toBeUndefined();
  expect(post({ objectUri: "https://pod.example/posts/1", canonicalUrl: "https://pod.example/posts/1/share" })?.own).toBe(true);
});
