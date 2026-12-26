// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const onWindow = new EventTarget();
let userId: number | null = 1;
const apiRequest = vi.fn();
const markFeedsStale = vi.fn();
const toast = vi.fn();
class MemoryApiRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) { super(message); }
}
vi.stubGlobal("window", onWindow);
vi.mock("./client", () => ({ apiRequest, MemoryApiRequestError }));
vi.mock("./feed", () => ({ markFeedsStale }));
vi.mock("../toast", () => ({ toast }));
vi.mock("./session", () => ({
  readApiSession: () => (userId === null ? null : { user: { id: userId } }),
  subscribeToSession: (onChange: () => void) => onWindow.addEventListener("session", onChange),
}));
// The hook's view of the store, without rendering.
vi.mock("react", () => ({ useEffect: () => undefined, useSyncExternalStore: (_: unknown, snapshot: () => unknown) => snapshot() }));
const { loadFollowedHashtags, refreshFollowedHashtags, setHashtagFollowed, useFollowedHashtags } = await import("./followedHashtags");

const signIn = (id: number | null) => { userId = id; onWindow.dispatchEvent(new Event("session")); };
const list = (...hashtags: string[]) => ({ data: { hashtags } });

beforeEach(() => {
  signIn(null);
  signIn(1);
  apiRequest.mockReset();
  markFeedsStale.mockReset();
  toast.mockReset();
});

it("reads the list once, and shows a follow at once and after it is saved", async () => {
  apiRequest.mockResolvedValueOnce(list("jazz"));
  expect(useFollowedHashtags().known).toBe(false);
  await loadFollowedHashtags();
  await loadFollowedHashtags();
  expect(apiRequest).toHaveBeenCalledTimes(1);
  apiRequest.mockResolvedValueOnce(list("jazz", "vinyl"));
  const saving = setHashtagFollowed("vinyl", true);
  expect(useFollowedHashtags().tags).toEqual(["jazz", "vinyl"]);
  await saving;
  expect(apiRequest).toHaveBeenLastCalledWith("hashtags/follows", { method: "POST", body: JSON.stringify({ tag: "vinyl", follow: true }) });
  expect(useFollowedHashtags().follows("vinyl")).toBe(true);
  expect(markFeedsStale).toHaveBeenCalledTimes(1);
});

it("goes back when the save fails, and passes on what Memory says is missing", async () => {
  apiRequest.mockResolvedValueOnce(list("jazz"));
  await loadFollowedHashtags();
  apiRequest.mockRejectedValueOnce(new MemoryApiRequestError("Memory needs the moderation permission", 403, "HASHTAGS_ACCESS_REQUIRED"));
  await setHashtagFollowed("vinyl", true);
  expect(useFollowedHashtags().tags).toEqual(["jazz"]);
  expect(toast).toHaveBeenLastCalledWith("Memory needs the moderation permission");
  apiRequest.mockRejectedValueOnce(new Error("down"));
  await setHashtagFollowed("jazz", false);
  expect(useFollowedHashtags().tags).toEqual(["jazz"]);
  expect(markFeedsStale).not.toHaveBeenCalled();
});

it("saves quick taps one after another, and the last one wins", async () => {
  apiRequest.mockResolvedValueOnce(list());
  await loadFollowedHashtags();
  const answers: ((value: unknown) => void)[] = [];
  apiRequest.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
  const first = setHashtagFollowed("jazz", true);
  const second = setHashtagFollowed("jazz", false);
  await Promise.resolve();
  expect(answers).toHaveLength(1);
  answers[0]!(list("jazz"));
  await first;
  // Still what was tapped last, though the list says otherwise for now.
  expect(useFollowedHashtags().follows("jazz")).toBe(false);
  await Promise.resolve();
  answers[1]!(list());
  await second;
  expect(useFollowedHashtags().tags).toEqual([]);
});

it("keeps showing the last of three quick taps while the earlier ones are saved", async () => {
  apiRequest.mockResolvedValueOnce(list());
  await loadFollowedHashtags();
  const answers: ((value: unknown) => void)[] = [];
  apiRequest.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
  const taps = [true, false, true].map((follow) => setHashtagFollowed("jazz", follow));
  const save = async (index: number, answer: unknown) => {
    await vi.waitFor(() => expect(answers).toHaveLength(index + 1));
    answers[index]!(answer);
    await taps[index];
  };
  await save(0, list("jazz"));
  expect(useFollowedHashtags().follows("jazz")).toBe(true);
  await save(1, list());
  expect(useFollowedHashtags().follows("jazz")).toBe(true);
  await save(2, list("jazz"));
  expect(useFollowedHashtags().tags).toEqual(["jazz"]);
});

it("keeps nothing for another account, not even a late answer", async () => {
  let answer: (value: unknown) => void = () => undefined;
  apiRequest.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
  const late = loadFollowedHashtags();
  signIn(2);
  answer(list("jazz"));
  await late;
  expect(useFollowedHashtags().tags).toEqual([]);
  signIn(null);
  await setHashtagFollowed("jazz", true);
  expect(apiRequest).toHaveBeenCalledTimes(1);
});

it("reads the list again after a change on another device, also when it was just being read", async () => {
  refreshFollowedHashtags();
  expect(apiRequest).not.toHaveBeenCalled();
  apiRequest.mockResolvedValueOnce(list("jazz"));
  await loadFollowedHashtags();
  const answers: ((value: unknown) => void)[] = [];
  apiRequest.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
  refreshFollowedHashtags();
  refreshFollowedHashtags();
  expect(answers).toHaveLength(1);
  answers[0]!(list("jazz"));
  await vi.waitFor(() => expect(answers).toHaveLength(2));
  answers[1]!(list("jazz", "vinyl"));
  await vi.waitFor(() => expect(useFollowedHashtags().tags).toEqual(["jazz", "vinyl"]));
});
