// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TranslationStatus } from "../lib/api/translation";

const LIBRE = { id: "libretranslate", name: "LibreTranslate", url: "https://libretranslate.com" };
const server = vi.hoisted(() => vi.fn());
vi.mock("../lib/api/translation", () => ({
  translateTexts: server,
  useTranslationStatus: (): TranslationStatus => ({ available: true, service: LIBRE, providerService: LIBRE, own: null, onPod: null, held: null }),
}));
const { default: InYourLanguage } = await import("./InYourLanguage");
const { storeSetting } = await import("../lib/settings");
const { TRANSLATION_KEY } = await import("../lib/translation/settings");
const { forgetTranslations } = await import("../lib/translation/translate");

let root: Root;
let box: HTMLElement;
const ABOUT = "Menschen, die über Wissenschaft und Forschung in Deutschland schreiben";
const show = async (text: string, hint?: string) => {
  await act(async () => root.render(<I18nProvider i18n={i18n}><InYourLanguage text={text} hint={hint}/></I18nProvider>));
  // The guess's data, then the texts that go out together.
  for (let round = 0; round < 10; round += 1) await act(async () => { await new Promise((done) => setTimeout(done, 20)); });
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("IntersectionObserver", class {
    private seen: (entries: { isIntersecting: boolean }[]) => void;
    constructor(seen: (entries: { isIntersecting: boolean }[]) => void) { this.seen = seen; }
    observe() { this.seen([{ isIntersecting: true }]); }
    disconnect() {}
  });
  forgetTranslations();
  server.mockReset().mockImplementation(async (texts: string[]) => ({ service: LIBRE, translations: texts.map(() => ({ text: "Science people", source: "de" })) }));
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
  localStorage.clear();
  vi.unstubAllGlobals();
});

test("a pack's name is translated by what its description is written in, and says so", async () => {
  storeSetting(TRANSLATION_KEY, JSON.stringify({ auto: true }));
  await show("Forscher", ABOUT);
  expect(server).toHaveBeenCalledWith(["Forscher"], "en", "de");
  expect(box.textContent).toContain("Science people");
  expect(box.querySelector("[role=img]")?.getAttribute("aria-label")).toBe("Translated from German");
});

test("nothing is sent while translation by itself is off, or for a language they read", async () => {
  storeSetting(TRANSLATION_KEY, JSON.stringify({ auto: false }));
  await show("Forscher", ABOUT);
  expect(box.textContent).toBe("Forscher");
  storeSetting(TRANSLATION_KEY, JSON.stringify({ auto: true, reads: ["en", "de"] }));
  await show("Forscherinnen", ABOUT);
  expect(box.textContent).toBe("Forscherinnen");
  expect(server).not.toHaveBeenCalled();
});

test("the original stays when the service fails", async () => {
  storeSetting(TRANSLATION_KEY, JSON.stringify({ auto: true }));
  server.mockRejectedValue(new Error("away"));
  await show("Forscher", ABOUT);
  expect(box.textContent).toBe("Forscher");
});

test("a text that comes back unchanged stays as it is, without a globe", async () => {
  storeSetting(TRANSLATION_KEY, JSON.stringify({ auto: true }));
  server.mockImplementation(async (texts: string[]) => ({ service: LIBRE, translations: texts.map((text) => ({ text, source: "de" })) }));
  await show("Forscher", ABOUT);
  expect(server).toHaveBeenCalledTimes(1);
  expect(box.textContent).toBe("Forscher");
  expect(box.querySelector("[role=img]")).toBeNull();
});
