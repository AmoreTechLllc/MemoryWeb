// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryApiRequestError } from "../../lib/api/client";
import type { PostedStory } from "../../lib/api/stories";
import NewStoryPage from "./NewStoryPage";
import PastStoriesPage from "./PastStoriesPage";
import ProfilePicture from "./ProfilePicture";

const api = vi.hoisted(() => ({ requests: [] as { path: string; body?: unknown }[], answer: (() => ({})) as (path: string, body?: unknown) => unknown, uploads: 0, whileUploading: () => undefined as void | Promise<void> }));
vi.mock("../../lib/api/client", async (original) => ({
  ...(await original<object>()),
  apiRequest: async (path: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    api.requests.push({ path, body });
    return api.answer(path, body);
  },
}));
vi.mock("../../lib/api/publish", () => ({ uploadMedia: async () => { await api.whileUploading(); return `upload-${++api.uploads}`; } }));
vi.mock("./storyPicture", async (original) => ({
  ...(await original<object>()),
  loadStoryFont: async () => undefined,
  drawStory: () => ({ fits: true }),
  storyFile: async () => new File(["x"], "story.jpg", { type: "image/jpeg" }),
}));
vi.mock("../../components/Screen", () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("../../lib/toast", () => ({ toast: vi.fn() }));
const signedIn = vi.hoisted(() => ({ id: 1, changed: () => undefined as void }));
vi.mock("../../lib/api/session", async (original) => {
  const { useSyncExternalStore } = await import("react");
  const listen = (changed: () => void) => { signedIn.changed = changed; return () => undefined; };
  return { ...(await original<object>()), readApiSession: () => ({ token: "x", user: { id: signedIn.id, webId: `https://pod.example/user-${signedIn.id}` } }), useSignedInUserId: () => useSyncExternalStore(listen, () => signedIn.id) };
});
const left = vi.hoisted(() => ({ times: 0 }));
vi.mock("../../lib/nav", () => ({ go: vi.fn(), openTag: vi.fn(), goBackToOpener: () => { left.times += 1; } }));

let root: Root | undefined;
let place: HTMLElement;
const show = async (page: ReactNode) => {
  place = document.body.appendChild(document.createElement("div"));
  root = createRoot(place);
  await act(async () => root!.render(<I18nProvider i18n={i18n}>{page}</I18nProvider>));
};
const button = (name: string) => [...document.querySelectorAll("button")].find((one) => (one.getAttribute("aria-label") ?? one.textContent) === name)!;
const press = (name: string) => act(async () => {
  button(name).click();
  await new Promise((done) => setTimeout(done));
});

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  api.requests = [];
  api.uploads = 0;
  api.whileUploading = () => undefined;
  left.times = 0;
  signedIn.id = 1;
});
afterEach(async () => {
  await act(async () => root?.unmount());
  document.body.innerHTML = "";
});

