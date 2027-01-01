// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { useQuietTimeline } from "./useQuietTimeline";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it("lets new posts in once the last one on the page has left, without a scroll", async () => {
  vi.useFakeTimers();
  let resized = () => undefined as void;
  vi.stubGlobal("ResizeObserver", class { constructor(callback: () => void) { resized = callback; } observe() {} disconnect() {} });
  let left = false;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.matches(".page-content")) return new DOMRect(0, 0, 300, 600);
    // The post fills the screen from its top, so nothing can go in while it is there.
    return left ? new DOMRect() : new DOMRect(0, 0, 300, 900);
  });
  const given = { posts: [{ id: "new" }, { id: "old" }], nextCursor: null };
  function List() {
    const [rows, setRows] = useState([{ id: "old" }]);
    const list = useQuietTimeline({ key: "feed", rows, load: async () => given, onInsert: setRows, given });
    return <div className="page-content"><div ref={list}>{rows.map(({ id }) => <p key={id} data-post-row>{id}</p>)}</div></div>;
  }
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  await act(async () => root.render(<List />));
  await act(async () => { vi.advanceTimersByTime(500); });
  expect(host.textContent).toBe("old");
  left = true;
  await act(async () => { resized(); vi.advanceTimersByTime(500); });
  expect(host.textContent).toBe("newold");
  act(() => root.unmount());
});
