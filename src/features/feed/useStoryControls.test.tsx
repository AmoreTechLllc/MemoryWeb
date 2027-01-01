// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useStoryControls } from "./useStoryControls";

const onNext = vi.fn();
const onClose = vi.fn();
const stay = () => undefined;

function Story() {
  const [asking, setAsking] = useState(false);
  const [covered, setCovered] = useState(true);
  const { progress, dialog } = useStoryControls({ frame: "0:0", frameMs: 1000, waiting: asking, onNext, onPrev: stay, onClose });
  return (
    <div {...dialog} data-progress={progress}>
      {covered && <button onClick={() => setCovered(false)}>Show</button>}
      <button onClick={() => setAsking(true)}>Delete</button>
      <div inert><button>Out of view</button></div>
      {asking && <section role="alertdialog"><button>Yes</button><button autoFocus onClick={() => setAsking(false)}>No</button></section>}
    </div>
  );
}

let root: Root;
const opener = document.body.appendChild(document.createElement("button"));
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  opener.focus();
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<Story />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.clearAllMocks();
});
const story = () => document.querySelector<HTMLElement>("[role=dialog]")!;
const progress = () => Number(story().dataset.progress);
/** In steps, since the story is drawn again after each. */
const wait = async (ms: number) => { for (let at = 0; at < ms; at += 50) await act(async () => { await vi.advanceTimersByTimeAsync(50); }); };
const press = (key: string, shiftKey = false) => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true })); });
const focused = () => document.activeElement!.textContent;

it("takes the focus while it is open, keeps Tab on its own buttons and gives the focus back", async () => {
  expect(document.activeElement).toBe(story());
  const went = [];
  for (let index = 0; index < 3; index++) { await press("Tab"); went.push(focused()); }
  expect(went.slice(0, 2)).toEqual(["Show", "Delete"]);
  expect(document.activeElement).toBe(story());
  await press("Tab", true);
  expect(focused()).toBe("Delete");
  await act(async () => root.render(null));
  expect(document.activeElement).toBe(opener);
});

it("stops on Space and goes on with it", async () => {
  await press(" ");
  await wait(3000);
  expect(progress()).toBe(0);
  await press(" ");
  await wait(3000);
  expect(onNext).toHaveBeenCalled();
});

it("plays on once Tab has gone from its buttons back to it", async () => {
  await press("Tab");
  await press("Tab");
  await wait(3000);
  expect(onNext).not.toHaveBeenCalled();
  await press("Tab");
  await wait(3000);
  expect(onNext).toHaveBeenCalled();
});

it("waits while one of its buttons has the focus, and goes on when that button is gone", async () => {
  await press("Tab");
  await wait(100);
  const at = progress();
  await wait(3000);
  expect(progress()).toBe(at);
  expect(onNext).not.toHaveBeenCalled();
  await act(async () => (document.activeElement as HTMLElement).click());
  await wait(3000);
  expect(onNext).toHaveBeenCalled();
});

it("keeps Tab in the question it asks", async () => {
  await act(async () => [...story().querySelectorAll("button")].find((button) => button.textContent === "Delete")!.click());
  expect(focused()).toBe("No");
  await press("Tab");
  expect(focused()).toBe("Yes");
  await press("Tab");
  expect(focused()).toBe("No");
});
