import { expect, it } from "vitest";
import { followedSharers, linkPath, linkSiteOf, samePage, siteVoices } from "./linkConversation";
import type { Post } from "./types";

const by = (name: string, followed = true) => ({ post: { author: { name, id: name } } as Post, followed, fromSite: false });

it("names the people you follow who shared a page", () => {
  expect(followedSharers([by("Zed", false)])).toBeNull();
  expect(followedSharers([by("Ana"), by("Zed", false)])).toBe("Ana, who you follow, shared this");
  expect(followedSharers([by("Ana"), by("Ben")])).toBe("Ana and Ben, who you follow, shared this");
  expect(followedSharers([by("Ana"), by("Ben"), by("Cy")])).toBe("Ana, Ben and 1 other you follow shared this");
  expect(followedSharers([by("Ana"), by("Ben"), by("Cy"), by("Di")])).toBe("Ana, Ben and 2 others you follow shared this");
});

it("keeps a page's whole address in the link to it, and knows it however it is written", () => {
  expect(new URLSearchParams(linkPath("https://a.example/x?p=1&q=2#top").slice("/link/?".length)).get("url")).toBe("https://a.example/x?p=1&q=2#top");
  expect(samePage("https://www.a.example/x/", "https://a.example/x")).toBe(true);
  expect(samePage("https://a.example/?p=1", "https://a.example/?p=2")).toBe(false);
  expect(samePage("nonsense", "https://a.example/")).toBe(false);
});

it("shows a site's account and packs only when they are whole", () => {
  const account = { id: "did:plc:a", ids: ["did:plc:a"], name: "The Example", handle: "@news.example" };
  const pack = { uri: "at://did:plc:a/app.bsky.graph.starterpack/1", name: "Newsroom", description: "Us" };
  expect(linkSiteOf(null)).toBeNull();
  expect(linkSiteOf({ account: { id: "did:plc:a" } })).toBeNull();
  expect(linkSiteOf({ account, packs: [pack, null, { uri: "javascript:alert(1)", name: "x" }, { uri: pack.uri }] })).toMatchObject({ account: { name: "The Example" }, packs: [pack] });
});

it("says who from the site is in the conversation, but not the site itself", () => {
  const site = linkSiteOf({ account: { id: "Site", ids: ["Site"], name: "The Example" }, packs: [] });
  const from = (name: string) => ({ ...by(name, false), fromSite: true });
  expect(siteVoices([from("Site"), by("Zed", false)], site)).toBeNull();
  expect(siteVoices([from("Ana")], null)).toBeNull();
  expect(siteVoices([from("Ana")], site)).toBe("With Ana from The Example");
  expect(siteVoices([from("Ana"), from("Site"), from("Ben")], site)).toBe("With Ana and Ben from The Example");
  expect(siteVoices([from("Ana"), from("Ben"), from("Cy")], site)).toBe("With Ana and 2 others from The Example");
});
