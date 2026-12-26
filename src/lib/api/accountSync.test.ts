import { afterEach, beforeEach, expect, test, vi } from "vitest";

const heard: Record<string, (said: boolean) => void> = {};
const calls = vi.hoisted(() => ({ filters: vi.fn(), labels: vi.fn(async () => true), feeds: vi.fn(), bookmarks: vi.fn(), tags: vi.fn() }));
vi.mock("./accountStream", () => ({ onAccountChange: (what: string, on: (said: boolean) => void) => { heard[what] = on; return () => undefined; } }));
vi.mock("./bookmarks", () => ({ refreshLiveBookmarks: calls.bookmarks }));
vi.mock("./contentLabels", () => ({ reloadLabelSettings: calls.labels }));
vi.mock("./feed", () => ({ markFeedsStale: calls.feeds }));
vi.mock("./followedHashtags", () => ({ refreshFollowedHashtags: calls.tags }));
vi.mock("./keywordFilterSync", () => ({ refreshKeywordFilters: calls.filters }));

import { followAccountChanges } from "./accountSync";
import { noteSent } from "./ownChanges";

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
  vi.stubGlobal("window", globalThis);
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("takes in many changes made elsewhere as one, without waiting for the last of a long row", () => {
  const stop = followAccountChanges();
  for (let i = 0; i < 5; i++) heard.settings!(true);
  vi.advanceTimersByTime(1_000);
  expect([calls.filters, calls.labels, calls.tags, calls.feeds].map((call) => call.mock.calls.length)).toEqual([1, 1, 1, 1]);
  for (let i = 0; i < 12; i++) {
    heard.settings!(true);
    vi.advanceTimersByTime(500);
  }
  expect(calls.feeds).toHaveBeenCalledTimes(2);
  stop();
  vi.advanceTimersByTime(10_000);
  expect(calls.feeds).toHaveBeenCalledTimes(2);
});

test("passes over this device's own change, and leaves the feeds when a change may only have been missed", () => {
  followAccountChanges();
  noteSent("accounts/follow", { method: "POST" });
  heard.settings!(true);
  vi.advanceTimersByTime(20_000);
  expect(calls.filters).not.toHaveBeenCalled();
  heard.settings!(false);
  vi.advanceTimersByTime(1_000);
  expect([calls.filters.mock.calls.length, calls.feeds.mock.calls.length]).toEqual([1, 0]);
});
