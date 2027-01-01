// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { lookData } from "./quickLook";

const prefetchKept = vi.hoisted(() => vi.fn());
const session = vi.hoisted(() => ({ now: null as unknown }));
vi.mock("./api/kept", async (original) => ({ ...await original<object>(), prefetchKept }));
vi.mock("./api/session", async (original) => ({ ...await original<object>(), readApiSession: () => session.now }));
const { followPresses, loadProfileAhead } = await import("./profileAhead");

const keys = () => prefetchKept.mock.calls.map(([loads]) => (loads as { key: string }[]).map(({ key }) => key));
const press = (target: Element, pointerType: string) => target.dispatchEvent(Object.assign(new MouseEvent("pointerdown", { bubbles: true, button: 0 }), { pointerType, isPrimary: true }));
let stop: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  session.now = { user: { webId: "https://pod.example/me", atprotoDid: "did:plc:me" } };
  document.body.innerHTML = `<button data-look='${lookData({ kind: "person", id: "did:plc:ada" })}'><img></button><a data-look='${lookData({ kind: "link", url: "https://a.example/" })}'>a</a>`;
  stop = followPresses();
});
afterEach(() => { stop(); prefetchKept.mockReset(); vi.useRealTimers(); });

it("loads a profile and its posts from the press on, but not for a link", () => {
  press(document.querySelector("a")!, "mouse");
  press(document.querySelector("img")!, "mouse");
  vi.runAllTimers();
  expect(keys()).toEqual([["account:did:plc:ada", "author:|did:plc:ada"]]);
});

it("loads nothing when the finger was scrolling", () => {
  press(document.querySelector("img")!, "touch");
  vi.advanceTimersByTime(30);
  window.dispatchEvent(new Event("pointercancel"));
  vi.runAllTimers();
  expect(prefetchKept).not.toHaveBeenCalled();
});

it("loads neither one's own profile nor any while signed out", () => {
  loadProfileAhead("https://pod.example/me");
  loadProfileAhead("did:plc:me");
  session.now = null;
  loadProfileAhead("did:plc:ada");
  expect(prefetchKept).not.toHaveBeenCalled();
});
