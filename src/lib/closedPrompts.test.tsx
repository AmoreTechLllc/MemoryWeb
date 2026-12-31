// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let user: number | null = 1;
const accounts = new Map<number, Set<string>>();
let offline = false;
const apiRequest = vi.fn(async (path: string, init?: RequestInit) => {
  if (offline) throw new Error("offline");
  const closed = accounts.get(user!) ?? new Set<string>();
  accounts.set(user!, closed);
  if (init?.method === "PUT") closed.add(path.split("/").at(-1)!);
  return { data: { closed: [...closed] } };
});
vi.mock("./api/client", () => ({ apiRequest }));
vi.mock("./api/session", () => ({ useSignedInUserId: () => user }));

let leave = () => {};
/** Opens the page as a new visit does: nothing but what was stored is left of the last one. */
async function visit() {
  leave();
  vi.resetModules();
  const { act } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { usePrompt } = await import("./closedPrompts");
  const page = document.createElement("div");
  const root = createRoot(page);
  function Page() {
    const { shown, close } = usePrompt("presence");
    return shown ? <button onClick={close} /> : null;
  }
  document.body.append(page);
  await act(async () => root.render(<Page />));
  leave = () => { act(() => root.unmount()); page.remove(); leave = () => {}; };
  return { shown: () => page.querySelector("button") !== null, close: () => act(async () => page.querySelector("button")!.click()) };
}

beforeEach(() => { user = 1; offline = false; accounts.clear(); localStorage.clear(); apiRequest.mockClear(); });
afterEach(() => leave());

it("shows a prompt until it is closed, then never again on this device", async () => {
  const first = await visit();
  expect(first.shown()).toBe(true);
  await first.close();
  expect(first.shown()).toBe(false);
  expect((await visit()).shown()).toBe(false);
});

it("keeps it closed on another device, which has nothing stored", async () => {
  const first = await visit();
  expect(first.shown()).toBe(true);
  await first.close();
  localStorage.clear();
  expect((await visit()).shown()).toBe(false);
});

it("doesn't show it while Memory can't say, and saves one closed offline later", async () => {
  const first = await visit();
  expect(first.shown()).toBe(true);
  offline = true;
  await first.close();
  expect((await visit()).shown()).toBe(false);
  localStorage.clear();
  expect((await visit()).shown()).toBe(false);

  localStorage.setItem("paper-closed-prompts:1", "presence");
  offline = false;
  await visit();
  expect(accounts.get(1)?.has("presence")).toBe(true);
});

it("is closed for that account only", async () => {
  const first = await visit();
  expect(first.shown()).toBe(true);
  await first.close();
  user = 2;
  const second = await visit();
  expect(second.shown()).toBe(true);
});