describe("making a story", () => {
  it("asks for something to post, then posts words on a color, and sends the picture once when posting fails", async () => {
    await show(<NewStoryPage />);
    await press("Post story");
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Add a photo, a video or some words first");
    const words = document.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(words, "Low tide #Beach");
      words.dispatchEvent(new Event("input", { bubbles: true }));
    });
    api.answer = () => { throw new MemoryApiRequestError("Try later", 503, "STORIES_UNAVAILABLE"); };
    await press("Post story");
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Try later");
    expect(left.times).toBe(0);
    api.answer = () => ({});
    await press("Post story");
    expect(api.requests.at(-1)).toEqual({ path: "stories", body: { mediaAttachmentId: "upload-1", alt: "Low tide #Beach", text: "Low tide #Beach" } });
    expect([api.uploads, left.times]).toEqual([1, 1]);
  });

  it("waits for a chosen photo before it can post, and shows the last one chosen", async () => {
    const read: ((bitmap: unknown) => void)[] = [];
    vi.stubGlobal("createImageBitmap", () => new Promise((done) => { read.push(done); }));
    await show(<NewStoryPage />);
    const choose = () => act(async () => {
      const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
      Object.defineProperty(input, "files", { configurable: true, value: [new File(["x"], "a.jpg", { type: "image/jpeg" })] });
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const first = { width: 900, height: 1600, close: vi.fn() };
    const second = { width: 900, height: 1600, close: vi.fn() };
    await choose();
    await choose();
    expect(button("Post story").disabled).toBe(true);
    await act(async () => read[1](second));
    expect(button("Post story").disabled).toBe(false);
    await act(async () => read[0](first));
    expect([first.close.mock.calls.length, second.close.mock.calls.length]).toEqual([1, 0]);
  });

  it("doesn't post a story that was discarded while its file was still going out", async () => {
    let arrived = () => undefined as void;
    api.whileUploading = () => new Promise<void>((done) => { arrived = done; });
    await show(<NewStoryPage />);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(document.querySelector("textarea")!, "Changed my mind");
      document.querySelector("textarea")!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press("Post story");
    expect(document.querySelector("[inert] textarea")).not.toBeNull();
    await press("Back");
    await press("Discard story");
    expect(left.times).toBe(1);
    await act(async () => { arrived(); await new Promise((done) => setTimeout(done)); });
    expect([api.uploads, api.requests, left.times]).toEqual([1, [], 1]);
  });
});

describe("a profile's picture", () => {
  const story: PostedStory = {
    id: "3mbf2vtakc22a", type: "image", url: "https://media.example/a.jpg", alt: "Waves", text: "", warning: null, seconds: 5, width: 1080, height: 1920,
    createdAt: "2026-12-28T01:00:00Z", expiresAt: "2026-12-29T01:00:00Z", unseen: true,
  };
  const ada = { who: { uri: "https://pod.example/ada", did: "did:web:ada" }, name: "Ada", handle: "@ada" };

  it("plays the stories that are up, and marks them seen", async () => {
    api.answer = (path) => (path.startsWith("stories/account") ? { data: { uri: ada.who.uri, unseen: true, items: [story] } } : {});
    await show(<ProfilePicture {...ada} />);
    expect(api.requests[0].path).toBe("stories/account?uri=https%3A%2F%2Fpod.example%2Fada&did=did%3Aweb%3Aada");
    expect(button("Ada's story").style.boxShadow).toContain("--accent");
    await press("Ada's story");
    expect(document.querySelector<HTMLImageElement>("[role=dialog] img")?.src).toBe(story.url);
    await press("Close story");
    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(api.requests.at(-1)).toEqual({ path: "stories/seen", body: { author: ada.who.uri, to: story.createdAt } });
    expect(button("Ada's story").style.boxShadow).toContain("--rule");
  });

  it("waits while a video loads, so nobody misses the end of it", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue();
    api.answer = (path) => (path.startsWith("stories/account") ? { data: { uri: ada.who.uri, unseen: true, items: [{ ...story, type: "video", seconds: 0.3 }] } } : {});
    await show(<ProfilePicture {...ada} />);
    await press("Ada's story");
    const during = async (event: string, steps = 8) => {
      await act(async () => { document.querySelector("video")!.dispatchEvent(new Event(event)); });
      for (let step = 0; step < steps; step += 1) await act(() => new Promise<void>((done) => setTimeout(done, 60)));
    };
    await during("playing", 1);
    await during("waiting");
    expect(document.querySelector("video")).not.toBeNull();
    await during("playing");
    expect(document.querySelector("video")).toBeNull();
  });

  it("plays a video from another app to its end, however long that app said it was", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue();
    const dan = "did:plc:abcdefghijklmnopqrstuvwx";
    api.answer = (path) => (path.startsWith("stories/account") ? { data: { uri: dan, unseen: true, items: [{ ...story, type: "video", seconds: 0.1 }] } } : {});
    await show(<ProfilePicture who={{ uri: null, did: dan }} name="Dan" handle="@dan.example" />);
    await press("Dan's story");
    const video = document.querySelector("video")!;
    Object.defineProperty(video, "duration", { value: 30 });
    await act(async () => { video.dispatchEvent(new Event("durationchange")); video.dispatchEvent(new Event("playing")); });
    for (let step = 0; step < 6; step += 1) await act(() => new Promise<void>((done) => setTimeout(done, 60)));
    expect(document.querySelector("video")).not.toBeNull();
    await press("Close story");
    expect(api.requests.at(-1)).toEqual({ path: "stories/seen", body: { author: dan, to: story.createdAt } });
  });

  it("deletes the story it asked about, and stays open when the list changes", async () => {
    const second = { ...story, id: "3mbf2vtakc22b", url: "https://media.example/b.jpg" };
    let items = [story, second];
    api.answer = (path) => (path.startsWith("stories/account") ? { data: { uri: ada.who.uri, unseen: false, items } } : {});
    await show(<ProfilePicture {...ada} own />);
    await press("Your story");
    const arrow = () => act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" })); });
    const shown = () => document.querySelector<HTMLImageElement>("[role=dialog] img")?.src;
    await arrow();
    expect(shown()).toBe(second.url);
    items = [second];
    await act(async () => {
      window.dispatchEvent(new Event("paper:stories-changed"));
      await new Promise((done) => setTimeout(done));
    });
    expect(shown()).toBe(second.url);
    await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" })); });
    await press("Delete story");
    await arrow();
    const ask = document.querySelector("[role=alertdialog]")!;
    await act(async () => {
      [...ask.querySelectorAll("button")].find((one) => one.textContent === "Delete story")!.click();
      await new Promise((done) => setTimeout(done));
    });
    expect(api.requests.map(({ path }) => path)).toContain(`stories/${story.id}`);
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });

  it("is only a picture without stories, and asks for nothing about someone blocked", async () => {
    api.answer = () => ({ data: { uri: null, unseen: false, items: [] } });
    await show(<><ProfilePicture {...ada} /><ProfilePicture {...ada} who={null} /></>);
    expect(document.querySelector("button")).toBeNull();
    expect(api.requests).toHaveLength(1);
  });
});

