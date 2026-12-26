import { expect, it } from "vitest";
import { followedSharers, linkPath, samePage } from "./linkConversation";
import type { Post } from "./types";

const by = (name: string, followed = true) => ({ post: { author: { name } } as Post, followed });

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
