import { describe, expect, it } from "vitest";
import { firstLink, mentionOf, tagOf, textRuns } from "./textLinks";

const links = (text: string, given?: Parameters<typeof textRuns>[1]) => textRuns(text, given).filter((run) => run.link).map((run) => [run.text, run.link!.type, run.link!.value]);

describe("textRuns", () => {
  it("finds hashtags and addresses, and gives back the whole text", () => {
    const text = "Klaus! #christmas (#été), https://a.example/x_(y). #2026 a#b https://b.example/?q=#c";
    expect(links(text)).toEqual([
      ["#christmas", "tag", "christmas"], ["#été", "tag", "été"],
      ["https://a.example/x_(y)", "link", "https://a.example/x_(y)"], ["https://b.example/?q=#c", "link", "https://b.example/?q=#c"],
    ]);
    expect(textRuns(text).map((run) => run.text).join("")).toBe(text);
  });

  it("keeps the links the network gave, and adds only what they leave out", () => {
    expect(links("See a.example/lo… #art #sea", [
      { start: 4, end: 17, type: "link", value: "https://a.example/long" }, { start: 18, end: 22, type: "tag", value: "art" }, { start: 90, end: 99, type: "tag", value: "far" },
    ])).toEqual([["a.example/lo…", "link", "https://a.example/long"], ["#art", "tag", "art"], ["#sea", "tag", "sea"]]);
  });

  it("makes no link of a bad address or a lone sign", () => {
    expect(links("# ## javascript:alert(1) http://")).toEqual([]);
  });
});

it("reads a hashtag only from text that is one", () => {
  expect([tagOf("#Art"), tagOf(" ＃art "), tagOf("art"), tagOf("#a b"), tagOf("#12")]).toEqual(["Art", "art", null, null, null]);
});

it("finds the page a plain text links to, past its hashtags", () => {
  expect(firstLink("#art https://a.example.", undefined)).toBe("https://a.example");
  expect(firstLink("#art", undefined)).toBeUndefined();
});

describe("mentionOf", () => {
  it("reads whose profile a mention opens", () => {
    expect(mentionOf("@forestfern", "https://mastodon.world/@forestfern")).toBe("@forestfern@mastodon.world");
    expect(mentionOf("@Ada", "https://www.s.example/users/ada")).toBe("@Ada@s.example");
    expect(mentionOf("@ada@s.example", "https://social.s.example/@ada")).toBe("@ada@s.example");
    expect(mentionOf("@ada.bsky.social", "https://bsky.app/profile/ada.bsky.social")).toBe("ada.bsky.social");
    expect(mentionOf("@ada.bsky.social", "https://bsky.brid.gy/ap/did:plc:abc")).toBe("https://bsky.brid.gy/ap/did:plc:abc");
  });
  it("leaves other links alone", () => {
    expect(mentionOf("a page", "https://s.example/@ada")).toBeNull();
    expect(mentionOf("@ada", "https://s.example/notes/9f3")).toBeNull();
    expect(mentionOf("@ada", "javascript:alert(1)")).toBeNull();
    expect(mentionOf("@ada", "https://s.example/%E0%A4%A")).toBeNull();
  });
});

it("finds a full address in plain text, but not an email", () => {
  expect(links("Hi @ada@s.example, mail ada@s.example")).toEqual([["@ada@s.example", "mention", "@ada@s.example"]]);
});

it("links a bio's hashtags, one to a line or in a row", () => {
  expect(links("I write #snac.\n#Linux #C, #OpenBSD\nhttps://a.example/me")).toEqual([
    ["#snac", "tag", "snac"], ["#Linux", "tag", "Linux"], ["#C", "tag", "C"], ["#OpenBSD", "tag", "OpenBSD"], ["https://a.example/me", "link", "https://a.example/me"],
  ]);
});
