// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

let signedIn = true;
const filter = { id: "f1", word: "spoiler", group: "", action: "drop", reach: 0, terms: [], scope: "Text and tags", expires: "Never", paused: false, whole: true, contexts: ["Discover"] };
vi.mock("../../components/Screen", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("../../components/Pageheader", () => ({ default: () => null }));
vi.mock("../../lib/api/keywordFilterSync", () => ({
  useKeywordFilterList: () => ({ filters: [filter], setFilters: () => true, signedIn, status: "ready", error: null, saving: false, busy: false, retry() {}, privacy: null, sharing: false, canShare: true, readableLeft: 0, setSharing() {} }),
}));
const { default: KeywordFiltersPage } = await import("./KeywordFiltersPage");

let root: Root;
let page: HTMLElement;
const show = () => act(async () => root.render(<I18nProvider i18n={i18n}><KeywordFiltersPage/></I18nProvider>));
const tap = (label: string) => act(async () => [...document.querySelectorAll("button")].find((one) => (one.getAttribute("aria-label") ?? one.textContent)?.endsWith(label))!.click());

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  i18n.loadAndActivate({ locale: "en", messages: {} });
  page = document.body.appendChild(document.createElement("div"));
  root = createRoot(page);
});
afterEach(async () => { await act(async () => root.unmount()); page.remove(); vi.unstubAllGlobals(); });

it("shows the made-up suggestions only without an account", async () => {
  signedIn = true;
  await show();
  expect(page.textContent).not.toContain("accounts you muted");
  signedIn = false;
  await show();
  expect(page.textContent).toContain("accounts you muted");
});

it("opens the filter and the undo above the page, where the sidebar can't cover them", async () => {
  await show();
  await tap("New");
  const sheet = document.querySelector('[role="dialog"]');
  expect(sheet).not.toBeNull();
  expect(page.contains(sheet)).toBe(false);
  await tap("Cancel");
  await tap("Delete spoiler");
  const undo = [...document.querySelectorAll('[role="status"]')].find((one) => one.textContent?.includes("Undo"));
  expect(undo).toBeDefined();
  expect(page.contains(undo!)).toBe(false);
});
