// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ account: "fr" as string | null, chosen: null as string | null }));
vi.mock("../api/client", () => ({ apiRequest: async () => ({ data: { language: state.account } }) }));
vi.mock("../api/session", () => ({ readApiSession: () => ({}) }));
vi.mock("./language", () => ({
  chosenLanguage: () => state.chosen,
  currentLanguage: () => "en",
  storeLanguage: () => false, // No reload in this test.
  supported: (language: string | null) => language,
}));

const { followAccountLanguage } = await import("./accountLanguage");

beforeEach(() => {
  state.account = "fr";
  state.chosen = null;
});

const tells = async (signal = new AbortController().signal) => {
  const before = vi.fn();
  await followAccountLanguage(signal, before);
  return before.mock.calls.length;
};

it("says so before Paper opens again in the account's language, and only then", async () => {
  expect(await tells()).toBe(1);
  state.account = "en";
  expect(await tells()).toBe(0);
  state.account = null;
  expect(await tells()).toBe(0);
  state.account = "fr";
  expect(await tells(AbortSignal.abort())).toBe(0);
  state.chosen = "es";
  expect(await tells()).toBe(0);
});
