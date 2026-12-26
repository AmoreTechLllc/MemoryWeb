import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { changedHereLately, noteSent } from "./ownChanges";

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => vi.useRealTimers());

test("knows a change this device just made, for a while", () => {
  noteSent("at/moderation/labels", {});
  noteSent("chat/e2ee/vault", { method: "PUT", body: JSON.stringify({ item: { kind: "history" } }) });
  expect(changedHereLately("settings")).toBe(false);
  noteSent("accounts/follow", { method: "POST" });
  expect([changedHereLately("settings"), changedHereLately("bookmarks")]).toEqual([true, false]);
  vi.advanceTimersByTime(10_000);
  expect(changedHereLately("settings")).toBe(false);
  noteSent("chat/e2ee/vault", { method: "PUT", body: JSON.stringify({ item: { itemKey: "a", kind: "filters" } }) });
  noteSent("/bookmarks", { method: "DELETE" });
  expect([changedHereLately("settings"), changedHereLately("bookmarks")]).toEqual([true, true]);
});
