// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as client from "../lib/api/client";
import { toPost } from "../lib/api/feed";
import { checkMedia, forgetMediaChecks } from "../lib/mediaChecks";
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

describe("pictures nobody has looked into yet", () => {
  const picture = { type: "image", url: "https://media.example/media/proxy/a", alt: "A beach", unchecked: true };
  const decided = { moderation: { action: "none", reasons: [] }, contentSafety: { sensitive: false, contentWarning: null, selfLabels: [] } };
  const near: (() => void)[] = [];
  const away: (() => void)[] = [];
  const asked: string[][] = [];
  let answers: ((uri: string) => object)[] = [];

  beforeEach(() => {
    near.length = away.length = asked.length = 0;
    forgetMediaChecks();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("IntersectionObserver", class {
      private seen: (entries: { isIntersecting: boolean }[]) => void;
      constructor(seen: (entries: { isIntersecting: boolean }[]) => void) { this.seen = seen; }
      observe() {
        near.push(() => this.seen([{ isIntersecting: true }]));
        away.push(() => this.seen([{ isIntersecting: false }]));
      }
      unobserve() {}
      disconnect() {}
    });
    vi.spyOn(client, "apiRequest").mockImplementation(async (path, init) => {
      if (path !== "at/media-checks") throw new Error("not asked here");
      const { uris } = JSON.parse(String(init?.body)) as { uris: string[] };
      asked.push(uris);
      const answer = answers.length > 1 ? answers.shift()! : answers[0];
      return { checks: uris.map((uri) => ({ uri, ...answer(uri) })) } as never;
    });
  });
  afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

  const comeNear = () => act(async () => { near.splice(0).forEach((come) => come()); await vi.advanceTimersByTimeAsync(1_000); });
  const shown = (place: Element) => place.querySelector('img[src^="https://media.example"]') !== null;
  const card = (over: object = {}) => draw(<PostCard post={toPost({ ...item([picture]), source: "activitypods", ...decided, ...over })!} onOpen={() => {}} />);

  it("aren't shown before the answer, and are covered from the start when they may show nudity", async () => {
    answers = [() => ({ state: "ready", found: "nudity" })];
    const place = await card();
    expect(shown(place)).toBe(false);
    expect(asked).toEqual([]);
    await comeNear();
    expect(asked).toEqual([["https://a.example/1"]]);
    expect(place.textContent).toContain("This photo may show");
    expect(place.textContent).toContain("Nudity");
    await act(async () => place.querySelector<HTMLButtonElement>('button[aria-label^="Show photo"]')!.click());
    expect(shown(place)).toBe(true);
    expect(place.textContent).not.toContain("This photo may show");
  });

  it("are shown once nothing is found, when no answer comes, and after a file took too long", async () => {
    for (const given of [() => ({ state: "ready", found: null }), () => { throw new Error("offline"); }, () => ({ state: "waiting", found: null })]) {
      forgetMediaChecks();
      asked.length = 0;
      answers = [given];
      const place = await card();
      await comeNear();
      expect(shown(place)).toBe(true);
      expect(asked.length).toBeLessThanOrEqual(3);
      await act(async () => root!.unmount());
    }
  });

  it("are asked about again while the file is on its way", async () => {
    answers = [() => ({ state: "waiting", found: null }), () => ({ state: "ready", found: "graphic" })];
    const place = await card();
    await comeNear();
    expect(asked).toHaveLength(2);
    expect(place.textContent).toContain("Graphic media");
  });

  it("wait on while answers bring others of the page, and no longer than 21 seconds", async () => {
    const start = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(start);
    const slow = "https://a.example/1";
    let round = 0;
    // Each answer brings one of the others, so the slow one keeps its tries.
    answers = [(uri) => (uri === slow || uri !== `https://a.example/other-${round}` ? { state: "waiting", found: null } : { state: "ready", found: null })];
    const others = Array.from({ length: 8 }, (_, n) => `https://a.example/other-${n}`);
    const place = await card();
    const leave = others.map(checkMedia);
    near.splice(0).forEach((come) => come());
    for (; round < 6; round += 1) await act(async () => { await vi.advanceTimersByTimeAsync(30); });
    expect(asked.length).toBeGreaterThanOrEqual(5);
    expect(shown(place)).toBe(false);
    clock.mockReturnValue(start + 21_000);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(shown(place)).toBe(true);
    leave.forEach((gone) => gone());
  });

  it("aren't asked about any more once nothing shows them, and anew when they come back", async () => {
    answers = [() => ({ state: "waiting", found: null })];
    await card();
    await act(async () => { near.splice(0).forEach((come) => come()); await vi.advanceTimersByTimeAsync(0); });
    await act(async () => root!.unmount());
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(asked).toHaveLength(0);

    // Gone while the answer was on its way.
    let answer: (value: unknown) => void = () => {};
    vi.mocked(client.apiRequest).mockImplementationOnce(async (_path, init) => {
      asked.push((JSON.parse(String(init?.body)) as { uris: string[] }).uris);
      await new Promise((resolve) => { answer = resolve; });
      return { checks: [{ uri: "https://a.example/1", state: "waiting", found: null }] } as never;
    });
    // Scrolled past: the card stays on the page.
    const place = await card();
    const back = [...near];
    await comeNear();
    await act(async () => away.forEach((leave) => leave()));
    await act(async () => { answer(undefined); await vi.advanceTimersByTimeAsync(1_000); });
    expect(asked).toHaveLength(1);

    answers = [() => ({ state: "ready", found: "nudity" })];
    near.push(...back);
    await comeNear();
    expect(asked).toHaveLength(2);
    expect(place.textContent).toContain("Nudity");
  });

  it("are covered at once when Memory already knows, and the author's own mark keeps its words", async () => {
    const reasons = [{ kind: "sensitive", action: "blur-media" }];
    const moderation = { action: "blur-media", reasons };
    const known = { ...picture, unchecked: undefined, found: "nudity" };
    expect((await card({ media: [known], moderation, contentSafety: { ...decided.contentSafety, sensitive: true, found: "nudity" } })).textContent).toContain("Nudity");
    await act(async () => root!.unmount());
    expect((await card({ moderation, contentSafety: { ...decided.contentSafety, sensitive: true } })).textContent).toContain("The author marked this photo as sensitive.");
    expect(asked).toEqual([]);
  });
});
