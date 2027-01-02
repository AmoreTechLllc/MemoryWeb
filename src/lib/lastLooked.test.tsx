// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AWAY_MIN_MS, awaySince, lookedAt, useAwaySince } from "./lastLooked";

const NOW = Date.parse("2027-01-02T10:00:00Z");
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();
const KEY = "paper-following-looked:7";

test("only a time this device could have kept is one", () => {
  expect(lookedAt(ago(2), NOW)).toBe(NOW - 2 * 3_600_000);
  expect(lookedAt(null, NOW)).toBeNull();
  expect(lookedAt("yesterday-ish", NOW)).toBeNull();
  expect(lookedAt(ago(-1), NOW)).toBeNull();
});

test("an hour or more is time away, less is not", () => {
  expect(awaySince(ago(9), NOW)).toBe(ago(9));
  expect(awaySince(new Date(NOW - AWAY_MIN_MS).toISOString(), NOW)).toBe(new Date(NOW - AWAY_MIN_MS).toISOString());
  expect(awaySince(new Date(NOW - AWAY_MIN_MS + 1).toISOString(), NOW)).toBeNull();
  expect(awaySince(null, NOW)).toBeNull();
  expect(awaySince(ago(-3), NOW)).toBeNull();
});

let root: Root;
let visible = true;
function Home({ user, open }: { user: number | null; open: boolean }) {
  const { since, close } = useAwaySince(user, open);
  return <button onClick={close}>{since ?? "here"}</button>;
}
const shown = () => document.querySelector("button")!.textContent;
const render = (user: number | null, open = true) => act(async () => root.render(<Home user={user} open={open} />));
const show = (now: boolean) => act(async () => {
  visible = now;
  document.dispatchEvent(new Event("visibilitychange"));
});

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  visible = true;
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => (visible ? "visible" : "hidden"));
  localStorage.clear();
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("a first visit has nothing before it, and is kept", async () => {
  await render(7);
  expect(shown()).toBe("here");
  expect(localStorage.getItem(KEY)).toBe(ago(0));
});

test("opening after nine hours says since when, once, until closed", async () => {
  localStorage.setItem(KEY, ago(9));
  await render(7);
  expect(shown()).toBe(ago(9));
  expect(localStorage.getItem(KEY)).toBe(ago(0));
  // Reading on doesn't end it.
  vi.setSystemTime(NOW + 5 * 60_000);
  await act(async () => { window.dispatchEvent(new Event("scroll")); });
  expect(shown()).toBe(ago(9));
  await act(async () => document.querySelector("button")!.click());
  expect(shown()).toBe("here");
});

test("a short break is none", async () => {
  localStorage.setItem(KEY, ago(0.5));
  await render(7);
  expect(shown()).toBe("here");
});

test("the time of leaving is what counts, not that of arriving", async () => {
  await render(7);
  vi.setSystemTime(NOW + 40 * 60_000);
  await show(false);
  expect(localStorage.getItem(KEY)).toBe(new Date(NOW + 40 * 60_000).toISOString());
  // Back 50 minutes after leaving, 90 after arriving: not away.
  vi.setSystemTime(NOW + 90 * 60_000);
  await show(true);
  expect(shown()).toBe("here");
  // And hours later it is.
  await show(false);
  vi.setSystemTime(NOW + 8 * 3_600_000);
  await show(true);
  expect(shown()).toBe(new Date(NOW + 90 * 60_000).toISOString());
});

test("a window left open and unread overnight was away", async () => {
  await render(7);
  vi.setSystemTime(NOW + 9 * 3_600_000);
  await act(async () => { window.dispatchEvent(new Event("pointerdown")); });
  expect(shown()).toBe(ago(0));
});

test("a page opened in the background doesn't count as a visit", async () => {
  localStorage.setItem(KEY, ago(9));
  visible = false;
  await render(7);
  window.dispatchEvent(new Event("pagehide"));
  expect(localStorage.getItem(KEY)).toBe(ago(9));
  await show(true);
  expect(shown()).toBe(ago(9));
});

test("another tab than Following, or no account, keeps nothing", async () => {
  localStorage.setItem(KEY, ago(9));
  await render(7, false);
  expect(shown()).toBe("here");
  expect(localStorage.getItem(KEY)).toBe(ago(9));
  await render(null);
  expect(shown()).toBe("here");
});

test("each account has its own time, and one's time away isn't shown to the other", async () => {
  localStorage.setItem(KEY, ago(9));
  await render(7);
  expect(shown()).toBe(ago(9));
  await render(8);
  expect(shown()).toBe("here");
  expect(localStorage.getItem("paper-following-looked:8")).toBe(ago(0));
});

test("a device that stores nothing shows nothing and doesn't fail", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("denied"); });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("denied"); });
  await render(7);
  expect(shown()).toBe("here");
});
