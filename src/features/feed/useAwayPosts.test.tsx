// @vitest-environment jsdom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FEEDS_STALE_EVENT, fetchAwayPage } from "../../lib/api/feed";
import type { Post } from "../../lib/api/types";
import { missedOf, useAwayPosts } from "./useAwayPosts";

const api = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("../../lib/api/client", async (original) => ({ ...(await original<typeof import("../../lib/api/client")>()), apiRequest: api.request }));
vi.mock("../../lib/api/keywordFilterSync", () => ({ keywordFiltersKnown: () => Promise.resolve(), readKeywordFilters: () => [] }));

const post = (id: string) => ({ id }) as Post;
const item = (id: string) => ({ source: "atproto", atUri: `at://did:plc:a/app.bsky.feed.post/${id}`, authorWebId: "did:plc:a", authorName: "a.example", content: id, createdAt: "2027-01-02T03:00:00Z" });
const uri = (id: string) => `at://did:plc:a/app.bsky.feed.post/${id}`;
const SINCE = "2027-01-02T01:00:00.000Z";

test("what the top of Following shows already isn't missed", () => {
  expect(missedOf([post("a"), post("b"), post("c")], [post("b")]).map(({ id }) => id)).toEqual(["a", "c"]);
  // An older Memory answers with the top of Following itself.
  expect(missedOf([post("a"), post("b")], [post("a"), post("b"), post("c")])).toEqual([]);
  expect(missedOf([post("a"), post("a"), post("b")], []).map(({ id }) => id)).toEqual(["a", "b"]);
  expect(missedOf(["a", "b", "c", "d", "e", "f", "g"].map(post), [])).toHaveLength(5);
});

test("asks Memory for the time away on Following, as one page", async () => {
  api.request.mockResolvedValueOnce({ items: [item("x")], hasMore: false, nextCursor: null });
  const page = await fetchAwayPage(SINCE);
  const asked = new URL(`https://memory.example/${api.request.mock.calls[0]![0]}`);
  expect(asked.pathname).toBe("/at/feed");
  expect(Object.fromEntries(asked.searchParams)).toEqual({ cursor: "start", limit: "10", mode: "following", away: SINCE });
  expect(page.posts.map(({ id }) => id)).toEqual([uri("x")]);
  expect(page.nextCursor).toBeNull();
});

let root: Root;
function Above({ account, since, first }: { account: number | null; since: string | null; first: Post[] | null }) {
  const list = useRef<HTMLDivElement>(null);
  const missed = useAwayPosts(account, since, first, list);
  return <div ref={list}>{missed.map(({ id }) => id.split("/").at(-1)).join(",")}</div>;
}
const shown = () => root && document.querySelector("#root div")!.textContent;
const render = (account: number | null, since: string | null, first: Post[] | null) => act(async () => root.render(<Above account={account} since={since} first={first} />));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  api.request.mockReset();
  const host = document.body.appendChild(document.createElement("div"));
  host.id = "root";
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
});

test("waits for Following, then shows what it doesn't", async () => {
  api.request.mockResolvedValue({ items: [item("new"), item("five"), item("nine")] });
  await render(7, SINCE, null);
  expect(api.request).not.toHaveBeenCalled();
  await render(7, SINCE, [post(uri("new"))]);
  expect(api.request).toHaveBeenCalledTimes(1);
  expect(shown()).toBe("five,nine");
  // The list growing doesn't ask again, or change what was picked.
  await render(7, SINCE, [post(uri("new")), post(uri("five"))]);
  expect(api.request).toHaveBeenCalledTimes(1);
  expect(shown()).toBe("five,nine");
});

test("nothing without a time away or an account, and nothing when Memory fails", async () => {
  await render(7, null, []);
  await render(null, SINCE, []);
  expect(api.request).not.toHaveBeenCalled();
  api.request.mockRejectedValue(new Error("down"));
  await render(7, SINCE, []);
  expect(api.request).toHaveBeenCalledTimes(1);
  expect(shown()).toBe("");
});

test("what was found for one account isn't shown to the next", async () => {
  api.request.mockResolvedValue({ items: [item("five")] });
  await render(7, SINCE, []);
  expect(shown()).toBe("five");
  api.request.mockResolvedValue({ items: [] });
  await render(8, SINCE, []);
  expect(shown()).toBe("");
});

test("an answer that comes after the reader left isn't used", async () => {
  let answer: (value: unknown) => void = () => undefined;
  api.request.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
  await render(7, SINCE, []);
  await render(7, null, []);
  await act(async () => answer({ items: [item("five")] }));
  await render(7, SINCE, null);
  expect(shown()).toBe("");
});

test("asks again when whom the reader follows or hides changed", async () => {
  api.request.mockResolvedValue({ items: [item("five"), item("nine")] });
  await render(7, SINCE, []);
  expect(shown()).toBe("five,nine");
  api.request.mockResolvedValue({ items: [item("nine")] });
  await act(async () => { window.dispatchEvent(new Event(FEEDS_STALE_EVENT)); });
  expect(api.request).toHaveBeenCalledTimes(2);
  expect(shown()).toBe("nine");
});
