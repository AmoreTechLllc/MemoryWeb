// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, expect, it, vi } from "vitest";

const went: string[] = [];
vi.mock("../../lib/nav", async (original) => ({ ...await original<object>(), go: (path: string) => went.push(path) }));
const uri = "https://a.example/1";
const post = { source: "activitypods", objectUri: uri, content: "<p>look at my spiders</p>", authorName: "Alice", authorHandle: "@alice@a.example", authorWebId: "https://a.example/alice" };
vi.mock("../../lib/api/session", async (original) => ({ ...await original<object>(), useSignedInUserId: () => 1 }));
const { personPath } = await import("../../lib/api/accounts");
vi.mock("../../lib/api/feed", async (original) => {
  const feed = await original<typeof import("../../lib/api/feed")>();
  return { ...feed, rememberedPost: () => feed.toPost(post), fetchThreadPage: () => new Promise(() => {}) };
});
const { ThreadLook } = await import("./ThreadPage");

let root: Root | undefined;
beforeAll(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  class Observer { observe() {} unobserve() {} disconnect() {} }
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(async () => { await act(async () => root?.unmount()); });

it("opens the author of the first post in a conversation from their picture and their name", async () => {
  const place = document.createElement("div");
  root = createRoot(place);
  await act(async () => root!.render(<I18nProvider i18n={i18n}><ThreadLook uri={uri} onClose={() => {}} /></I18nProvider>));
  const buttons = [...place.querySelectorAll<HTMLButtonElement>("article button")];
  const name = buttons.find((button) => button.textContent?.includes("@alice@a.example"))!;
  expect(name.getAttribute("aria-label")).toBe("Open Alice's profile");
  await act(async () => { buttons[0]!.click(); name.click(); });
  expect(went).toEqual([personPath(post.authorWebId), personPath(post.authorWebId)]);
});
