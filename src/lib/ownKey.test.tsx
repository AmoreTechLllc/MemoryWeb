// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";

/** What is on screen while it isn't known whether the person has a key somewhere. */

class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const vault = { up: false, asked: 0 };
vi.mock("./api/client", () => ({
  MemoryApiRequestError: ApiError,
  apiRequest: async () => {
    vault.asked++;
    throw vault.up ? new ApiError("none", 404, "NOT_FOUND") : new ApiError("down", 502, "PROVIDER_UNAVAILABLE");
  },
}));
vi.mock("./api/session", () => ({ readApiSession: () => ({ user: { id: 1, webId: "https://pod.test/alice" } }), subscribeToSession: () => () => undefined }));
vi.mock("./e2ee/client", () => ({ deviceRecoveryKey: async () => null }));
const { ownKeyStore } = await import("./ownKey");

afterEach(() => vi.useRealTimers());

test("many posts ask once, and what waits on screen is asked again by itself", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  const keys = ownKeyStore<string, string>({ database: "test", label: "test", item: "settings:test", inUse: () => "in use" });
  const Post = () => <i>{keys.use()?.kept ?? "unknown"}</i>;
  const place = document.createElement("div");
  const root = createRoot(place);
  await act(async () => root.render(<><Post/><Post/><Post/></>));
  await vi.waitFor(async () => { await act(async () => undefined); expect(place.textContent).toBe("laterlaterlater"); });
  expect(vault.asked).toBe(1);
  vault.up = true;
  await act(async () => { vi.advanceTimersByTime(60_000); });
  await vi.waitFor(async () => { await act(async () => undefined); expect(place.textContent).toBe("devicedevicedevice"); });
  expect(vault.asked).toBe(2);
  // Known: it isn't asked every minute.
  await act(async () => { vi.advanceTimersByTime(300_000); });
  expect(vault.asked).toBe(2);
  act(() => root.unmount());
});
