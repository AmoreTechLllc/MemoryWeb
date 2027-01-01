// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { expect, it, vi } from "vitest";

const post = (id: string, picture = false) => ({ id, kind: "text", text: id, author: { id, name: id, handle: `@${id}` }, thread: [], reactions: [], replies: 0, ...(picture ? { images: [{ src: "https://img.example/1.jpg", alt: "" }] } : {}) });
const fetchTagPage = vi.hoisted(() => vi.fn());
vi.mock("../lib/api/feed", async (original) => ({ ...(await original<object>()), fetchTagPage }));
vi.mock("../lib/useKept", () => ({ useKept: () => ({ value: { posts: [post("words")], nextCursor: "1" }, error: null, retry: () => undefined }) }));
vi.mock("../lib/useQuietTimeline", () => ({ useQuietTimeline: () => () => undefined }));
vi.mock("./PostCard", () => ({ default: ({ post: { id } }: { post: { id: string } }) => <p>{id}</p> }));
const { default: TagPosts } = await import("./TagPosts");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
async function shown() {
  const place = document.createElement("div");
  await act(async () => { createRoot(place).render(<I18nProvider i18n={i18n}><TagPosts tag="birds" media/></I18nProvider>); });
  return place;
}

it("looks further down for pictures, a few pages and no more", async () => {
  fetchTagPage.mockImplementation(async (_tag: string, cursor: string) => ({ posts: [post(`words ${cursor}`)], nextCursor: String(Number(cursor) + 1) }));
  const place = await shown();
  await vi.waitFor(() => expect(place.textContent).toContain("No posts with pictures found so far."));
  expect(fetchTagPage).toHaveBeenCalledTimes(5);
  expect(place.textContent).toContain("Show more");
});

it("shows those it finds, and says none were found only at the end", async () => {
  fetchTagPage.mockReset().mockImplementation(async (_tag: string, cursor: string) => ({ posts: [post(`picture ${cursor}`, cursor === "2")], nextCursor: cursor === "3" ? null : String(Number(cursor) + 1) }));
  const place = await shown();
  await vi.waitFor(() => expect(fetchTagPage).toHaveBeenCalledTimes(3));
  expect(place.textContent).toBe("picture 2");
});
