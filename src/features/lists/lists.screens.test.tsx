// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Post } from "../../lib/api/types";

type Raw = Record<string, unknown>;
type Sent = { path: string; method: string; body: Raw };
const api = vi.hoisted(() => ({ sent: [] as Sent[], lists: [] as Raw[], members: {} as Record<string, string[]>, saved: [] as Raw[], refuse: "" }));
const PUBLIC = "at://did:plc:ann/app.bsky.graph.list/9";
const POD = "https://pod.example/me/data/people-lists/";
const person = (id: string) => ({ id, name: id === "did:plc:theo" ? "Theo Marsh" : "Ines Duarte", handle: id === "did:plc:theo" ? "theo.example" : "ines.example", avatar: null });
vi.mock("../../lib/api/client", async (original) => {
  const real = await original<typeof import("../../lib/api/client")>();
  const shown = (list: Raw) => ({ ...list, memberCount: api.members[list.id as string]!.length, people: api.members[list.id as string]!.map(person) });
  return {
    ...real,
    apiRequest: async (path: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) as Raw : {};
      api.sent.push({ path, method, body });
      const [route, query] = path.split("?");
      const asked = new URLSearchParams(query);
      if (route === "explore/people") return { data: [{ ...person("did:plc:ines"), protocol: "at", avatarUrl: null }, { id: "https://b.example/c/x", name: "A group", group: true }] };
      if (route === "feeds/sources") return { data: [] };
      if (route === "feeds/saved") {
        if (method === "POST") api.saved = [...api.saved.filter(({ value }) => value !== body.value), ...(body.remove ? [] : [{ id: "1", type: body.type, value: body.value, pinned: body.pinned }])];
        return { data: { items: api.saved } };
      }
      if (route === "feeds/mine/posts") return { items: [{ atUri: "at://did:plc:theo/app.bsky.feed.post/1", source: "atproto", content: "A post by Theo", authorName: "Theo Marsh", authorId: "did:plc:theo", createdAt: new Date().toISOString() }], hasMore: false, nextCursor: null };
      if (route === "lists/search") return { data: asked.get("q") === "nothing" ? [] : [{ uri: PUBLIC, name: "Game composers", description: "They write music", by: "@ann.example", avatar: null, members: 12 }] };
      if (route === "lists/view") {
        const uri = asked.get("uri")!;
        if (uri === PUBLIC) return { data: { uri, atprotoUri: uri, id: null, name: "Game composers", description: null, isPublic: true, isMine: false, creator: { id: "did:plc:ann", name: "Ann", handle: "ann.example", avatar: null }, avatar: null, members: 2, people: asked.get("from") ? [person("did:plc:ines")] : [person("did:plc:theo")] }, next: asked.get("from") ? null : 1 };
        const list = api.lists.find((one) => one.uri === uri);
        if (!list) throw new real.MemoryApiRequestError("No such list", 404, "LIST_NOT_FOUND");
        return { data: { ...shown(list), isMine: true, creator: { id: "https://pod.example/me", name: "Me", handle: "me", avatar: null }, avatar: null, members: api.members[list.id as string]!.length }, next: null };
      }
      if (!route!.startsWith("lists/mine")) return { data: [] };
      const id = route!.split("/")[2];
      if (method === "GET") return { data: { max: 50, lists: api.lists.map((list) => ({ ...shown(list), hasMember: api.members[list.id as string]!.includes(asked.get("member") ?? "") })) } };
      if (api.refuse) throw new real.MemoryApiRequestError(api.refuse, 503, "LIST_STILL_PUBLIC");
      if (method === "DELETE") { api.lists = api.lists.filter((list) => list.id !== id); return { data: { deleted: true } }; }
      if (route!.endsWith("/people")) {
        const [add, remove] = [body.add, body.remove].map((some) => ((some ?? []) as { value: string }[]).map(({ value }) => value));
        api.members[id!] = [...add!, ...api.members[id!]!.filter((one) => !remove!.includes(one))];
        return { data: shown(api.lists.find((list) => list.id === id)!) };
      }
      const list: Raw & { id: string } = { ...(api.lists.find((one) => one.id === id) as Raw & { id: string } | undefined ?? { id: "made", uri: `${POD}made`, atprotoUri: null }), ...body };
      api.members[list.id] ??= [];
      api.lists = [...api.lists.filter((one) => one.id !== list.id), list];
      return { data: shown(list) };
    },
  };
});
vi.mock("../../components/Screen", () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("../../components/PostCard", () => ({ default: ({ post }: { post: Post }) => <article>{post.text}</article> }));
vi.mock("../../components/ui/Icon", () => ({ default: () => null }));
const said = vi.hoisted(() => vi.fn());
vi.mock("../../lib/toast", () => ({ toast: said }));
const nav = vi.hoisted(() => ({ go: vi.fn(), goBackToOpener: vi.fn() }));
vi.mock("../../lib/nav", async (original) => ({ ...(await original<object>()), ...nav }));
const { clearApiSession, saveApiSession } = await import("../../lib/api/session");
const { default: ListsPage } = await import("./ListsPage");
const { default: ListPage } = await import("./ListPage");
const { default: AddToList } = await import("./AddToList");

let root: Root;
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const show = async (page: ReactNode) => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<I18nProvider i18n={i18n}>{page}</I18nProvider>));
  await wait(10);
};
const list = (uri: string, tab = "") => <ListPage f7route={{ query: { uri, tab } } as unknown as Parameters<typeof ListPage>[0]["f7route"]}/>;
const button = (name: string) => [...document.querySelectorAll("button")].find((one) => (one.getAttribute("aria-label") ?? one.textContent!.trim()) === name)!;
const press = async (name: string) => { expect(button(name), name).toBeTruthy(); await act(async () => button(name).click()); await wait(500); };
const type = async (field: string, text: string) => {
  await act(async () => {
    const input = document.querySelector<HTMLInputElement>(field)!;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await wait(500);
};
const text = () => document.body.textContent!;
const changes = () => api.sent.filter(({ method, path }) => method !== "GET" && path !== "feeds/mine/posts").map(({ path, method, body }) => [method, path, body]);

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  localStorage.clear();
  Object.assign(api, { sent: [], saved: [], refuse: "", lists: [{ id: "a", uri: `${POD}a`, name: "Friends of the shop", description: null, isPublic: false, atprotoUri: null }], members: { a: ["did:plc:theo"] } });
  said.mockClear();
  nav.go.mockClear();
  nav.goBackToOpener.mockClear();
  saveApiSession({ token: "t", expiresAt: new Date(Date.now() + 3_600_000).toISOString(), user: { id: 1, name: "Me", webId: "https://pod.example/me", atprotoDid: "did:plc:me" } } as unknown as Parameters<typeof saveApiSession>[0]);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  clearApiSession();
  vi.useRealTimers();
});

