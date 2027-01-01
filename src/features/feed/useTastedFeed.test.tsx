// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Post } from "../../lib/api/types";
import type { LiveFeedTab } from "../../lib/api/feed";
import { forgetTaste, noteChoice } from "../../lib/forYouTaste";
import { useLiveFeed } from "./useLiveFeed";
import { useTastedFeed } from "./useTastedFeed";

const pages = vi.hoisted(() => ({ ask: vi.fn(), taste: vi.fn() }));
vi.mock("../../lib/api/feed", async (original) => ({ ...(await original<object>()), fetchFeedPage: pages.ask }));
vi.mock("../../lib/api/taste", async (original) => ({ ...(await original<object>()), fetchForYouTaste: pages.taste }));
vi.mock("../../lib/api/session", async (original) => ({ ...(await original<object>()), readApiSession: () => ({ token: "t", user: { id: 7 } }) }));

const TAB = { id: "foryou", label: "For You", description: "", topic: false, mode: "foryou" } as LiveFeedTab;
const numbers = (direction: number) => { const bytes = new Uint8Array(256); bytes[direction] = 100; return btoa(String.fromCharCode(...bytes)); };
/** Every second one is about what the reader wants more of. */
const post = (n: number) => ({ id: `p${n}`, author: { id: `did:plc:${n}`, name: "", handle: "" }, text: "", live: { uri: `p${n}`, taste: { numbers: numbers(n % 2), about: [] } } }) as unknown as Post;
const page = (from: number, nextCursor: string | null) => ({ posts: Array.from({ length: 20 }, (_, i) => post(from + i)), nextCursor });
const wants = { choices: [{ post: "x", event: "more", reason: null, at: new Date().toISOString(), author: "did:plc:x", numbers: numbers(1), about: [] }], interests: [], days: 90, complete: true };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; vi.useRealTimers(); });
function renderHook<P, R>(use: (props: P) => R, { initialProps }: { initialProps: P }) {
  const result = {} as { current: R };
  function Shown({ props }: { props: P }) { const now = use(props); useEffect(() => { result.current = now; }); return null; }
  const rerender = (props: P) => act(() => root!.render(<Shown props={props}/>));
  root = createRoot(document.createElement("div"));
  rerender(initialProps);
  return { result, rerender };
}

async function open(on = true) {
  const hook = renderHook(({ on }) => {
    const { refresh, ...feed } = useLiveFeed(TAB, 7);
    return { ...useTastedFeed(on, feed), refresh };
  }, { initialProps: { on } });
  const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(20); });
  const ids = () => hook.result.current.state!.posts.map(({ id }) => Number(id.slice(1)));
  await settle();
  return { ...hook, settle, ids };
}

beforeEach(() => {
  vi.useFakeTimers();
  forgetTaste();
  pages.ask.mockReset().mockImplementation(async (_: unknown, cursor = "start") => (cursor === "start" ? page(0, "a") : cursor === "a" ? page(20, "b") : page(40, null)));
  pages.taste.mockReset().mockResolvedValue(wants);
});

it("opens with the best of the first page, keeps the rest ready, and lists everything once in the end", async () => {
  const { result, settle, ids } = await open();
  const first = ids();
  expect(first).toHaveLength(10);
  expect(first.filter((n) => n % 2).length).toBeGreaterThan(5);
  await settle();
  const asked = pages.ask.mock.calls.length;
  act(() => result.current.loadMore());
  // At once: nothing is waited for, and what was listed stays where it was.
  expect(ids().slice(0, 10)).toEqual(first);
  expect(ids()).toHaveLength(20);
  expect(asked).toBe(3);
  for (let i = 0; i < 6; i += 1) { act(() => result.current.loadMore()); await settle(); }
  expect([...ids()].sort((a, b) => a - b)).toEqual(Array.from({ length: 60 }, (_, i) => i));
  expect(result.current.state!.cursor).toBeNull();
});

