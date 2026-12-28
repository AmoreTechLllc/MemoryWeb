// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { KeywordFilter } from "../lib/keywordFilters";

const kept: { filters: Partial<KeywordFilter>[] } = { filters: [] };
vi.mock("../lib/api/keywordFilterSync", async (original) => ({ ...await original<object>(), readKeywordFilters: () => kept.filters, useKeywordFiltersVersion: () => 0 }));
const { toPost } = await import("../lib/api/feed");
const { default: PostCard } = await import("./PostCard");

const above = { source: "activitypods", objectUri: "https://a.example/1", content: "<p>look at my spiders</p>", authorName: "Alice", authorHandle: "@alice@a.example", authorWebId: "https://a.example/alice" };
const reply = (answered?: object) => ({ source: "activitypods", objectUri: "https://b.example/2", content: "<p>Same here</p>", authorName: "Bo", authorWebId: "https://b.example/bo", replyParentUri: above.objectUri, answered: answered && { uri: above.objectUri, ...answered } });
const filter = (action: KeywordFilter["action"]) => ({ id: "1", word: "spiders", group: "", action, reach: 0, scope: "Text and tags" as const, expires: "Never", paused: false, whole: true, contexts: ["Home feed"] });

let root: Root | undefined;
let place: HTMLElement;
beforeAll(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  class Observer { observe() {} unobserve() {} disconnect() {} }
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(async () => { kept.filters = []; await act(async () => root?.unmount()); });

async function draw(answered?: object) {
  place = document.createElement("div");
  root = createRoot(place);
  await act(async () => root!.render(<I18nProvider i18n={i18n}><PostCard post={toPost(reply(answered))!} onOpen={() => {}} /></I18nProvider>));
  return place.textContent!;
}
const tapShow = () => act(async () => { [...place.querySelectorAll("button")].find((button) => button.textContent === "Show")!.click(); });

describe("the post a reply answers", () => {
  it("shows above the reply", async () => {
    const text = await draw({ post: above });
    expect(text).toContain("Alice@alice@a.example");
    expect(text.indexOf("look at my spiders")).toBeGreaterThan(-1);
    expect(text.indexOf("look at my spiders")).toBeLessThan(text.indexOf("Same here"));
  });

  it("says why it isn't shown, and nothing it can't tell apart", async () => {
    for (const [hidden, said] of [
      [{ reason: "muted" }, "someone you muted"],
      [{ reason: "filter", title: "Bugs" }, "hidden by your keyword filter “Bugs”"],
      [{ reason: "settings" }, "hidden by your content settings"],
      [{ reason: "unavailable" }, "isn’t available"],
      [{ reason: "blocked" }, "isn’t available"],
    ] as const) {
      const text = await draw({ post: null, hidden });
      expect(text).toContain(said);
      expect(text).toContain("Same here");
      await act(async () => root!.unmount());
    }
  });

  it("is covered by a content warning or a filter that warns until it is opened", async () => {
    let text = await draw({ post: { ...above, summary: "Creatures" } });
    expect(text).toContain("Creatures");
    expect(text).not.toContain("look at my spiders");
    await tapShow();
    expect(place.textContent).toContain("look at my spiders");
    await act(async () => root!.unmount());

    kept.filters = [filter("warn")];
    text = await draw({ post: above });
    expect(text).toContain("Hidden by your keyword filter");
    expect(text).not.toContain("look at my spiders");
    await tapShow();
    expect(place.textContent).toContain("look at my spiders");
  });

  it("says that a filter only this device knows has dropped it", async () => {
    kept.filters = [filter("drop")];
    const text = await draw({ post: above });
    expect(text).toContain("hidden by your keyword filter “spiders”");
    expect(text).not.toContain("look at my");
  });

  it("only names whom it answers when the server doesn't send the post", async () => {
    expect(await draw()).toContain("Reply to another post");
  });
});
