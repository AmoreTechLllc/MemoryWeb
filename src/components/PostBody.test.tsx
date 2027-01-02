// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { clearApiSession, saveApiSession } from "../lib/api/session";
import { storeSetting } from "../lib/settings";
import { TRANSLATION_KEY } from "../lib/translation/settings";
import { forgetTranslations } from "../lib/translation/translate";
import PostBody from "./PostBody";

const HYMT = { id: "hymt", name: "Hy-MT3", url: "https://huggingface.co/tencent/Hy-MT3-1.8B" };
const LIBRE = { id: "libretranslate", name: "LibreTranslate", url: "https://libretranslate.com" };
const GERMAN = "Heute war ein wirklich schöner Tag am See";
const pod = vi.hoisted(() => ({ service: null as unknown, translations: [] as unknown[], asked: [] as unknown[] }));
// The person's own key needs the browser's key store: they have none.
vi.mock("../lib/translation/ownService", async (original) => ({
  ...(await original<typeof import("../lib/translation/ownService")>()),
  translationKeys: { use: () => NONE, open: async () => null },
}));
const NONE = vi.hoisted(() => ({ own: null, kept: null }));

let root: Root;
let box: HTMLElement;
let account = 0;
const show = async (text: string, lang = "de") => {
  await act(async () => root.render(<I18nProvider i18n={i18n}><PostBody translatable brief text={text} lang={lang} className="whitespace-pre-line"/></I18nProvider>));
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
  Object.assign(pod, { service: HYMT, translations: [{ text: "Today was a really lovely day at the lake", source: "de" }], asked: [] });
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit = {}) => {
    if (init.method === "POST") {
      pod.asked.push(JSON.parse(init.body as string));
      return Response.json({ data: { service: HYMT, translations: pod.translations } });
    }
    return Response.json({ data: { available: true, service: pod.service, providerService: pod.service, own: null } });
  }));
  forgetTranslations();
  // Another account each time, so that the Pod is asked afresh.
  account += 1;
  saveApiSession({ token: "t", expiresAt: new Date(Date.now() + 3_600_000).toISOString(), user: { id: account, name: "a", email: "a@a.example", webId: "https://pod.example/a", providerEndpoint: "https://pod.example", atprotoDid: null, atprotoHandle: null } });
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
  clearApiSession();
  localStorage.clear();
  vi.unstubAllGlobals();
});

test("a post is translated by itself by the Pod's Hy-MT3, without anyone having chosen anything", async () => {
  await show(GERMAN);
  expect(pod.asked).toEqual([{ texts: [GERMAN], target: "en", source: "de" }]);
  expect(box.textContent).toContain("Today was a really lovely day at the lake");
  expect(box.querySelector("a")?.textContent).toBe("Hy-MT3");
});

test("who stood in is named", async () => {
  pod.translations = [{ text: "Today was a nice day", source: "de", service: LIBRE, passing: true }];
  await show(`${GERMAN}.`);
  expect(box.querySelector("a")?.textContent).toBe("LibreTranslate");
});

test("one that comes back as it was keeps Translate to tap", async () => {
  const text = "Das ist noch ein anderer Beitrag";
  pod.translations = [{ text, source: "de" }];
  await show(text);
  expect(pod.asked).toHaveLength(1);
  expect(box.querySelector("[role=group]")).toBeNull();
  expect(box.querySelector("button")?.textContent).toContain("Translate from German");
  // Another language to translate into is another question.
  pod.translations = [{ text: "C'est encore un autre billet", source: "de" }];
  storeSetting(TRANSLATION_KEY, JSON.stringify({ target: "fr" }));
  await show(text);
  expect(pod.asked).toHaveLength(2);
  expect(box.textContent).toContain("C'est encore un autre billet");
});

test("nothing goes to an outside company that only the Pod's host chose, nor when it is turned off", async () => {
  pod.service = { id: "deepl", name: "DeepL", url: "https://www.deepl.com" };
  await show(GERMAN);
  pod.service = HYMT;
  storeSetting(TRANSLATION_KEY, JSON.stringify({ auto: false }));
  await show("Und noch ein Beitrag auf Deutsch");
  expect(pod.asked).toEqual([]);
  expect(box.querySelector("button")?.textContent).toContain("Translate from German");
});

test("a Chinese post that its author's app marked as English is translated", async () => {
  const text = "阅读是让节奏慢下来。";
  pod.translations = [{ text: "Reading slows life down.", source: "zh" }];
  await show(text, "en");
  expect(pod.asked).toEqual([{ texts: [text], target: "en", source: "zh" }]);
  expect(box.textContent).toContain("Reading slows life down.");
});

test("one the service was too busy for is asked for again by itself, and can be tapped meanwhile", async () => {
  const text = "Das wird heute ein langer Tag im Garten";
  const real = setTimeout;
  const waits: (() => void)[] = [];
  vi.stubGlobal("setTimeout", (go: () => void, ms?: number) => (ms === 60_000 ? waits.push(go) : real(go, ms)));
  const later = async () => { await act(async () => waits.shift()!()); await show(text); };
  pod.translations = [{ text, source: "de", passing: true }];
  await show(text);
  expect(pod.asked).toHaveLength(1);
  expect(box.querySelector("button")?.textContent).toContain("Translate from German");
  await later();
  expect(pod.asked).toHaveLength(2);
  pod.translations = [{ text: "It will be a long day in the garden", source: "de" }];
  await later();
  expect(pod.asked).toHaveLength(3);
  expect(box.textContent).toContain("It will be a long day in the garden");
});

test("it is not asked for forever, and who taps is told that it didn't arrive", async () => {
  const text = "Morgen wird es noch ein langer Tag im Garten";
  const real = setTimeout;
  const waits: (() => void)[] = [];
  vi.stubGlobal("setTimeout", (go: () => void, ms?: number) => (ms === 60_000 ? waits.push(go) : real(go, ms)));
  pod.translations = [{ text, source: "de", passing: true }];
  await show(text);
  for (let go = waits.shift(); go; go = waits.shift()) { await act(async () => go!()); await show(text); }
  expect(pod.asked).toHaveLength(3);
  await act(async () => box.querySelector("button")!.click());
  await show(text);
  expect(pod.asked).toHaveLength(4);
  expect(box.querySelector("[role=alert]")?.textContent).toContain("The translation didn’t arrive");
});
