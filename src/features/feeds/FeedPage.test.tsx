// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Post } from "../../lib/api/types";

const URI = "at://did:plc:maker/app.bsky.feed.generator/cars";
const api = vi.hoisted(() => ({ asked: [] as URLSearchParams[], answer: (() => undefined) as (body: unknown) => void, fail: (() => undefined) as (why: Error) => void }));
vi.mock("../../lib/api/client", async (original) => ({
  ...(await original<object>()),
  apiRequest: (path: string) => new Promise((resolve, reject) => {
    api.asked.push(new URLSearchParams(path.split("?")[1]));
    api.answer = resolve;
    api.fail = reject;
  }),
}));
vi.mock("../../components/Screen", () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("../../components/PostCard", () => ({ default: ({ post }: { post: Post }) => <article>{post.text}</article> }));
vi.mock("../../components/ui/Icon", () => ({ default: () => null }));
const { feedLoads } = await import("../../lib/api/feeds");
const { forgetKept, loadKept } = await import("../../lib/api/kept");
const { readAsPressed } = await import("../../lib/useFeedPreview");
const { setKnownToFeeds } = await import("../../lib/knownToFeeds");
const { Posts } = await import("./FeedPage");

const page = (ids: string[], nextCursor: string | null, status = "ok") => ({
  status, hasMore: nextCursor !== null, nextCursor, arriving: 0,
  items: ids.map((id) => ({ atUri: `at://did:plc:ada/app.bsky.feed.post/${id}`, source: "atproto", content: `Post ${id}`, authorName: "Ada", authorId: "did:plc:ada", authorWebId: "did:plc:ada", createdAt: "2026-12-31T12:00:00Z" })),
});
const answer = (body: unknown) => act(async () => { api.answer(body); await Promise.resolve(); });
const cards = () => [...document.querySelectorAll("article")].map((card) => card.textContent);
const more = () => [...document.querySelectorAll("button")].find((one) => one.textContent === "Show more");
/** What a tile's preview does. */
const preview = async (body: unknown) => {
  const { key, load } = feedLoads.posts(URI, false);
  const read = loadKept(key, load);
  api.answer(body);
  await read;
};
let root: Root;
const open = async (personal = true) => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<I18nProvider i18n={i18n}><Posts uri={URI} personal={personal}/></I18nProvider>));
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  api.asked = [];
  forgetKept();
  localStorage.clear();
});
afterEach(async () => {
  await act(async () => root?.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

it("opens to what a preview read, asks once as the reader, and pages on from that answer", async () => {
  await preview(page(["a", "b"], "nobody-2"));
  await open();
  expect(cards()).toEqual(["Post a", "Post b"]);
  expect(api.asked.map((query) => query.get("personal"))).toEqual([null, "1"]);
  await answer(page(["a", "b"], "mine-2"));
  expect(cards()).toEqual(["Post a", "Post b"]);
  await act(async () => more()!.click());
  expect(api.asked.at(-1)!.get("cursor")).toBe("mine-2");
  expect(api.asked.at(-1)!.get("personal")).toBe("1");
  await answer(page(["c"], null));
  expect(cards()).toEqual(["Post a", "Post b", "Post c"]);
});

it("goes on from the preview while the feed hasn't answered the reader", async () => {
  await preview(page(["a"], "nobody-2"));
  await open();
  await act(async () => { api.fail(new Error("offline")); await new Promise((soon) => setTimeout(soon)); });
  expect(cards()).toEqual(["Post a"]);
  await act(async () => more()!.click());
  // Read as the preview was: a place in the feed only holds for the way it was read.
  expect(api.asked.at(-1)!.get("cursor")).toBe("nobody-2");
  expect(api.asked.at(-1)!.get("personal")).toBeNull();
  await answer(page(["b"], null));
  expect(cards()).toEqual(["Post a", "Post b"]);
});

it("doesn't show a preview that had nothing, or that the feed refused without a reader", async () => {
  for (const nothing of [page([], null), page([], null, "sign-in")]) {
    forgetKept();
    await preview(nothing);
    await open();
    expect(document.body.textContent).toContain("Opening the feed");
    await answer(page(["mine"], null));
    expect(cards()).toEqual(["Post mine"]);
    await act(async () => root.unmount());
    document.body.replaceChildren();
  }
});

it("says that a community is for its members only, not that it is gone", async () => {
  await open();
  await answer(page([], null, "members"));
  expect(document.body.textContent).toContain("Only members of this community can see its posts");
  expect(document.body.textContent).not.toContain("no longer exists");
});

it("asks as a tile is pressed only when that is what the page asks too", async () => {
  readAsPressed(URI);
  expect(api.asked).toHaveLength(0);
  setKnownToFeeds(false);
  readAsPressed(URI);
  await open(false);
  expect(api.asked).toHaveLength(1);
});
