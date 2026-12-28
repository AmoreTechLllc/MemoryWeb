// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { expect, it, vi } from "vitest";
import { toPost } from "../lib/api/feed";

const kept = vi.hoisted(() => ({ value: null as unknown, error: null as string | null }));
vi.mock("../lib/useKept", () => ({ useKept: () => ({ ...kept, retry: () => undefined }) }));
const { default: SharedFeed } = await import("./SharedFeed");
const { toFeed } = await import("../lib/api/feeds");

const uri = "at://did:plc:maker/app.bsky.feed.generator/birds";
const item = { atUri: "at://did:plc:a/app.bsky.feed.post/1", source: "atproto", content: "Try https://bsky.app/x", authorName: "Ada", authorId: "did:plc:a", createdAt: "2026-12-27T00:00:00Z" };
const show = () => renderToStaticMarkup(<I18nProvider i18n={i18n}><SharedFeed uri={uri} /></I18nProvider>);

it("a post carries the feed it shares, and only a feed's address counts", () => {
  expect(toPost({ ...item, sharedFeedUri: uri })).toMatchObject({ sharedFeedUri: uri, previewUrl: undefined });
  expect(toPost({ ...item, sharedFeedUri: "https://evil.example" })?.sharedFeedUri).toBeUndefined();
  expect(toPost(item)?.sharedFeedUri).toBeUndefined();
});

it("shows the feed with who made it, and says so when it is gone or didn't load", () => {
  expect(show()).toContain("Loading the feed");
  kept.value = [];
  expect(show()).toContain("isn’t available");
  kept.value = [toFeed({ uri, name: "Porch Birds", likes: 12, description: "Seen this week", creator: { did: "did:plc:maker", handle: "maker.example", name: "Mia" } })];
  const html = show();
  for (const words of ["Porch Birds", "Mia", "Seen this week", "12 likes"]) expect(html).toContain(words);
  expect(html.replace(/<[^>]+>/g, "")).toContain("@maker.example");
  Object.assign(kept, { value: null, error: "x" });
  expect(show()).toContain("Try again");
});
