import { afterEach, beforeEach, expect, test, vi } from "vitest";

type Batch = { items: Array<{ changed: string }> };
const opened: Array<{ push: (batch: Batch) => void; end: () => void; signal: AbortSignal }> = [];
let refuse: { status?: number } | null = null;

vi.mock("@durable-streams/client", () => ({
  stream: async ({ signal }: { signal: AbortSignal }) => {
    if (refuse) throw Object.assign(new Error("refused"), refuse);
    let push: (batch: Batch) => void = () => undefined;
    let end: () => void = () => undefined;
    const closed = new Promise<void>((resolve) => { end = resolve; });
    opened.push({ push: (batch) => push(batch), end, signal });
    return { subscribeJson: (on: (batch: Batch) => void) => { push = on; }, closed };
  },
}));
let onSession: () => void = () => undefined;
vi.mock("./session", () => ({
  readApiSession: () => ({ token: "t", user: { id: 1 } }),
  subscribeToSession: (on: () => void) => { onSession = on; return () => undefined; },
}));

const { accountStreamLive, onAccountChange } = await import("./accountStream");
const settle = () => vi.advanceTimersByTimeAsync(10);
let stops: Array<() => void> = [];
let network: EventTarget;

beforeEach(() => {
  vi.useFakeTimers();
  network = new EventTarget();
  vi.stubGlobal("window", Object.assign(network, { location: { href: "https://paper.example/" }, setTimeout, clearTimeout }));
  opened.length = 0;
  refuse = null;
  stops = [];
});
afterEach(() => {
  for (const stop of stops) stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("one stream serves notifications and chat, each hears its own, and it closes with the last", async () => {
  const activity = vi.fn();
  const chat = vi.fn();
  stops = [onAccountChange("activity", activity), onAccountChange("chat", chat)];
  await vi.waitFor(() => expect(opened).toHaveLength(1));
  await settle();
  expect(accountStreamLive()).toBe(true);
  // What came in between the first reads and the stream's opening is read then.
  expect([activity.mock.calls.length, chat.mock.calls.length]).toEqual([1, 1]);
  opened[0]!.push({ items: [{ changed: "chat" }, { changed: "chat" }] });
  expect([activity.mock.calls.length, chat.mock.calls.length]).toEqual([1, 2]);
  opened[0]!.push({ items: [{ changed: "activity" }] });
  expect([activity.mock.calls.length, chat.mock.calls.length]).toEqual([2, 2]);
  stops[0]!();
  expect(opened[0]!.signal.aborted).toBe(false);
  stops[1]!();
  expect(opened[0]!.signal.aborted).toBe(true);
  expect(accountStreamLive()).toBe(false);
});

test("after a stream that ended, everything is read once when it is back", async () => {
  const activity = vi.fn();
  stops = [onAccountChange("activity", activity)];
  await vi.waitFor(() => expect(opened).toHaveLength(1));
  await settle();
  activity.mockClear();
  opened[0]!.end();
  await settle();
  expect(accountStreamLive()).toBe(false);
  await vi.advanceTimersByTimeAsync(30_000);
  await vi.waitFor(() => expect(opened).toHaveLength(2));
  await settle();
  expect(activity).toHaveBeenCalledTimes(1);
  expect(accountStreamLive()).toBe(true);
});

test("a renewed session starts the stream over without losing a change in between", async () => {
  const chat = vi.fn();
  stops = [onAccountChange("chat", chat)];
  await vi.waitFor(() => expect(opened).toHaveLength(1));
  await settle();
  chat.mockClear();
  onSession();
  await vi.waitFor(() => expect(opened).toHaveLength(2));
  await settle();
  expect(opened[0]!.signal.aborted).toBe(true);
  expect(chat).toHaveBeenCalledTimes(1);
});

test("a Memory without the stream isn't asked again and again", async () => {
  refuse = { status: 404 };
  stops = [onAccountChange("activity", vi.fn())];
  await settle();
  refuse = null;
  await vi.advanceTimersByTimeAsync(120_000);
  expect(opened).toHaveLength(0);
  expect(accountStreamLive()).toBe(false);
});

test("everything is read again when the device has its connection back", async () => {
  const chat = vi.fn();
  stops = [onAccountChange("chat", chat)];
  await settle();
  chat.mockClear();
  network.dispatchEvent(new Event("online"));
  expect(chat).toHaveBeenCalledTimes(1);
  stops[0]!();
  network.dispatchEvent(new Event("online"));
  expect(chat).toHaveBeenCalledTimes(1);
});
