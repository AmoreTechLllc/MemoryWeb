import { describe, expect, it } from "vitest";
import { previewCardOf } from "./linkPreview";
import { creatorTag, isPageAuthor, pageAuthorsOf, siteOf } from "./pageAuthors";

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
