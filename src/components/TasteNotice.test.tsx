// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const asked: [string, string, Record<string, unknown>?][] = [];
let answer: (path: string, method: string) => unknown = () => ({});
const toasts: string[] = [];
vi.mock("framework7-react", () => ({ f7: { on() {}, off() {}, toast: { create: ({ text }: { text: string }) => ({ open: () => toasts.push(text) }) }, views: { current: { router: { navigate() {} } } } } }));
vi.mock("../lib/api/client", async (original) => ({
  ...await original<object>(),
  apiRequest: async (path: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    asked.push([method, path, ...(init?.body ? [JSON.parse(String(init.body))] : []) as [Record<string, unknown>?]]);
    return answer(path, method);
  },
}));
const { toPost } = await import("../lib/api/feed");
const { leaveLess, leaves, lessUris, returnLess } = await import("../lib/leaving");
const { sayTaste } = await import("../lib/taste");
const { closeSaid } = await import("../lib/taste");
const { FeedTakingFeedback } = await import("../lib/feedFeedback");
const { default: PostMenu } = await import("./PostMenu");
const { default: TasteNotice } = await import("./TasteNotice");
const { default: TasteChoices } = await import("../features/more/TasteChoices");

const item = { source: "activitypods", objectUri: "https://far.example/posts/1", content: "<p>Bicycles</p>", authorName: "Bo", authorWebId: "https://far.example/bo" };
const far = toPost(item)!;
const sky = toPost({ source: "atproto", atUri: "at://did:plc:bo/app.bsky.feed.post/1", content: "Art", authorName: "Bo", authorWebId: "did:plc:bo" })!;
const mine = toPost({ source: "activitypods", objectUri: "https://pod.example/me/posts/1", content: "<p>Hi</p>", authorName: "Me", authorWebId: "https://pod.example/me" })!;
const FEED = "at://did:plc:maker/app.bsky.feed.generator/art";
const signIn = (id: number) => {
  localStorage.setItem("paper-api-session", JSON.stringify({ token: `t${id}`, expiresAt: "2999-01-01T00:00:00Z", user: { id, webId: "https://pod.example/me" } }));
  window.dispatchEvent(new Event("paper:session-changed"));
};

let root: Root;
const button = (words: string) => [...document.querySelectorAll("button")].find((one) => one.textContent?.includes(words) || one.getAttribute("aria-label") === words);
const tap = async (words: string) => {
  const found = button(words);
  if (!found) throw new Error(`No button “${words}” in: ${document.body.textContent}`);
  await act(async () => found.click());
};
const menu = (post: typeof far, feed: string | null = null) => act(async () => root.render(
  <I18nProvider i18n={i18n}><FeedTakingFeedback.Provider value={feed}><PostMenu key={post.id} post={post} size={18} className="" /></FeedTakingFeedback.Provider><TasteNotice /></I18nProvider>,
));
const say = async (words: string) => { await tap("More"); await tap(words); };

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} }));
  localStorage.clear();
  signIn(1);
  returnLess(...lessUris());
  asked.length = toasts.length = 0;
  answer = () => ({});
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => { closeSaid(); root.unmount(); });
  document.body.innerHTML = "";
  vi.useRealTimers();
});

it("keeps “Less like this” for a post of any network, takes it away at once, and Undo brings it back", async () => {
  await menu(far);
  await say("Less like this");
  expect(leaves(far, "list")).toBe(true);
  expect(asked).toEqual([["POST", "feeds/choices", { post: far.live!.uri, event: "less", reason: null }]]);
  await tap("Undo");
  expect(leaves(far, "list")).toBe(false);
  expect(asked.at(-1)).toEqual(["DELETE", "feeds/choices", { post: far.live!.uri }]);
  expect(button("Undo")).toBeUndefined();
});

