// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { toPost } from "../lib/api/feed";
import type { Post } from "../lib/api/types";
import Contained from "./Contained";
import PostCard from "./PostCard";

const item = (media: unknown[]) => ({ objectUri: "https://a.example/1", content: "Hi there", sourceProtocol: "activitypub", authorName: "Ada", authorWebId: "https://a.example/ada", createdAt: "2026-12-27T00:00:00Z", media });
const captions = [{ language: "en", url: "/media/captions/abc.vtt", automatic: true }];
const video = { type: "video", url: "https://a.example/1.mp4", alt: "Bars", captions };

let root: Root | undefined;

beforeAll(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  class Observer { observe() {} unobserve() {} disconnect() {} }
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => act(async () => root?.unmount()));

async function draw(node: React.ReactNode) {
  const place = document.body.appendChild(document.createElement("div"));
  root = createRoot(place);
  await act(async () => root!.render(<I18nProvider i18n={i18n}>{node}</I18nProvider>));
  return place;
}

describe("a post in a list", () => {
  it("draws a video with captions before it plays, with and without a cover picture", async () => {
    for (const media of [video, { ...video, poster: "https://a.example/1.jpg", width: 320, height: 240 }, { ...video, presentation: "gif" }]) {
      const place = await draw(<PostCard post={toPost(item([media]))!} onOpen={() => {}} />);
      expect(place.querySelector("video")).not.toBeNull();
      expect(place.textContent).toContain("Hi there");
      await act(async () => root!.unmount());
    }
  });

  it("draws a voice note with captions", async () => {
    const place = await draw(<PostCard post={toPost(item([{ ...video, type: "audio", url: "https://a.example/1.mp3" }]))!} onOpen={() => {}} />);
    expect(place.textContent).toContain("Hi there");
  });

  it("keeps the rest of the list when one post can't be drawn", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = { ...toPost(item([]))!, author: undefined } as unknown as Post;
    const place = await draw(<><PostCard post={broken} onOpen={() => {}} /><PostCard post={toPost(item([]))!} onOpen={() => {}} /></>);
    expect(place.textContent).toContain("This post couldn’t be shown.");
    expect(place.textContent).toContain("Hi there");
    quiet.mockRestore();
  });

  it("draws what is inside when nothing is wrong", async () => {
    expect((await draw(<Contained fallback="no">yes</Contained>)).textContent).toBe("yes");
  });
});