it("shows the account's lists and makes one, private unless it is made public", async () => {
  await show(<ListsPage/>);
  expect(text()).toContain("Friends of the shop1 member·Only you");
  await press("New list");
  await press("Create list");
  expect(text()).toContain("Give the list a name first.");
  await type("form input", "Composers");
  await press("Create list");
  expect(changes()).toEqual([["POST", "lists/mine", { name: "Composers", description: "", isPublic: false }]]);
  expect(nav.go).toHaveBeenCalledWith(`/lists/view/?${new URLSearchParams({ uri: `${POD}made`, tab: "people" })}`);
});

it("finds public lists by name, and follows one onto Home", async () => {
  await show(<ListsPage/>);
  await type("input", "composers");
  expect(text()).toContain("Game composersby @ann.example12 members");
  await press("Follow Game composers");
  expect(changes()).toEqual([["POST", "feeds/saved", { type: "list", value: PUBLIC, pinned: true }]]);
  await type("input", "nothing");
  expect(text()).toContain("No public list has those words");
  await type("input", "");
  expect(text()).toContain("Game composersby Ann2 members");
});

it("shows someone else's list with its posts and all its people, and nothing to change", async () => {
  await show(list(PUBLIC));
  expect(document.querySelector("article")!.textContent).toBe("A post by Theo");
  expect(api.sent.find(({ path }) => path === "feeds/mine/posts")!.body.include).toEqual([{ type: "list", value: PUBLIC }]);
  await press("People 2");
  await press("Show more");
  expect(text()).toContain("Theo Marsh@theo.example");
  expect(text()).toContain("Ines Duarte@ines.example");
  expect(button("Take Theo Marsh off the list")).toBeUndefined();
  await press("More");
  expect([...document.querySelectorAll("[role=menuitem]")].map((item) => item.textContent)).toEqual(["Make a feed with it", "Share"]);
});

