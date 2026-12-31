// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Post } from "../lib/api/types";

const session = vi.hoisted(() => ({ now: { user: { id: 7 } } as { user: { id: number } } | null, changed: [] as (() => void)[] }));
vi.mock("../lib/api/session", async (original) => ({
  ...await original<object>(),
  readApiSession: () => session.now,
  subscribeToSession: (listener: () => void) => { session.changed.push(listener); return () => {}; },
}));
const { default: Leaving } = await import("./Leaving");
const { leaveDeleted, leaveLess, leavePeople, leaves, returnPeople, useLeavingVersion } = await import("../lib/leaving");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const post = (n: number, by = `did:plc:${n}`) => ({ id: `${n}`, author: { id: by, name: by }, live: { uri: `at://${by}/app.bsky.feed.post/${n}` } }) as unknown as Post;
const signIn = (id: number) => { session.now = { user: { id } }; session.changed.forEach((listener) => listener()); };

let host: HTMLElement;
let root: Root;
let finish: () => void;
const animate = vi.fn((frames: Keyframe[]) => { void frames; return { finished: new Promise<void>((resolve) => { finish = resolve; }), cancel: vi.fn() }; });
beforeEach(() => {
  localStorage.clear();
  signIn(8);
  signIn(7);
  animate.mockClear();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  Object.assign(HTMLElement.prototype, { animate });
  // Two rows of 100 in a view of 150; a third is below it.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.matches(".page-content")) return new DOMRect(0, 0, 300, 150);
    const at = [...document.querySelectorAll("[data-post-row]")].indexOf(this);
    return at < 0 ? new DOMRect() : new DOMRect(0, at * 100, 300, 100);
  });
  host = document.body.appendChild(Object.assign(document.createElement("div"), { className: "page-content" }));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function List({ posts }: { posts: Post[] }) {
  useLeavingVersion();
  return posts.map((one) => <div key={one.id} data-post-row><Leaving left={leaves(one, "feed")}>{one.id}</Leaving></div>);
}
const shown = () => host.textContent;

it("fades out and closes up a post on screen, then takes it away", async () => {
  act(() => root.render(<List posts={[post(1), post(2)]} />));
  act(() => leaveLess(post(1).live!.uri));
  expect(shown()).toBe("12");
  expect(animate.mock.calls.map(([frames]) => frames.at(-1))).toEqual([{ opacity: 0 }, { height: "0px", marginBottom: "0px", overflow: "hidden" }]);
  await act(async () => finish());
  expect(shown()).toBe("2");
});

it("takes away at once what is off screen, and everything for people who want less motion", () => {
  act(() => root.render(<List posts={[post(1), post(2), post(3)]} />));
  act(() => leavePeople("mute", [post(3).author.id]));
  expect(shown()).toBe("12");
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  act(() => leaveDeleted(post(1).live!.uri));
  expect(shown()).toBe("2");
  expect(animate).not.toHaveBeenCalled();
});

it("brings a person's posts back when a mute fails or is undone, also midway", () => {
  act(() => root.render(<List posts={[post(1), post(2)]} />));
  act(() => leavePeople("mute", ["did:plc:1"]));
  act(() => returnPeople("mute", ["did:plc:1"]));
  expect(shown()).toBe("12");
});

it("keeps to its place and its account", () => {
  const { uri } = post(1).live!;
  leaveLess(uri);
  expect([leaves(post(1), "feed"), leaves(post(1), "list"), leaves(post(1), "kept")]).toEqual([true, false, false]);
  leavePeople("mute", ["did:plc:2"]);
  expect([leaves(post(2), "list"), leaves(post(2), "kept")]).toEqual([true, false]);
  expect(leaves({ ...post(3), repostBy: post(2).author }, "list")).toBe(true);
  signIn(9);
  expect([leaves(post(1), "feed"), leaves(post(2), "list")]).toEqual([false, false]);
  signIn(7);
  expect(leaves(post(1), "feed")).toBe(true);
});

it("keeps someone away who is still blocked after an unmute", () => {
  leavePeople("mute", ["did:plc:1"]);
  leavePeople("block", ["did:plc:1"]);
  returnPeople("mute", ["did:plc:1"]);
  expect(leaves(post(1), "list")).toBe(true);
  returnPeople("block", ["did:plc:1"]);
  expect(leaves(post(1), "list")).toBe(false);
});

it("changes nothing for another account that signed in before the answer came", () => {
  signIn(9);
  expect(leavePeople("block", ["did:plc:1"], 7)).toBe(false);
  expect(leaves(post(1), "list")).toBe(false);
  leavePeople("block", ["did:plc:1"]);
  returnPeople("block", ["did:plc:1"], 7);
  expect(leaves(post(1), "list")).toBe(true);
});
