// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { FeedEntry, FeedRules } from "../../lib/feedRules";
import type { Post } from "../../lib/api/types";

type Sent = { path: string; method: string; body: Record<string, unknown> };
const api = vi.hoisted(() => ({ sent: [] as Sent[], feeds: [] as Record<string, unknown>[], refuse: "", refusePublish: "", other: null as unknown, slow: null as Promise<void> | null }));
const PEOPLE = [{ id: "did:plc:theo", protocol: "at", handle: "theo.example", name: "Theo Marsh", avatarUrl: null }, { id: "did:plc:theo2", protocol: "at", handle: "theo.example.com", name: "Not Theo", avatarUrl: null }];
const LIST = "at://did:plc:me/app.bsky.graph.list/1";
const POSTS = [["1", "did:plc:ines", "NieR music"], ["2", "did:plc:lena", "GIVEAWAY of a NieR figure"], ["3", "did:plc:theo", "A boss theme by ear"]] as const;
vi.mock("../../lib/api/client", async (original) => {
  const real = await original<typeof import("../../lib/api/client")>();
  const fits = (entry: FeedEntry, [, author, text]: (typeof POSTS)[number]) => (entry.type === "list" ? author === "did:plc:theo" : entry.type === "account" ? entry.value === author : text.toLowerCase().includes(entry.value.toLowerCase()));
  return {
    ...real,
    apiRequest: async (path: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const body = init?.body instanceof FormData ? { file: init.body.get("file") } : init?.body ? JSON.parse(String(init.body)) : {};
      api.sent.push({ path, method, body });
      if (path.startsWith("explore/people")) return { data: PEOPLE };
      if (path.startsWith("feeds/sources")) return { data: path.includes("q=nothing") ? [] : path.includes("type=community") ? [{ type: "community", value: "https://b.example/c/games", name: "Games", by: "@games@b.example", avatar: null, members: null }] : [{ type: "list", value: LIST, name: "Composers", by: null, avatar: null, members: 24 }] };
      if (path.startsWith("feeds/meanings")) {
        await api.slow;
        const query = new URLSearchParams(path.split("?")[1]);
        const linked = query.getAll("beside").includes("Final Fantasy VII");
        return { data: query.get("word") !== "Cloud" ? [] : [{ id: "Q1798592", name: "Cloud Strife", description: "protagonist of Final Fantasy VII", linked }, { id: "Q8074", name: "cloud", description: "what is in the sky", linked: false }] };
      }
      if (path === "feeds/mine/pictures") return { url: `https://pod.example/me/${api.sent.filter((one) => one.path === path).length}.png` };
      if (path === "hashtags/follows") return { data: { hashtags: ["jrpg", "vinyl", "cats"] } };
      if (path === "feeds/mine/posts") {
        const { include, exclude } = body as FeedRules;
        // A name nobody wrote about lately: its post is a page further back.
        if (include.some((entry) => entry.value === "theme") && !body.cursor) return { items: [], leftOut: 1, hasMore: true, nextCursor: "2", arriving: false };
        if (body.cursor === "old") throw new real.MemoryApiRequestError("That place is gone", 400, "INVALID_CURSOR");
        const found = POSTS.filter((post) => include.some((entry) => fits(entry, post)));
        // A word that means something else in the second post.
        if (api.other && include.some((entry) => "about" in entry)) {
          const [first, second] = found.map((post) => ({ atUri: `at://${post[1]}/app.bsky.feed.post/${post[0]}`, source: "atproto", content: post[2], authorName: post[1], authorId: post[1], authorWebId: post[1], createdAt: new Date().toISOString() }));
          return body.leftOut ? { items: [{ ...second, out: api.other }], hasMore: false, nextCursor: null } : { items: [first], leftOut: 1, hasMore: false, nextCursor: null };
        }
        if (body.leftOut) return { items: found.flatMap((post) => { const out = exclude.find((entry) => fits(entry, post)); return out ? [{ atUri: `at://${post[1]}/app.bsky.feed.post/${post[0]}`, source: "atproto", content: post[2], authorName: post[1], authorId: post[1], authorWebId: post[1], createdAt: new Date().toISOString(), out }] : []; }), hasMore: false, nextCursor: null };
        const items = found.filter((post) => !exclude.some((entry) => fits(entry, post)));
        return { items: items.map((post) => ({ atUri: `at://${post[1]}/app.bsky.feed.post/${post[0]}`, source: "atproto", content: post[2], authorName: post[1], authorId: post[1], authorWebId: post[1], createdAt: new Date().toISOString(), because: include.find((entry) => fits(entry, post)) })), leftOut: found.length - items.length, hasMore: body.order === "popular", nextCursor: body.order === "popular" ? "old" : null, arriving: false, unread: include.some(({ value }) => value === "gone") ? [LIST] : [] };
      }
      if (path.startsWith("feeds/published")) {
        if (path.includes("elsewhere")) throw new real.MemoryApiRequestError("No such feed", 404, "FEED_NOT_FOUND");
        return { data: { banner: "https://pod.example/ann/sky.png", include: [{ type: "word", value: "NieR" }, { type: "account", value: "did:plc:theo", handle: "theo.example" }], together: false, order: "popular", accounts: { "did:plc:theo": { name: "Theo Marsh", handle: "theo.example", avatar: null } } } };
      }
      if (path.startsWith("feeds/info")) return { data: [{ uri: new URLSearchParams(path.split("?")[1]).get("uri"), name: "Games", creator: { did: "did:plc:ann", handle: "ann.example", name: "Ann" } }] };
      if (path.startsWith("feeds/posts")) return { status: "ok", items: [], hasMore: false };
      if (!path.startsWith("feeds/mine")) return { data: [] };
      if (method === "GET") return { data: { max: 20, feeds: api.feeds, accounts: {} } };
      if (api.refuse) throw new real.MemoryApiRequestError(api.refuse, 422, "TOO_MANY_FEEDS");
      const id = path.split("/")[2];
      if (path.endsWith("/publish")) {
        if (api.refusePublish) throw new real.MemoryApiRequestError(api.refusePublish, 409, "NO_ATPROTO_IDENTITY");
        const feed = { ...api.feeds.find((one) => one.id === id), publishedAs: method === "POST" ? `at://did:plc:me/app.bsky.feed.generator/${id}` : null };
        api.feeds = api.feeds.map((one) => (one.id === id ? feed : one));
        return { data: { feed, accounts: {} } };
      }
      if (method === "DELETE") { api.feeds = api.feeds.filter((feed) => feed.id !== id); return { data: { deleted: true } }; }
      const feed = { ...api.feeds.find((one) => one.id === id), ...body, id: id ?? "made" };
      api.feeds = [...api.feeds.filter((one) => one.id !== feed.id), feed];
      return { data: { feed, accounts: {} } };
    },
  };
});
vi.mock("../../components/Screen", () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("../../components/PostCard", () => ({ default: ({ post }: { post: Post }) => <article>{post.text}{post.because && ` (${post.because})`}<PostMenu post={post} size={19} className=""/></article> }));
vi.mock("../../components/ui/Icon", () => ({ default: () => null }));
const ready = vi.hoisted(() => ({ picture: Promise.resolve() }));
vi.mock("../../lib/pictureFile", async (original) => ({ ...(await original<object>()), pictureFile: async (file: File) => { await ready.picture; return file.name === "broken.png" ? null : file; } }));
vi.mock("../../lib/toast", () => ({ toast: vi.fn() }));
const nav = vi.hoisted(() => ({ go: vi.fn(), goInstead: vi.fn(), goBackToOpener: vi.fn() }));
vi.mock("../../lib/nav", async (original) => ({ ...(await original<object>()), ...nav }));
const { clearApiSession, saveApiSession } = await import("../../lib/api/session");
const { default: PostMenu } = await import("../../components/PostMenu");
const { default: MakeFeedPage } = await import("./MakeFeedPage");
const { default: PostFeedSheets } = await import("./PostFeedSheets");
const { default: OwnFeedPage } = await import("./OwnFeedPage");
const { default: FeedPage } = await import("./FeedPage");

let root: Root;
let place: HTMLElement;
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const at = (path: string, query: Record<string, string> = {}) => ({ f7route: { path, query } }) as unknown as Parameters<typeof MakeFeedPage>[0];
const show = async (page: ReactNode) => {
  place = document.body.appendChild(document.createElement("div"));
  root = createRoot(place);
  await act(async () => root.render(<I18nProvider i18n={i18n}>{page}<PostFeedSheets/></I18nProvider>));
  await wait(0);
};
const button = (name: string) => [...document.querySelectorAll("button")].find((one) => (one.getAttribute("aria-label") ?? one.textContent!.trim()) === name)!;
const press = async (name: string) => { await act(async () => button(name).click()); await wait(500); };
const type = async (field: string, text: string) => {
  await act(async () => {
    const input = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(field)!;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await wait(500);
};
const cards = () => [...place.querySelectorAll("article")].map((card) => card.textContent);
const chips = () => [...place.querySelectorAll("[role=listitem]")].map((chip) => chip.textContent);

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  Element.prototype.scrollTo = () => undefined;
  Object.assign(api, { sent: [], feeds: [], refuse: "", refusePublish: "", other: null });
  for (const move of Object.values(nav)) move.mockClear();
  clearApiSession();
  saveApiSession({ token: "t", expiresAt: new Date(Date.now() + 3_600_000).toISOString(), user: { id: 1, webId: "https://pod.example/me", name: "me", email: "" } } as unknown as Parameters<typeof saveApiSession>[0]);
});
afterEach(async () => {
  await act(async () => root.unmount());
  place.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("makes a feed from names, keeps things out, names it and opens it", async () => {
  await show(<MakeFeedPage {...at("/feeds/new/")}/>);
  await type("input:not([type=file])", "NieR");
  await press("New feed about NieR");
  expect(cards()).toEqual(["NieR music (NieR)", "GIVEAWAY of a NieR figure (NieR)"]);
  // Only the account with this very handle.
  await type("input:not([type=file])", "#nier, @theo.example, @nobody.example");
  await press("Add");
  expect(place.textContent).toContain("Added Theo Marsh. Already here: NieR.");
  expect(place.textContent).toContain("Couldn’t find @nobody.example");
  expect(cards()).toHaveLength(3);
  await press("Keep out 0");
  await type("input:not([type=file])", "giveaway");
  await press("Keep out");
  expect(chips()).toEqual(["giveaway"]);
  expect(cards()).toEqual(["NieR music (NieR)", "A boss theme by ear (Theo Marsh)"].map((card) => card.replace("(Theo Marsh)", "(did:plc:theo)")));
  expect(place.textContent).toContain("1 left out");
  await press("Next");
  expect(place.querySelector<HTMLInputElement>("input:not([type=file])")!.value).toBe("NieR and Theo Marsh");
  expect(place.querySelector("textarea")!.value).toBe("Posts about NieR. Also posts by Theo Marsh. Keeps out giveaway.");
  await type("input:not([type=file])", "A name that is much too long");
  expect(place.querySelector<HTMLInputElement>("input:not([type=file])")!.value).toBe("A name that is much too ");
  api.refuse = "You have 20 feeds, the most there can be.";
  await press("Make feed");
  expect(place.querySelector("[role=alert]")!.textContent).toBe(api.refuse);
  api.refuse = "";
  await press("Make feed");
  expect(api.feeds).toEqual([expect.objectContaining({ name: "A name that is much too", onHome: true, include: [{ type: "account", value: "did:plc:theo", handle: "theo.example" }, { type: "word", value: "NieR" }], exclude: [{ type: "word", value: "giveaway" }] })]);
  expect(nav.goInstead).toHaveBeenCalledWith("/feeds/mine/?id=made");
});

it("keeps what was begun until it is discarded", async () => {
  await show(<MakeFeedPage {...at("/feeds/new/")}/>);
  await press("New feed");
  await press("Next");
  expect(place.querySelector("[role=alert]")!.textContent).toContain("Add at least one");
  await type("input:not([type=file])", "vinyl");
  await press("Add");
  await act(async () => root.unmount());
  await show(<MakeFeedPage {...at("/feeds/new/")}/>);
  expect(chips()).toEqual(["vinyl"]);
  await press("Close");
  expect(nav.goBackToOpener).not.toHaveBeenCalled();
  await press("Discard");
  expect(nav.goBackToOpener).toHaveBeenCalled();
  await act(async () => root.unmount());
  await show(<MakeFeedPage {...at("/feeds/new/")}/>);
  expect(place.textContent).toContain("Make a feed.");
});

it("looks further back for a first post, and takes the whole handle of a picked person", async () => {
  await show(<MakeFeedPage {...at("/feeds/new/")}/>);
  await type("input:not([type=file])", "theme");
  await press("New feed about theme");
  expect(cards()).toEqual(["A boss theme by ear (theme)"]);
  expect(api.sent.filter(({ path }) => path === "feeds/mine/posts").map(({ body }) => body.cursor)).toEqual([undefined, "2"]);
  await type("input:not([type=file])", "NieR, @theo@pages.example");
  await act(async () => [...place.querySelectorAll("button")].find((one) => one.textContent!.includes("Theo Marsh"))!.click());
  expect(place.querySelector<HTMLInputElement>("input:not([type=file])")!.value).toBe("NieR");
});

it("changes a feed, and says so when it is gone", async () => {
  api.feeds = [{ id: "a", name: "Games", description: null, onHome: false, include: [{ type: "word", value: "NieR" }], exclude: [] }];
  await show(<MakeFeedPage {...at("/feeds/edit/", { id: "a" })}/>);
  expect(chips()).toEqual(["NieR"]);
  await press("Next");
  await type("input:not([type=file])", "NieR things");
  await press("Save");
  expect(api.sent.find(({ method }) => method === "PATCH")).toMatchObject({ path: "feeds/mine/a", body: { name: "NieR things" } });
  // Whether it is on Home isn't decided here.
  expect(api.sent.find(({ method }) => method === "PATCH")!.body).not.toHaveProperty("onHome");
  await act(async () => root.unmount());
  await show(<MakeFeedPage {...at("/feeds/edit/", { id: "gone" })}/>);
  expect(place.textContent).toContain("no longer exists");
});

it("shows a feed with its posts, its people and its rules, and deletes it after asking", async () => {
  api.feeds = [{ id: "a", name: "Games", description: "All of it", onHome: true, include: [{ type: "word", value: "NieR" }], exclude: [{ type: "word", value: "giveaway" }] }];
  await show(<OwnFeedPage {...at("/feeds/mine/", { id: "a" })}/>);
  await wait(100);
  for (const words of ["Games", "All of it", "Only you can see it"]) expect(place.textContent).toContain(words);
  expect(cards()).toEqual(["NieR music"]);
  await press("On Home");
  expect(api.feeds[0]!.onHome).toBe(false);
  expect(button("Add to Home")).toBeTruthy();
  await press("People");
  expect(place.textContent).toContain("did:plc:ines");
  await press("What’s in it");
  expect(chips()).toEqual(["NieR", "giveaway"]);
  await press("Delete this feed");
  expect(api.feeds).toHaveLength(1);
  await press("Delete feed");
  expect(api.feeds).toHaveLength(0);
  expect(nav.goBackToOpener).toHaveBeenCalledWith("/feeds/");
});

it("takes in everyone on a list, asks for both at once, and puts back what was removed", async () => {
  await show(<MakeFeedPage {...at("/feeds/new/")}/>);
  await type("input:not([type=file])", "NieR");
  await press("New feed about NieR");
  expect(button("Both at once")).toBeUndefined();
  await press("Lists");
  expect(place.textContent).toContain("24 people");
  await press("Add Composers");
  expect(place.textContent).toContain("1 in this feed");
  await type("input:not([type=file])", "nothing");
  expect(place.textContent).toContain("None of your lists has that name");
  await press("Done");
  expect(chips()).toEqual(["Composers", "NieR"]);
  expect(cards()).toContain("A boss theme by ear (Composers)");
  await press("Both at once");
  expect(api.sent.at(-1)!.body).toMatchObject({ together: true });
  await press("Remove NieR");
  expect(chips()).toEqual(["Composers"]);
  await press("Undo");
  expect(chips()).toEqual(["Composers", "NieR"]);
  await type("input:not([type=file])", "gone");
  await press("Add");
  expect(place.textContent).toContain("Composers can’t be read right now");
  await press("Next");
  await press("Make feed");
  expect(api.feeds[0]).toMatchObject({ together: true, include: [{ value: "gone" }, { type: "list", value: LIST, name: "Composers" }, { value: "NieR" }] });
});

it("tells which Cloud is meant from the rest of the feed, and lets that be changed", async () => {
  const field = "input:not([type=file])";
  const words = () => api.sent.filter(({ path }) => path === "feeds/mine/posts").at(-1)!.body.include;
  const cloud = { type: "word", value: "Cloud", about: { id: "Q1798592", name: "Cloud Strife" } };
  await show(<MakeFeedPage {...at("/feeds/new/")}/>);
  await type(field, "Cloud");
  await press("New feed about Cloud");
  // On its own it says nothing about which.
  expect(words()).toEqual([{ type: "word", value: "Cloud" }]);
  await type(field, "Final Fantasy VII");
  await press("Add");
  await wait(500);
  expect(place.textContent).toContain("Cloud means Cloud Strife here.");
  expect(words()).toEqual([{ type: "word", value: "Final Fantasy VII" }, cloud]);
  await press("Cloud means Cloud Strife. Change it");
  expect(document.querySelector("[role=dialog] h2")!.textContent).toBe("Which Cloud?");
  const choices = () => [...document.querySelectorAll<HTMLInputElement>("[role=dialog] input")];
  expect(choices().map(({ checked }) => checked)).toEqual([true, false, false]);
  await act(async () => { choices()[2]!.click(); });
  expect(choices().map(({ checked }) => checked)).toEqual([false, false, true]);
  await press("Done");
  expect(document.querySelector("[role=dialog]")).toBeNull();
  // Chosen by hand, so it stays as it is when more is added.
  await type(field, "Tifa");
  await press("Add");
  await wait(500);
  expect(words()).toEqual([{ type: "word", value: "Tifa" }, { type: "word", value: "Final Fantasy VII" }, { type: "word", value: "Cloud" }]);
  // One nothing well known is called has only that choice.
  await press("Choose what Tifa means");
  expect(choices()).toHaveLength(1);
  expect(document.querySelector("[role=dialog]")!.textContent).toContain("Nothing well known is called that");
});

it("doesn't choose a meaning over a choice for any, or from a word that is gone by then", async () => {
  const field = "input:not([type=file])";
  const words = () => api.sent.filter(({ path }) => path === "feeds/mine/posts").at(-1)!.body.include;
  await show(<MakeFeedPage {...at("/feeds/new/")}/>);
  await type(field, "Cloud");
  await press("New feed about Cloud");
  let answer = () => {};
  api.slow = new Promise((done) => { answer = done; });
  await type(field, "Final Fantasy VII");
  await press("Add");
  await press("Remove Final Fantasy VII");
  await act(async () => answer());
  api.slow = null;
  await wait(500);
  expect(place.textContent).not.toContain("Cloud means");
  expect(words()).toEqual([{ type: "word", value: "Cloud" }]);
  // "Any post with the word" is marked already; tapping it is a choice all the same.
  await press("Choose what Cloud means");
  await act(async () => { [...document.querySelectorAll<HTMLInputElement>("[role=dialog] input")].at(-1)!.click(); });
  await press("Done");
  await type(field, "Final Fantasy VII");
  await press("Add");
  await wait(500);
  expect(words()).toEqual([{ type: "word", value: "Final Fantasy VII" }, { type: "word", value: "Cloud" }]);
});

it("lists posts that aren't clearly about what a word means, with a way to change that", async () => {
  const about = { type: "word", value: "NieR", about: { id: "Q1572908", name: "NieR Replicant" } };
  api.feeds = [{ id: "a", name: "Games", description: null, onHome: false, include: [about], exclude: [] }];
  api.other = about;
  await show(<MakeFeedPage {...at("/feeds/edit/", { id: "a" })}/>);
  await press("1 left out");
  expect(place.textContent).toContain("Not clearly about NieR Replicant");
  await press("Which NieR?");
  const [, any] = [...document.querySelectorAll<HTMLInputElement>("[role=dialog] input")];
  await act(async () => { any!.click(); });
  await act(async () => { document.querySelector<HTMLButtonElement>("[role=dialog] button")!.click(); });
  await wait(500);
  expect(cards()).toEqual([]);
  expect(place.textContent).toContain("Nothing is left out.");
});

it("takes in a community, and says so in the feed's description", async () => {
  await show(<MakeFeedPage {...at("/feeds/new/")}/>);
  await type("input:not([type=file])", "NieR");
  await press("New feed about NieR");
  await press("Communities");
  expect(place.textContent).toContain("You follow");
  await press("Add Games");
  await press("Done");
  expect(chips()).toEqual(["Games", "NieR"]);
  expect(button("Either one")).toBeDefined();
  await press("Next");
  await press("Make feed");
  expect(api.feeds[0]).toMatchObject({ include: [{ type: "community", value: "https://b.example/c/games", name: "Games" }, { value: "NieR" }] });
});

it("shows what is left out and why, lets it in again and takes that back, and keeps the order", async () => {
  await show(<MakeFeedPage {...at("/feeds/new/")}/>);
  await type("input:not([type=file])", "NieR");
  await press("New feed about NieR");
  await press("Keep out 0");
  await type("input:not([type=file])", "giveaway");
  await press("Keep out");
  await press("1 left out");
  expect(cards()).toEqual(["GIVEAWAY of a NieR figure"]);
  expect(place.textContent).toContain("You keep out “giveaway”");
  await press("Stop keeping out giveaway");
  expect(place.textContent).toContain("giveaway can come in again.");
  expect(place.textContent).toContain("Nothing is left out.");
  await press("Undo");
  expect(cards()).toEqual(["GIVEAWAY of a NieR figure"]);
  await press("Done");
  await press("Popular");
  expect(api.sent.at(-1)!.body).toMatchObject({ order: "popular", exclude: [{ value: "giveaway" }] });
  await press("Next");
  await press("Make feed");
  expect(api.feeds[0]).toMatchObject({ order: "popular" });
});

it("offers to start again when the order of a popular feed is gone", async () => {
  api.feeds = [{ id: "a", name: "Games", description: null, onHome: false, include: [{ type: "word", value: "NieR" }], exclude: [], order: "popular" }];
  await show(<OwnFeedPage {...at("/feeds/mine/", { id: "a" })}/>);
  await wait(100);
  await press("Show more");
  expect(place.textContent).toContain("The order has changed");
  expect(cards()).toHaveLength(2);
  await press("Start again at the top");
  expect(place.textContent).not.toContain("The order has changed");
  expect(button("Show more")).toBeTruthy();
});

it("gives a feed an avatar and banner of its own, and takes one away", async () => {
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:chosen", revokeObjectURL: () => undefined }));
  const choose = async (label: string, name: string) => {
    const input = place.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
    Object.defineProperty(input, "files", { configurable: true, value: [new File(["x"], name, { type: "image/png" })] });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    await wait(0);
  };
  const uploads = () => api.sent.filter(({ path }) => path === "feeds/mine/pictures");
  const link = "/feeds/pictures/7.x.avatar";
  api.feeds = [{ id: "f1", name: "Games", description: null, onHome: true, avatar: link, banner: null, include: [{ type: "word", value: "NieR" }], exclude: [] }];
  await show(<MakeFeedPage {...at("/feeds/edit/", { id: "f1" })}/>);
  await press("Next");
  expect(place.querySelector("img")!.src).toContain(`/v1${link}`);
  await choose("Add a banner", "broken.png");
  expect(place.querySelector("[role=alert]")!.textContent).toContain("couldn’t be opened");
  // A large one takes a moment: saving waits for it.
  let done = () => undefined as void;
  ready.picture = new Promise((resolve) => { done = resolve; });
  await choose("Add a banner", "sky.png");
  expect((button("Save") as HTMLButtonElement).disabled).toBe(true);
  await act(async () => done());
  await wait(0);
  expect((button("Save") as HTMLButtonElement).disabled).toBe(false);
  expect(place.querySelector("[role=alert]")).toBeNull();
  await press("Remove avatar");
  api.refuse = "Not now";
  await press("Save");
  api.refuse = "";
  await press("Save");
  // The second try didn't send the picture again.
  expect(uploads()).toHaveLength(1);
  expect(api.sent.at(-1)).toMatchObject({ path: "feeds/mine/f1", method: "PATCH", body: { avatar: null, banner: "https://pod.example/me/1.png" } });
});

it("says which list of a saved feed can't be read", async () => {
  api.feeds = [{ id: "a", name: "Games", description: null, onHome: true, include: [{ type: "list", value: LIST, name: "Composers" }, { type: "word", value: "gone" }], exclude: [] }];
  await show(<OwnFeedPage {...at("/feeds/mine/", { id: "a" })}/>);
  await wait(500);
  expect(place.querySelector("[role=status]")!.textContent).toBe("Composers can’t be read right now, so its posts are missing here.");
});

const choose = async (title: string) => { await act(async () => [...place.querySelectorAll("label")].find((one) => one.textContent!.startsWith(title))!.querySelector("input")!.click()); };
const publishing = () => api.sent.filter(({ path }) => path.startsWith("feeds/mine/")).filter(({ path }) => !path.endsWith("posts")).map(({ method, path }) => `${method} ${path}`);

it("publishes a new feed, says before what others will see, and tries again when that is refused", async () => {
  await show(<MakeFeedPage {...at("/feeds/new/")}/>);
  await type("input:not([type=file])", "NieR");
  await press("New feed about NieR");
  await press("Keep out 0");
  await type("input:not([type=file])", "giveaway");
  await press("Keep out");
  await press("Next");
  expect(place.querySelector("textarea")!.value).toBe("Posts about NieR. Keeps out giveaway.");
  expect(place.textContent).not.toContain("Anyone will see");
  await choose("Everyone");
  expect(place.textContent).toContain("Anyone will see its name, description, pictures and what’s in it");
  // What stays out isn't for others, unless the maker writes it there.
  expect(place.querySelector("textarea")!.value).toBe("Posts about NieR.");
  expect(place.textContent).not.toContain("names something you keep out");
  await type("textarea", "NieR, no Giveaway posts");
  expect(place.textContent).toContain("names something you keep out: giveaway.");
  api.refusePublish = "Your account needs an ATProto identity";
  await press("Publish feed");
  // It was made, so the next try changes it.
  expect(nav.goInstead).toHaveBeenCalledWith("/feeds/edit/?id=made&publish=1");
  await act(async () => root.unmount());
  await show(<MakeFeedPage {...at("/feeds/edit/", { id: "made", publish: "1" })}/>);
  expect(place.querySelector("[role=alert]")!.textContent).toBe("Saved, but only you can see it. Your account needs an ATProto identity");
  api.refusePublish = "";
  await press("Publish feed");
  expect(publishing()).toEqual(["POST feeds/mine/made/publish", "PATCH feeds/mine/made", "POST feeds/mine/made/publish"]);
  expect(nav.goBackToOpener).toHaveBeenCalled();
});

it("takes a published feed back before anything else in it is changed", async () => {
  api.feeds = [{ id: "a", name: "Games", description: "Posts about NieR.", onHome: true, publishedAs: "at://did:plc:me/app.bsky.feed.generator/a", include: [{ type: "word", value: "NieR" }], exclude: [{ type: "word", value: "giveaway" }] }];
  await show(<OwnFeedPage {...at("/feeds/mine/", { id: "a" })}/>);
  expect(place.textContent).toContain("Everyone can see it");
  expect(button("Share")).toBeTruthy();
  await act(async () => root.unmount());
  await show(<MakeFeedPage {...at("/feeds/edit/", { id: "a" })}/>);
  await press("Next");
  await choose("Only me");
  expect(place.textContent).toContain("Everyone who follows it loses it.");
  await press("Save");
  expect(publishing()).toEqual(["DELETE feeds/mine/a/publish", "PATCH feeds/mine/a"]);
});

it("shows others what is in a published feed, and lets them build on it", async () => {
  const uri = "at://did:plc:ann/app.bsky.feed.generator/1";
  await show(<FeedPage {...at("/feed/", { uri })}/>);
  await wait(100);
  expect(place.querySelector("img[src*=sky]")).toBeTruthy();
  expect(button("Follow feed")).toBeTruthy();
  await press("What’s in it");
  expect(chips()).toEqual(["NieR", expect.stringContaining("Theo Marsh")]);
  await press("Build on it");
  expect(nav.go).toHaveBeenCalledWith(`/feeds/new/?${new URLSearchParams({ from: uri })}`);
  await act(async () => root.unmount());
  await show(<MakeFeedPage {...at("/feeds/new/", { from: uri })}/>);
  expect(chips()).toHaveLength(2);
  expect(place.textContent).toContain("Only you can see it");
  await act(async () => root.unmount());
  // One made elsewhere has neither.
  await show(<FeedPage {...at("/feed/", { uri: "at://did:plc:ann/app.bsky.feed.generator/elsewhere" })}/>);
  await wait(100);
  expect(button("What’s in it")).toBeUndefined();
  expect(place.querySelector("img[src*=sky]")).toBeNull();
});

const GAMES = { id: "games", name: "Games", description: null, onHome: true, include: [{ type: "word", value: "NieR" }], exclude: [], together: false, order: "newest", publishedAs: null };
const card = (words: string) => [...place.querySelectorAll("article")].find((one) => one.textContent!.includes(words))!;
const menuOf = async (words: string) => { await act(async () => card(words).querySelector("button")!.click()); };

it("says why a post is in a feed, and keeps out what doesn't belong", async () => {
  api.feeds = [GAMES];
  await show(<OwnFeedPage {...at("/feeds/mine/", { id: "games" })}/>);
  await wait(500);
  // Not on the post itself.
  expect(cards()).toEqual(["NieR music", "GIVEAWAY of a NieR figure"]);
  await menuOf("GIVEAWAY");
  await press("Why am I seeing this?");
  const sheet = () => document.querySelector("[role=dialog]");
  expect(sheet()!.textContent).toContain("The post has the word or hashtag in it.");
  await press("Doesn’t belong here");
  expect(sheet()!.textContent).toContain("Everything from did:plc:lena1 recent post");
  // What the feed looks for can't be kept out of it from here.
  await act(async () => { sheet()!.querySelectorAll<HTMLInputElement>("input[type=radio]")[1]!.click(); });
  await type("[role=dialog] input[type=text]", "#nier");
  await press("Keep it out");
  expect(sheet()!.textContent).toContain("“nier” is what this feed looks for.");
  await type("[role=dialog] input[type=text]", "giveaway");
  await press("Keep it out");
  expect(sheet()).toBeNull();
  expect(api.feeds[0]).toMatchObject({ include: GAMES.include, exclude: [{ type: "word", value: "giveaway" }] });
  expect(cards()).toEqual(["NieR music"]);
});

it("adds who wrote a post to a feed, takes them out again, and starts a new feed with them", async () => {
  // Written by Paper, so it goes on saying what is in the feed.
  api.feeds = [{ ...GAMES, description: "Posts about NieR." }];
  await show(<OwnFeedPage {...at("/feeds/mine/", { id: "games" })}/>);
  await wait(500);
  await menuOf("NieR music");
  await press("Add to a feed");
  const row = () => [...document.querySelectorAll<HTMLButtonElement>("[role=dialog] button[aria-pressed]")].find((one) => one.textContent!.includes("Games"))!;
  expect(row().getAttribute("aria-pressed")).toBe("false");
  await act(async () => row().click());
  await wait(500);
  expect(api.feeds[0]!.include).toEqual([{ type: "account", value: "did:plc:ines" }, { type: "word", value: "NieR" }]);
  expect(api.feeds[0]!.description).toBe("Posts about NieR. Also posts by did:plc:ines.");
  expect(row().getAttribute("aria-pressed")).toBe("true");
  await act(async () => row().click());
  await wait(500);
  expect(api.feeds[0]).toMatchObject({ include: GAMES.include, description: "Posts about NieR." });
  await press("New feed");
  expect(nav.go).toHaveBeenCalledWith("/feeds/new/?person=did%3Aplc%3Aines&name=did%3Aplc%3Aines");
});
