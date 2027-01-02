// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import type { Post } from "../../lib/api/types";
import { useClipOrder } from "./useClipOrder";

vi.mock("../../lib/forYouTaste", () => ({ currentTaste: () => null, readTaste: async () => null }));
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const clip = (id: string) => ({ id, author: { id: `by-${id}`, name: id, handle: id }, live: { uri: `https://a.example/${id}`, taste: { numbers: "AA==", about: [] } } }) as unknown as Post;
const place = document.createElement("div");
function Order({ clips, at }: { clips: Post[]; at: { id: string; index: number } | null }) {
  const order = useClipOrder(clips, true, "foryou", at);
  return order.list.map(({ id }) => id).join(" ");
}
const root = createRoot(place);
const render = (clips: Post[], at: { id: string; index: number } | null) => act(async () => root.render(<Order clips={clips} at={at}/>));
afterEach(() => act(async () => root.unmount()));

it("keeps what is listed in place when newer videos come, and goes on when the last ones are hidden", async () => {
  const clips = ["a", "b", "c", "d", "e", "f", "g", "h"].map(clip);
  await render(clips, null);
  expect(place.textContent).toBe("a b c d");
  await render([clip("new"), ...clips], { id: "a", index: 0 });
  expect(place.textContent).toBe("a b c d");
  await render(clips, { id: "c", index: 2 });
  expect(place.textContent).toBe("a b c d e f");
  // The one on screen and all that were listed after it are hidden at once.
  const left = clips.filter(({ id }) => !["c", "d", "e", "f"].includes(id));
  await render(left, { id: "c", index: 2 });
  expect(place.textContent).toBe("a b g h");
});
