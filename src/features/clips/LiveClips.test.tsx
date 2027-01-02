// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as client from "../../lib/api/client";
import { toPost } from "../../lib/api/feed";
import type { Post } from "../../lib/api/types";
import { forgetMediaChecks } from "../../lib/mediaChecks";
import LiveClips from "./LiveClips";

const clip = (name: string) => toPost({
  objectUri: `https://a.example/${name}`, content: `Clip ${name}`, source: "activitypods", sourceProtocol: "activitypub", authorName: "Ada", authorWebId: "https://a.example/ada", createdAt: "2026-12-27T00:00:00Z",
  media: [{ type: "video", url: `https://media.example/media/proxy/${name}`, unchecked: true }],
  moderation: { action: "none", reasons: [] }, contentSafety: { sensitive: false, contentWarning: null, selfLabels: [] },
})!;
let posts: Post[] = [];
vi.mock("./useClipFeed", () => ({ useClipFeed: () => ({ posts, status: "ready", hasMore: false, more: () => {}, again: () => {} }) }));

// The test browser can't play anything.
vi.mock("../../components/VideoPlayer", () => ({ default: () => <video/> }));

let root: Root | undefined;
const asked: string[][] = [];
let state = "waiting";

beforeEach(() => {
  asked.length = 0;
  state = "waiting";
  forgetMediaChecks();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // As browsers do it: Clips lies over its page (`position: fixed`), so nothing in it is ever seen inside that page.
  vi.stubGlobal("IntersectionObserver", class {
    private tell: () => void;
    constructor(seen: (entries: object[]) => void, options?: { root?: Element | null }) { this.tell = () => seen([{ isIntersecting: !options?.root }]); }
    observe() { this.tell(); }
    unobserve() {}
    disconnect() {}
  });
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(client, "apiRequest").mockImplementation(async (path, init) => {
    if (path !== "at/media-checks") throw new Error("not asked here");
    const { uris } = JSON.parse(String(init?.body)) as { uris: string[] };
    asked.push(uris);
    // Memory waits for the file this long before it says that it is still on its way.
    await new Promise((resolve) => setTimeout(resolve, 7_000));
    return { checks: uris.map((uri) => ({ uri, state, found: null })) } as never;
  });
});
afterEach(async () => {
  await act(async () => root?.unmount());
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("goes on asking about the clip on screen after a swipe, and plays it once it was looked into", async () => {
  posts = ["1", "2", "3", "4", "5"].map(clip);
  const place = document.body.appendChild(document.createElement("div"));
  place.className = "page-content";
  root = createRoot(place);
  await act(async () => root!.render(<I18nProvider i18n={i18n}><LiveClips accountId={1}/></I18nProvider>));
  await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
  expect(asked.flat()).toContain("https://a.example/1");

  await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" })); });
  expect(place.textContent).toContain("Clip 2");
  expect(place.querySelector("video")).toBeNull();
  asked.length = 0;
  await act(async () => { await vi.advanceTimersByTimeAsync(7_000); });
  expect(asked.flat()).toContain("https://a.example/2");
  expect(asked.flat()).not.toContain("https://a.example/1");

  state = "ready";
  await act(async () => { await vi.advanceTimersByTimeAsync(7_000); });
  expect(place.querySelector("video")).not.toBeNull();
});
