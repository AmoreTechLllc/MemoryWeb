// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const onWindow = new EventTarget();
vi.stubGlobal("window", onWindow);
vi.stubGlobal("navigator", {});
vi.mock("./feed", () => ({ FEEDS_STALE_EVENT: "stale" }));
vi.mock("./client", () => ({ MODERATION_CHANGED_EVENT: "moderated" }));
vi.mock("./session", () => ({ subscribeToSession: (onChange: () => void) => onWindow.addEventListener("session", onChange) }));
const { FRESH_MS, KEEP_MS, dropKept, forgetKept, loadKept, peekKept, prefetchKept } = await import("./kept");

beforeEach(() => { vi.useFakeTimers(); forgetKept(); });
afterEach(() => vi.useRealTimers());

it("shows what was loaded, asks again when it is a while old, and drops it later", async () => {
  await loadKept("tag:nba", async () => ["a"]);
  expect(peekKept("tag:nba")).toEqual({ value: ["a"], fresh: true });
  await loadKept("feed", async () => "unavailable");
  dropKept("feed");
  expect(peekKept("feed")).toBeNull();
  vi.advanceTimersByTime(FRESH_MS);
  expect(peekKept("tag:nba")).toEqual({ value: ["a"], fresh: false });
  vi.advanceTimersByTime(KEEP_MS);
  expect(peekKept("tag:nba")).toBeNull();
});

it("asks once for a key that is already loading, and keeps no failure", async () => {
  const load = vi.fn(async () => { throw new Error("no"); });
  const both = [loadKept("k", load), loadKept("k", load)];
  await expect(both[0]).rejects.toThrow("no");
  await expect(both[1]).rejects.toThrow("no");
  expect(load).toHaveBeenCalledTimes(1);
  expect(peekKept("k")).toBeNull();
  expect(await loadKept("k", async () => 1)).toBe(1);
});

it.each(["session", "stale", "moderated"])("forgets everything on %s, also what was still loading", async (event) => {
  await loadKept("done", async () => 1);
  let answer: (value: number) => void = () => undefined;
  const late = loadKept("late", () => new Promise<number>((resolve) => { answer = resolve; }));
  onWindow.dispatchEvent(new Event(event));
  answer(2);
  await late;
  expect([peekKept("done"), peekKept("late")]).toEqual([null, null]);
});

it("loads ahead two at a time, the newest list first, and nothing that is fresh", async () => {
  await loadKept("fresh", async () => 0);
  const started: string[] = [];
  const finish: (() => void)[] = [];
  const entry = (key: string) => ({ key, load: () => { started.push(key); return new Promise<void>((resolve) => finish.push(resolve)); } });
  prefetchKept(["fresh", "a", "b", "c"].map(entry));
  prefetchKept([entry("touched")]);
  expect(started).toEqual(["a", "b"]);
  finish[0]!();
  await vi.advanceTimersByTimeAsync(0);
  expect(started).toEqual(["a", "b", "touched"]);
  finish[1]!(); finish[2]!();
  await vi.advanceTimersByTimeAsync(0);
  expect(started).toEqual(["a", "b", "touched", "c"]);
});

it("loads nothing ahead for people who save data", () => {
  vi.stubGlobal("navigator", { connection: { saveData: true } });
  const load = vi.fn(async () => 1);
  prefetchKept([{ key: "a", load }]);
  expect(load).not.toHaveBeenCalled();
  vi.stubGlobal("navigator", {});
});