it("puts people on a list of the account's own and takes them off, with a way back", async () => {
  await show(list(`${POD}a`, "people"));
  await type("input", "ines");
  // A community isn't a person.
  expect(text()).not.toContain("A group");
  await press("Add Ines Duarte");
  expect(button("People 2")).toBeTruthy();
  await press("Take Theo Marsh off the list");
  expect(button("People 1")).toBeTruthy();
  await press("Undo");
  expect(changes().map(([, , body]) => body)).toEqual([
    { add: [{ value: "did:plc:ines", handle: "ines.example" }] }, { remove: [{ value: "did:plc:theo", handle: "theo.example" }] }, { add: [{ value: "did:plc:theo", handle: "theo.example" }] },
  ]);
  // Looking at the posts in between doesn't bring back who was taken off.
  await press("Take Ines Duarte off the list");
  await press("Posts");
  await press("People 1");
  expect(button("Take Theo Marsh off the list")).toBeTruthy();
  expect(button("Take Ines Duarte off the list")).toBeUndefined();
});

it("says why a list couldn't be made private, and changes nothing then", async () => {
  Object.assign(api.lists[0]!, { isPublic: true, atprotoUri: "at://did:plc:me/app.bsky.graph.list/a" });
  await show(list(`${POD}a`));
  expect(text()).toContain("Everyone can see it");
  expect(text()).toContain("It comes up in searches once 5 people are on it");
  await press("Edit");
  await act(async () => document.querySelector<HTMLInputElement>("input[type=radio]")!.click());
  api.refuse = "The public copy can't be removed right now";
  await press("Save");
  expect(document.querySelector("[role=dialog] [role=alert]")!.textContent).toBe(api.refuse);
  api.refuse = "";
  await press("Save");
  expect(document.querySelector("[role=dialog]")).toBeNull();
  expect(text()).toContain("Only you can see it");
});

it("deletes a list after asking, and takes it off Home", async () => {
  const copy = "at://did:plc:me/app.bsky.graph.list/a";
  Object.assign(api.lists[0]!, { isPublic: true, atprotoUri: copy });
  api.saved = [{ id: "1", type: "list", value: copy, pinned: true }];
  await show(list(`${POD}a`));
  expect(button("On Home")).toBeTruthy();
  await press("More");
  await press("Delete list");
  expect(changes()).toEqual([]);
  await press("Delete list");
  expect(changes()).toEqual([["DELETE", "lists/mine/a", {}], ["POST", "feeds/saved", { type: "list", value: copy, remove: true }]]);
  expect(nav.goBackToOpener).toHaveBeenCalledWith("/lists/");
});

it("says so when a list is gone", async () => {
  await show(list(`${POD}gone`));
  expect(text()).toContain("This list no longer exists, or only its maker can see it.");
});

it("puts a person on lists from a menu, also on a new one", async () => {
  const close = vi.fn();
  await show(<AddToList person={{ id: "did:plc:ines", name: "Ines Duarte", handle: "@ines.example" }} onClose={close}/>);
  const row = () => document.querySelector<HTMLButtonElement>("[aria-pressed]")!;
  expect(row().getAttribute("aria-pressed")).toBe("false");
  await act(async () => row().click());
  await wait(10);
  expect(row().getAttribute("aria-pressed")).toBe("true");
  expect(row().textContent).toContain("2 members");
  await press("New list");
  await type("form input", "Musicians");
  await press("Create list");
  expect(changes().map(([method, path]) => `${method} ${path}`)).toEqual(["POST lists/mine/a/people", "POST lists/mine", "POST lists/mine/made/people"]);
  expect(close).toHaveBeenCalled();
  expect(said).toHaveBeenCalledWith("Ines Duarte is on Musicians");
});
