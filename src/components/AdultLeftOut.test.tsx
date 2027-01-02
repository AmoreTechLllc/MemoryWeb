// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ settings: null as null | { adultContentEnabled: boolean; settingsUrl: string }, answer: {} as object, go: vi.fn() }));
vi.mock("../lib/api/contentLabels", async (original) => ({
  ...(await original<object>()),
  useContentLabelSettings: () => ({ signedIn: true, settings: state.settings }),
}));
vi.mock("../lib/nav", async (original) => ({ ...(await original<object>()), go: state.go }));
vi.mock("../lib/api/client", async (original) => ({ ...(await original<object>()), apiRequest: async () => state.answer }));
const { AdultLeftOut } = await import("./ContentLabels");
const { searchFeeds } = await import("../lib/api/feeds");
const { searchStarterPacks } = await import("../lib/api/starterPacks");

let root: Root;
const show = () => act(async () => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  root.render(<I18nProvider i18n={i18n}><AdultLeftOut>Feeds for adults are hidden.</AdultLeftOut></I18nProvider>);
});
beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); state.go.mockClear(); });
afterEach(async () => {
  await act(async () => root?.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

it("sends someone with adult content off to the Pod's settings", async () => {
  state.settings = { adultContentEnabled: false, settingsUrl: "https://pod.example/settings" };
  await show();
  expect(document.body.textContent).toContain("Feeds for adults are hidden.");
  expect(document.body.textContent).toContain("pod.example");
  expect(document.querySelector("button")).toBeNull();
});

it("sends someone whose own filters hide them to Paper's settings", async () => {
  state.settings = { adultContentEnabled: true, settingsUrl: "https://pod.example/settings" };
  await show();
  expect(document.body.textContent).toContain("Your content filters hide them.");
  await act(async () => document.querySelector("button")!.click());
  expect(state.go).toHaveBeenCalledWith("/settings/");
});

it("says nothing was hidden when an older API doesn't tell", async () => {
  state.answer = { data: [], packs: [], nextCursor: null };
  expect((await searchFeeds("art")).adultLeftOut).toBe(false);
  expect((await searchStarterPacks("art")).adultLeftOut).toBe(false);
  state.answer = { data: [], packs: [], nextCursor: null, adultLeftOut: true };
  expect((await searchFeeds("art")).adultLeftOut).toBe(true);
  expect((await searchStarterPacks("art")).adultLeftOut).toBe(true);
});
