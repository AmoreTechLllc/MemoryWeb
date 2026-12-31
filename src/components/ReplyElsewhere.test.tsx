// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { toPost } from "../lib/api/feed";
import { webAddress } from "../lib/share";
import PostCard from "./PostCard";

const item = (kind: string, web: string) => ({ atUri: `at://did:plc:ines/${kind}/1`, source: "atproto", content: "Game seven tonight", authorId: "did:plc:ines", authorName: "Ines", createdAt: new Date().toISOString(), canonicalUrl: web });
const page = "https://coves.social/c/did:plc:nba/post/did:plc:ines/1";

it("sends comments on a community's post to where they are kept, and offers no like or repost that would go nowhere", async () => {
  const place = document.body.appendChild(document.createElement("div"));
  const root = createRoot(place);
  const show = (post: object) => act(async () => root.render(<I18nProvider i18n={i18n}><PostCard post={toPost(post)!} onOpen={() => {}}/></I18nProvider>));
  const named = () => [...place.querySelectorAll("button")].map((one) => one.getAttribute("aria-label"));
  await show(item("social.coves.community.postv2", page));
  expect(place.querySelector("a")!.href).toBe(page);
  expect(named()).toContain("Bookmark");
  expect(named().filter((name) => name === "Like" || name === "Reply" || name === "Repost")).toEqual([]);
  await show(item("app.bsky.feed.post", "https://bsky.app/profile/ines/post/1"));
  expect(named()).toEqual(expect.arrayContaining(["Like", "Reply"]));
  await act(async () => root.unmount());
});

it("shares a list by its page on the web", () => {
  expect(webAddress("at://did:plc:ann/app.bsky.graph.list/9")).toBe("https://bsky.app/profile/did:plc:ann/lists/9");
  expect(webAddress("at://did:plc:ann/app.bsky.feed.generator/9")).toBe("https://bsky.app/profile/did:plc:ann/feed/9");
});
