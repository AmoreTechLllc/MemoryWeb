// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { clearApiSession, saveApiSession } from "./api/session";
import type { MemoryApiSession } from "./api/types";
import { fetchSavedFeeds, setFeedPlace, type SavedFeed } from "./api/savedFeeds";
import { usePinnedFeeds } from "./usePinnedFeeds";

vi.mock("@lingui/core/macro", () => ({ t: (text: TemplateStringsArray) => text.join("") }));
vi.mock("./api/savedFeeds", () => ({ savedFeedType: () => "feed", fetchSavedFeeds: vi.fn(), setFeedPlace: vi.fn() }));

const feed = (value: string): SavedFeed => ({ id: value, type: "feed", value, pinned: true });
const signIn = (id: number) =>
  saveApiSession({ token: `t${id}`, expiresAt: new Date(Date.now() + 3_600_000).toISOString(), user: { id } } as unknown as MemoryApiSession);

let root: Root;
let shown: ReturnType<typeof usePinnedFeeds>;
const show = (feeds: typeof shown) => {
  shown = feeds;
};
function Screen({ onRender }: { onRender: typeof show }) {
  onRender(usePinnedFeeds());
  return null;
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.mocked(setFeedPlace).mockReset();
  vi.mocked(fetchSavedFeeds).mockReset().mockResolvedValueOnce([feed("first")]).mockResolvedValue([feed("second")]);
  signIn(1);
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(createElement(Screen, { onRender: show })));
});
afterEach(async () => {
  await act(async () => root.unmount());
  clearApiSession();
  vi.unstubAllGlobals();
});

it("puts a feed back when its save fails", async () => {
  vi.mocked(setFeedPlace).mockRejectedValue(new Error("offline"));
  await act(async () => shown.follow("first", false));
  expect(shown.followed).toEqual(["first"]);
  expect(shown.error).toContain("couldn't be removed");
});

it("leaves the next account's feeds alone when the last one's save fails", async () => {
  let fail: (reason: Error) => void = () => {};
  vi.mocked(setFeedPlace).mockReturnValue(new Promise((...[, reject]) => (fail = reject)));
  await act(async () => void shown.follow("new", true));
  await act(async () => signIn(2));
  expect(shown.followed).toEqual(["second"]);
  await act(async () => fail(new Error("offline")));
  expect(shown.followed).toEqual(["second"]);
  expect(shown.loaded).toBe(true);
  expect(shown.error).toBeNull();
});

it("never sends a waiting change as the next account", async () => {
  let finish: (items: SavedFeed[]) => void = () => {};
  vi.mocked(setFeedPlace).mockReturnValue(new Promise((resolve) => (finish = resolve)));
  await act(async () => void shown.follow("one", true));
  await act(async () => void shown.follow("two", true));
  await act(async () => signIn(2));
  await act(async () => finish([feed("one")]));
  expect(setFeedPlace).toHaveBeenCalledTimes(1);
  expect(shown.followed).toEqual(["second"]);
});