it("leaves the post where it is on “More like this”, and tells the custom feed it is in", async () => {
  await menu(sky, FEED);
  await say("More like this");
  expect(leaves(sky, "list")).toBe(false);
  expect(asked.map(([method, path]) => `${method} ${path}`).sort()).toEqual(["POST feeds/choices", "POST feeds/feedback"]);
});

it("keeps what about the post it was", async () => {
  await menu(far);
  await say("Less like this");
  await tap("Why?");
  await tap("What it’s about");
  expect(asked.at(-1)).toEqual(["POST", "feeds/choices", { post: far.live!.uri, event: "less", reason: "topic" }]);
  expect(toasts).toEqual(["Noted"]);
  expect(leaves(far, "list")).toBe(true);
});

it("brings the post back and says so when it can't be kept, unless the feed has it", async () => {
  answer = (path) => { if (path === "feeds/choices") throw new Error("no answer"); return { status: "sent" }; };
  await menu(far);
  await say("Less like this");
  expect(leaves(far, "list")).toBe(false);
  expect(button("Undo")).toBeUndefined();
  await menu(sky, FEED);
  await say("Less like this");
  expect(leaves(sky, "list")).toBe(true);
  expect(toasts).toHaveLength(2);
});

it("goes by the reason's answer when the first save fails behind it", async () => {
  for (const works of [true, false]) {
    const settle: ((ok: boolean) => void)[] = [];
    answer = () => new Promise((yes, no) => settle.push((ok) => (ok ? yes({}) : no(new Error("no answer")))));
    await menu(far);
    await say("Less like this");
    await tap("Why?");
    await tap("Just this post");
    await act(async () => settle[0]!(false));
    expect([leaves(far, "list"), toasts.length]).toEqual([true, 0]);
    await act(async () => settle[1]!(works));
    expect([leaves(far, "list"), toasts.length]).toEqual([works, 1]);
    returnLess(...lessUris());
    toasts.length = 0;
  }
});

it("keeps to the latest thing said of a post when an earlier one fails", async () => {
  const settle: ((ok: boolean) => void)[] = [];
  answer = () => new Promise((yes, no) => settle.push((ok) => (ok ? yes({}) : no(new Error("no answer")))));
  const answered = (n: number, ok: boolean) => act(async () => settle[n]!(ok));
  await menu(far);
  await say("Less like this");
  await answered(0, true);
  await tap("Undo");
  await say("More like this");
  await answered(1, false);
  expect([leaves(far, "list"), toasts.length]).toEqual([false, 0]);
  // And back to what was last kept: the Undo failed, so less it is.
  await answered(2, false);
  expect([leaves(far, "list"), toasts.length]).toEqual([true, 1]);
});

it("sends an Undo only after what it undoes, and not for another account", async () => {
  let settle!: () => void;
  answer = (_, method) => (method === "POST" ? new Promise<object>((yes) => { settle = () => yes({}); }) : {});
  await menu(far);
  await say("Less like this");
  await tap("Undo");
  expect(asked).toHaveLength(1);
  await act(async () => settle());
  expect(asked.map(([method]) => method)).toEqual(["POST", "DELETE"]);
  await say("Less like this");
  await tap("Undo");
  signIn(2);
  await act(async () => settle());
  expect(asked.map(([method]) => method)).toEqual(["POST", "DELETE", "POST"]);
});

it("stays its whole time for a second choice on the same post", async () => {
  vi.useFakeTimers();
  await menu(far);
  await say("More like this");
  await act(async () => vi.advanceTimersByTime(6000));
  await say("More like this");
  await act(async () => vi.advanceTimersByTime(3000));
  expect(button("Undo")).toBeDefined();
});