describe("another account signing in", () => {
  const signIn = (id: number) => act(async () => {
    signedIn.id = id;
    signedIn.changed();
    await new Promise((done) => setTimeout(done));
  });

  it("never sees the last one's past stories", async () => {
    const first = { id: "3mbf2vtakc22p", type: "image", url: "https://media.example/first.jpg", alt: "The first account's cat", text: "", warning: null, seconds: 5, width: 1080, height: 1920, createdAt: "2026-12-26T10:00:00Z", expiresAt: "2026-12-27T10:00:00Z" };
    let late: (page: unknown) => void = () => undefined;
    api.answer = () => (signedIn.id === 1 ? { data: { items: [first], next: "more" } } : { data: { items: [], next: null } });
    await show(<PastStoriesPage />);
    expect(place.innerHTML).toContain("first.jpg");
    api.answer = (path) => (path.includes("before") ? new Promise((done) => { late = done; }) : { data: { items: [], next: null } });
    await press("Load more");
    await signIn(2);
    await act(async () => late({ data: { items: [first], next: null } }));
    expect(place.innerHTML).not.toContain("first.jpg");
    expect(place.innerHTML).not.toContain("cat");
  });

  it("never finds or posts the last one's story", async () => {
    await show(<NewStoryPage />);
    const words = () => document.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(words(), "Not for others");
      words().dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(words().value).toBe("Not for others");
    api.whileUploading = () => { signedIn.id = 2; };
    await press("Post story");
    expect([api.uploads, api.requests]).toEqual([1, []]);
    await signIn(2);
    expect(words().value).toBe("");
  });
});
