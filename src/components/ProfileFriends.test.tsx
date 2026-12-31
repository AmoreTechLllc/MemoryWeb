// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { useFriends, type Friend, type FriendsPage } from "../lib/api/friends";
import { noteFollow } from "../lib/api/follows";

const { apiRequest, go } = vi.hoisted(() => ({ apiRequest: vi.fn(), go: vi.fn() }));
vi.mock("../lib/api/client", async (original) => ({ ...await original<object>(), apiRequest }));
vi.mock("../lib/nav", () => ({ go }));
const { default: ProfileFriends } = await import("./ProfileFriends");
const { moved } = await import("../lib/moved");

const friend = (n: number, yours = false): Friend => ({ id: `https://social.example/p${n}`, name: `Person ${n}`, handle: `@p${n}@social.example`, avatarUrl: null, yours });
const friends = Array.from({ length: 20 }, (_, n) => friend(n));
const page = (over: Partial<FriendsPage> = {}): FriendsPage => ({ top: [], items: friends, cursor: null, total: 20, more: false, shared: 0, ...over });

let root: Root;
beforeAll(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("CSS", { supports: () => true });
});
beforeEach(() => {
  apiRequest.mockReset().mockResolvedValue({ data: {} });
  go.mockReset();
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
});
const show = (given: FriendsPage | null, own = false) =>
  act(async () => root.render(<I18nProvider i18n={i18n}><ProfileFriends page={given} account={own ? null : "https://social.example/ada"} own={own} first="Ada" /></I18nProvider>));
const section = () => document.querySelector("section");
const sheet = () => document.querySelector("[role=dialog]")!;
const button = (within: Element, match: (button: HTMLButtonElement) => boolean) => [...within.querySelectorAll("button")].find(match)!;
const press = (target: HTMLElement) => act(async () => target.click());
const row = (n: number) => button(sheet(), (found) => found.textContent!.includes(`@p${n}@`));

it("shows nothing for someone without friends, or while they aren't known", async () => {
  await show(null);
  expect(section()).toBeNull();
  await show(page({ items: [], total: 0 }));
  expect(section()).toBeNull();
});

it("shows a row of friends until top ones are picked, then all of those in their order", async () => {
  await show(page());
  expect(section()!.querySelectorAll("li")).toHaveLength(4);
  await show(page({ top: [...friends.slice(4)].reverse() }));
  expect(section()!.querySelectorAll("li")).toHaveLength(16);
  expect(section()!.querySelector("li")!.textContent).toContain("Person 19");
});

it("offers changing them only on your own profile", async () => {
  await show(page());
  expect(section()!.querySelectorAll("[aria-haspopup=dialog]")).toHaveLength(1);
  await show(page(), true);
  expect(section()!.querySelectorAll("[aria-haspopup=dialog]")).toHaveLength(2);
});

it("keeps at most 16, and saves them in order with who sees them", async () => {
  await show(page({ top: friends.slice(0, 15), visibility: "friends" }), true);
  await press(button(section()!, (found) => found.getAttribute("aria-haspopup") === "dialog"));
  expect(row(16).disabled).toBe(false);
  await press(row(16));
  expect(sheet().querySelectorAll("[data-friend]")).toHaveLength(16);
  expect(row(17).disabled).toBe(true);
  await press(row(0));
  expect(row(17).disabled).toBe(false);
  await press(button(sheet(), (found) => found.classList.contains("bg-accent") && !found.hasAttribute("aria-pressed")));
  const [path, sent] = apiRequest.mock.calls[0];
  expect(path).toBe("friends/top");
  expect(JSON.parse(sent.body)).toEqual({ top: [...friends.slice(1, 15), friends[16]].map(({ id }) => id), visibility: "friends" });
  expect(document.querySelector("[role=dialog]")).toBeNull();
});

it("stays open and says so when saving fails", async () => {
  apiRequest.mockRejectedValue(new Error("offline"));
  await show(page({ top: friends.slice(0, 2), visibility: "everyone" }), true);
  await press(button(section()!, (found) => found.getAttribute("aria-haspopup") === "dialog"));
  await press(button(sheet(), (found) => found.classList.contains("bg-accent") && !found.hasAttribute("aria-pressed")));
  expect(sheet().querySelector("[role=alert]")).not.toBeNull();
  expect(sheet().querySelectorAll("[data-friend]")).toHaveLength(2);
});

it("moves one item and leaves the rest in order", () => {
  expect(moved([1, 2, 3, 4], 0, 2)).toEqual([2, 3, 1, 4]);
  expect(moved([1, 2, 3, 4], 3, 0)).toEqual([4, 1, 2, 3]);
  expect(moved([1, 2], 1, 2)).toEqual([1, 2]);
});

it("keeps changes when the page beside the sheet is tapped", async () => {
  await show(page({ top: friends.slice(0, 2) }), true);
  await press(button(section()!, (found) => found.textContent === "Edit"));
  await press(row(5));
  await press(sheet().parentElement!);
  expect(sheet()).not.toBeNull();
  await press(row(5));
  await press(sheet().parentElement!);
  expect(document.querySelector("[role=dialog]")).toBeNull();
});

it("shows more of what a search found, and only of that search", async () => {
  vi.useFakeTimers();
  try {
    apiRequest.mockImplementation(async (path: string) => ({ data: path.includes("cursor=60") ? page({ items: [friend(31)] }) : page({ items: [friend(30)], cursor: "60" }) }));
    await show(page());
    await press(button(section()!, (found) => found.getAttribute("aria-haspopup") === "dialog"));
    const input = sheet().querySelector("input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "person 3");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(sheet().querySelectorAll("li")).toHaveLength(1);
    await press(button(sheet(), (found) => found.textContent === "Show more"));
    expect(apiRequest.mock.calls.at(-1)![0]).toContain("cursor=60&q=person+3");
    expect(sheet().querySelectorAll("li")).toHaveLength(2);
    expect(button(sheet(), (found) => found.textContent === "Show more")).toBeUndefined();
  } finally {
    vi.useRealTimers();
  }
});

it("reads the friends again once after a follow or unfollow", async () => {
  apiRequest.mockResolvedValue({ data: page() });
  const Reader = () => <>{useFriends("https://social.example/ada", 1)?.total}</>;
  await act(async () => root.render(<Reader />));
  expect(apiRequest).toHaveBeenCalledTimes(1);
  await act(async () => { for (const id of ["https://social.example/bo", "did:plc:bo"]) noteFollow(id, { following: false, requested: false }); });
  expect(apiRequest).toHaveBeenCalledTimes(2);
});
