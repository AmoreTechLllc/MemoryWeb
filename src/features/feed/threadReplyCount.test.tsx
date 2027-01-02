// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("../../lib/api/client", async (original) => ({ ...await original<object>(), apiRequest: (path: string) => (path.startsWith("at/thread") ? apiRequest(path) : new Promise(() => {})) }));
vi.mock("../../lib/api/session", async (original) => ({ ...await original<object>(), useSignedInUserId: () => 1 }));
const { fetchThreadPage } = await import("../../lib/api/feed");
const { ThreadLook } = await import("./ThreadPage");

const row = (id: string, more: object = {}) => ({ source: "atproto", atUri: `at://did:plc:${id}/app.bsky.feed.post/1`, content: id, authorName: id, authorHandle: `${id}.example`, authorWebId: `did:plc:${id}`, ...more });
const answer = (id: string, count: number, replyCountExact?: boolean) => {
  const root = row(id, { replyCount: count, threadReplyCount: count });
  return { rootUri: root.atUri, root, items: [row("bob", { replyParentUri: root.atUri, replyRootUri: root.atUri })], parents: [], replyCount: count, replyCountExact, nextCursor: null, hasMore: false };
};

let root: Root | undefined;
beforeAll(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  class Observer { observe() {} unobserve() {} disconnect() {} }
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(async () => { await act(async () => root?.unmount()); });

async function shown(id: string, exact?: boolean) {
  const uri = `at://did:plc:${id}/app.bsky.feed.post/1`;
  // The post as a feed had it, with the count of its network.
  apiRequest.mockResolvedValueOnce(answer(id, 7));
  await fetchThreadPage(uri);
  apiRequest.mockResolvedValue(answer(id, 1, exact));
  const place = document.createElement("div");
  root = createRoot(place);
  await act(async () => { root!.render(<I18nProvider i18n={i18n}><ThreadLook uri={uri} onClose={() => {}} /></I18nProvider>); });
  await act(async () => { await new Promise((done) => setTimeout(done, 20)); });
  return place.textContent;
}

it("shows the count without the replies a post's limits refuse, also after a feed gave a larger one", async () => {
  expect(await shown("limited", true)).toContain("1 comment");
});

it("keeps a feed's larger count where nothing says that it is wrong", async () => {
  expect(await shown("open")).toContain("7 comments");
});
