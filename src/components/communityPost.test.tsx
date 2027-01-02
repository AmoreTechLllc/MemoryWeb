// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { toPost } from "../lib/api/feed";
import { isInCommunity } from "../lib/community";
import { webAddress } from "../lib/share";
import { takeFiles } from "../features/composer/attachments";
import PostCard from "./PostCard";

const item = (kind: string, web: string) => ({ atUri: `at://did:plc:ines/${kind}/1`, source: "atproto", content: "Game seven tonight", authorId: "did:plc:ines", authorName: "Ines", createdAt: new Date().toISOString(), canonicalUrl: web });
const page = "https://coves.social/c/did:plc:nba/post/did:plc:ines/1";

it("has a community's post liked and answered here, and offers no repost that would go nowhere", async () => {
  const place = document.body.appendChild(document.createElement("div"));
  const root = createRoot(place);
  const show = (post: object) => act(async () => root.render(<I18nProvider i18n={i18n}><PostCard post={toPost(post)!} onOpen={() => {}}/></I18nProvider>));
  const named = () => [...place.querySelectorAll("button")].map((one) => one.getAttribute("aria-label") ?? "");
  await show(item("social.coves.community.postv2", page));
  expect(named()).toEqual(expect.arrayContaining(["Like", "Reply", "Bookmark"]));
  expect(named().filter((name) => /repost/i.test(name))).toEqual([]);
  expect(place.querySelector(`a[href="${page}"]`)).toBeNull();
  await show(item("app.bsky.feed.post", "https://bsky.app/profile/ines/post/1"));
  expect(named().some((name) => /repost/i.test(name))).toBe(true);
  await act(async () => root.unmount());
});

it("knows a community's posts and comments, and where one is on the web", () => {
  expect(toPost(item("social.coves.community.postv2", page))!.live!.page).toBe(page);
  expect(toPost(item("app.bsky.feed.post", "https://example.org/"))!.live!.page).toBeUndefined();
  expect([...["postv2", "comment"].map((kind) => `at://did:plc:ines/social.coves.community.${kind}/1`), "at://did:plc:ines/app.bsky.feed.post/1", "https://a.example/1", undefined].map(isInCommunity)).toEqual([true, true, false, false, false]);
});

it("takes only still pictures for a comment, and as many as it holds", () => {
  const file = (name: string, type: string) => ({ name, type, size: 9 });
  const { taken, problem } = takeFiles([file("a.mp4", "video/mp4"), file("b.gif", "image/gif"), ...[1, 2, 3].map((n) => file(`${n}.png`, "image/png"))], ["picture"], 3);
  expect(taken.map(({ file: { name } }) => name)).toEqual(["1.png", "2.png"]);
  expect(problem).toBe("Comments in this community can only have pictures");
});

it("shares a list by its page on the web", () => {
  expect(webAddress("at://did:plc:ann/app.bsky.graph.list/9")).toBe("https://bsky.app/profile/did:plc:ann/lists/9");
  expect(webAddress("at://did:plc:ann/app.bsky.feed.generator/9")).toBe("https://bsky.app/profile/did:plc:ann/feed/9");
});