it("waits a moment for the choices, and is newest first without them", async () => {
  pages.taste.mockReturnValue(new Promise(() => {}));
  const { result, ids } = await open();
  expect(result.current.state!.status).toBe("loading");
  await act(async () => { await vi.advanceTimersByTimeAsync(450); });
  expect(ids()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

it("counts a choice from the next posts on", async () => {
  pages.taste.mockResolvedValue({ ...wants, choices: [] });
  const { result, settle, ids } = await open();
  await settle();
  const before = ids();
  act(() => { for (const n of [1, 3, 5]) noteChoice(`p${n}`, "less", null, post(n), Promise.resolve(true)); });
  expect(ids()).toEqual(before);
  act(() => result.current.loadMore());
  expect(ids().slice(0, 10)).toEqual(before);
  expect(ids().slice(10).filter((n) => n % 2 === 0).length).toBeGreaterThan(5);
});

it("keeps nobody's post waiting for good, however little it is wanted", async () => {
  const about = (i: number) => ({ post: `x${i}`, event: "less", reason: "person", at: new Date().toISOString(), author: "did:plc:0", numbers: null, about: [] });
  pages.taste.mockResolvedValue({ ...wants, choices: [1, 2, 3].map(about) });
  pages.ask.mockImplementation(async (_: unknown, cursor = "0") => { const from = cursor === "start" ? 0 : Number(cursor); return page(from, String(from + 20)); });
  const { result, settle, ids } = await open();
  for (let i = 0; i < 5; i += 1) { await settle(); act(() => result.current.loadMore()); }
  expect(ids().indexOf(0)).toBeGreaterThanOrEqual(15);
  expect(ids().indexOf(0)).toBeLessThanOrEqual(21);
});

it("starts over on a refresh without an empty list in between, and can be newest first", async () => {
  const { result, settle, ids, rerender } = await open();
  await settle();
  const seen: number[] = [];
  pages.ask.mockImplementation(async () => page(100, null));
  act(() => result.current.refresh());
  seen.push(ids().length);
  await settle();
  seen.push(ids().length);
  expect(seen).toEqual([10, 10]);
  expect(ids().every((n) => n >= 100)).toBe(true);
  rerender({ on: false });
  expect(ids()).toEqual(Array.from({ length: 20 }, (_, i) => 100 + i));
  expect(result.current.arrange).toBeUndefined();
});

it("puts in newer posts where they belong, and doesn't take those kept ready for new", async () => {
  const { result, settle, ids } = await open();
  await settle();
  const rows = result.current.state!.posts;
  expect(result.current.waits!.has(rows[0].id)).toBe(false);
  expect(result.current.waits!.size).toBe(50);
  const grown = result.current.arrange!(rows, [post(201), post(200), rows[0]]);
  expect(grown[0].id).toBe("p201");
  act(() => result.current.insert(grown));
  expect(ids()).toEqual(grown.map(({ id }) => Number(id.slice(1))));
  act(() => result.current.loadMore());
  expect(new Set(ids()).size).toBe(ids().length);
});

it("keeps arrivals newest first underneath, for when the reader switches to that", async () => {
  const { result, settle, ids, rerender } = await open();
  await settle();
  const rows = result.current.state!.posts;
  const grown = result.current.arrange!(rows, [post(202), post(201), post(200), rows[0]]);
  expect(grown[0].id).toBe("p201");
  act(() => result.current.insert(grown));
  rerender({ on: false });
  expect(ids().slice(0, 4)).toEqual([202, 201, 200, 0]);
});

it("tells of a failure to read ahead only once the reader gets there", async () => {
  pages.ask.mockImplementation(async (_: unknown, cursor = "start") => { if (cursor !== "start") throw new Error("gone"); return page(0, "a"); });
  const { result, settle, ids } = await open();
  await settle();
  expect(result.current.state!.moreError).toBeUndefined();
  const asked = pages.ask.mock.calls.length;
  act(() => result.current.loadMore());
  expect(ids()).toHaveLength(20);
  act(() => result.current.loadMore());
  await settle();
  expect(result.current.state!.moreError).toBe("gone");
  expect(pages.ask.mock.calls.length).toBe(asked + 1);
});

it("shows the last few it has when reading on fails, and only then asks again", async () => {
  pages.ask.mockImplementation(async (_: unknown, cursor = "start") => { if (cursor !== "start") throw new Error("gone"); return { ...page(0, "a"), posts: page(0, "a").posts.slice(0, 15) }; });
  const { result, settle, ids } = await open();
  await settle();
  const asked = pages.ask.mock.calls.length;
  act(() => result.current.loadMore());
  expect(ids()).toHaveLength(15);
  expect(pages.ask.mock.calls.length).toBe(asked);
  act(() => result.current.loadMore());
  await settle();
  expect(pages.ask.mock.calls.length).toBe(asked + 1);
  expect(result.current.state!.moreError).toBe("gone");
});
