import { afterEach, beforeEach, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("./client", () => ({ apiRequest: (...args: unknown[]) => apiRequest(...args) }));
vi.mock("./session", () => ({ readApiSession: () => ({ token: "t" }), subscribeToSession: () => () => {} }));

const answer = (ids: string[]) => ({ data: ids.map((id) => ({ id, following: false, requested: false, isSelf: false })) });
const idsOf = (call: unknown[]) => (JSON.parse((call[1] as { body: string }).body) as { ids: string[] }).ids;

beforeEach(() => { vi.resetModules(); vi.useFakeTimers({ now: 1_000_000 }); });
afterEach(() => { vi.useRealTimers(); apiRequest.mockReset(); });

it("asks 20 people at a time, each once a minute", async () => {
  const { askRelationships } = await import("./follows");
  apiRequest.mockImplementation(async (...call) => answer(idsOf(call)));
  const people = Array.from({ length: 25 }, (_, index) => `did:plc:${index}`);
  await askRelationships([...people, people[0]]);
  expect(apiRequest.mock.calls.map((call) => idsOf(call).length)).toEqual([20, 5]);
  await askRelationships(people);
  expect(apiRequest).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(61_000);
  await askRelationships(people.slice(0, 1));
  expect(apiRequest).toHaveBeenCalledTimes(3);
});

it("asks again after a failure", async () => {
  const { askRelationships } = await import("./follows");
  apiRequest.mockRejectedValueOnce(new Error("down")).mockImplementation(async (...call) => answer(idsOf(call)));
  await askRelationships(["did:plc:a"]);
  await askRelationships(["did:plc:a"]);
  expect(apiRequest).toHaveBeenCalledTimes(2);
});

it("tells open screens of a follow made elsewhere", async () => {
  const { noteFollow, onFollowChange } = await import("./follows");
  const heard: unknown[] = [];
  const stop = onFollowChange((id, state) => heard.push([id, state]));
  noteFollow("did:plc:a", { following: true, requested: false });
  stop();
  noteFollow("did:plc:a", { following: false, requested: false });
  expect(heard).toEqual([["did:plc:a", { following: true, requested: false }]]);
});

it("changes the buttons of every address of the same person", async () => {
  const { askRelationships, onFollowChange } = await import("./follows");
  const { followAccount } = await import("./accounts");
  apiRequest.mockImplementation(async (path: string, ...rest) => (path === "accounts/follow" ? { data: { following: true, requested: false } } : answer(idsOf([path, ...rest]))));
  await askRelationships(["did:plc:a"]);
  const heard: string[] = [];
  onFollowChange((id) => heard.push(id));
  await followAccount("https://s.example/a", ["https://s.example/a", "did:plc:a", null]);
  expect(heard).toEqual(["https://s.example/a", "did:plc:a"]);
});