it("takes all back in Settings only after a choice still being sent", async () => {
  let settle!: () => void;
  const at = "2027-01-01T03:00:00Z";
  answer = (_, method) => (method === "POST" ? new Promise<object>((yes) => { settle = () => yes({}); }) : method === "GET" ? { data: { total: 1, max: 500, days: 90, nextOffset: null, posts: [], choices: [{ post: "https://far.example/posts/2", event: "more", reason: null, at }] } } : {});
  await menu(far);
  await say("Less like this");
  await act(async () => root.render(<I18nProvider i18n={i18n}><TasteChoices /></I18nProvider>));
  await tap("Take all back");
  await tap("Take all back");
  expect(asked.map(([method]) => method)).toEqual(["POST", "GET"]);
  await act(async () => settle());
  expect(asked.at(-1)).toEqual(["DELETE", "feeds/choices", { all: true }]);
  expect(leaves(far, "list")).toBe(false);
});

it.each(["Take back: Less like this", "Take all back"])("keeps a newer choice when “%s” in Settings is answered after it", async (name) => {
  const at = "2027-01-01T03:00:00Z";
  const uri = far.live!.uri;
  let settle!: () => void;
  answer = (_, method) => (method === "DELETE" ? new Promise<object>((yes) => { settle = () => yes({}); }) : method === "GET" ? { data: { total: 1, max: 500, days: 90, nextOffset: null, posts: [], choices: [{ post: uri, event: "less", reason: null, at }] } } : {});
  leaveLess(uri);
  await act(async () => root.render(<I18nProvider i18n={i18n}><TasteChoices /></I18nProvider>));
  await tap(name);
  if (name === "Take all back") await tap(name);
  await act(async () => void sayTaste(far, "less", null));
  await act(async () => settle());
  expect(asked.at(-1)?.[0]).toBe("POST");
  expect(leaves(far, "list")).toBe(true);
});

it("goes by itself, and isn't there for one's own post", async () => {
  vi.useFakeTimers();
  await menu(far);
  await say("More like this");
  expect(button("Undo")).toBeDefined();
  await act(async () => vi.advanceTimersByTime(7100));
  expect(button("Undo")).toBeUndefined();
  await menu(mine);
  await tap("More");
  expect(button("Less like this")).toBeUndefined();
});

it("lists the choices in Settings, where they can be taken back one by one or all", async () => {
  const gone = "https://far.example/posts/gone";
  const at = "2027-01-01T03:00:00Z";
  answer = (_, method) => (method === "GET" ? { data: { total: 2, max: 500, days: 90, nextOffset: null, posts: [item], choices: [{ post: far.live!.uri, event: "less", reason: "person", at }, { post: gone, event: "more", reason: null, at }] } } : {});
  await act(async () => root.render(<I18nProvider i18n={i18n}><TasteChoices /></I18nProvider>));
  expect(document.body.textContent).toContain("Bicycles");
  expect(document.body.textContent).toContain("This post can’t be shown any more.");
  await tap("Take back: More like this");
  expect(asked.at(-1)).toEqual(["DELETE", "feeds/choices", { post: gone }]);
  expect(document.querySelectorAll("article")).toHaveLength(1);
  await tap("Take all back");
  expect(asked).toHaveLength(2);
  await tap("Take all back");
  expect(asked.at(-1)).toEqual(["DELETE", "feeds/choices", { all: true }]);
  expect(document.querySelectorAll("article")).toHaveLength(0);
});

it("still reaches older choices once all of the first page are taken back", async () => {
  const at = "2027-01-01T03:00:00Z";
  const pageOf = (post: string, nextOffset: number | null) => ({ data: { total: 2, max: 500, days: 90, nextOffset, posts: [], choices: [{ post, event: "less", reason: null, at }] } });
  answer = (_, method) => (method === "GET" ? pageOf("https://far.example/posts/new", 1) : {});
  await act(async () => root.render(<I18nProvider i18n={i18n}><TasteChoices /></I18nProvider>));
  await tap("Take back: Less like this");
  expect(document.body.textContent).not.toContain("Nothing yet");
  answer = () => pageOf("https://far.example/posts/old", null);
  await tap("Show older choices");
  expect(asked.at(-1)).toEqual(["GET", "feeds/choices?offset=0"]);
  expect(document.querySelectorAll("article")).toHaveLength(1);
});
