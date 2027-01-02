import { afterEach, beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("./api/taste", async (original) => ({ ...(await original<object>()), fetchForYouTaste: api.read }));
vi.mock("./api/session", async (original) => ({ ...(await original<object>()), readApiSession: () => ({ token: "t", user: { id: 7 } }) }));

import type { Post } from "./api/types";
import { currentTaste, dropChoices, forgetTaste, noteChoice, readTaste } from "./forYouTaste";

const choice = (author: string) => ({ post: `of ${author}`, event: "less", reason: "person", at: new Date().toISOString(), author, numbers: null, about: [] });
const answer = (...authors: string[]) => ({ choices: authors.map(choice), interests: [], days: 90, complete: true });
const post = (author: string) => ({ id: author, author: { id: author }, live: { uri: `of ${author}`, taste: { numbers: "x", about: [] } } }) as unknown as Post;
const people = () => [...(currentTaste()?.people.keys() ?? [])].sort();
function open<T>() {
  let settle!: (value: T) => void;
  const promise = new Promise<T>((resolve) => { settle = resolve; });
  return { promise, settle };
}

beforeEach(() => { vi.stubGlobal("window", globalThis); vi.useFakeTimers(); api.read.mockReset(); forgetTaste(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it.each(["while the choice is still being saved", "once it was saved"])("keeps a choice when an older answer comes %s", async (when) => {
  const saved = open<boolean>();
  noteChoice("of bo", "less", "person", post("bo"), saved.promise);
  const old = open<ReturnType<typeof answer>>();
  api.read.mockReturnValueOnce(old.promise).mockResolvedValue(answer("ann", "bo"));
  const reading = readTaste();
  if (when === "once it was saved") { saved.settle(true); await vi.advanceTimersByTimeAsync(0); }
  old.settle(answer("ann"));
  await reading;
  expect(people()).toEqual(["bo"]);
  saved.settle(true);
  await vi.advanceTimersByTimeAsync(2100);
  expect(people()).toEqual(["ann", "bo"]);
});

it("doesn't bring back what is being taken back, and reads again until that is settled", async () => {
  api.read.mockResolvedValueOnce(answer("ann", "bo"));
  await readTaste();
  const undone = open<boolean>();
  dropChoices(["of bo"], undone.promise);
  api.read.mockResolvedValue(answer("ann", "bo"));
  await readTaste(true);
  await vi.advanceTimersByTimeAsync(2100);
  expect(people()).toEqual(["ann"]);
  api.read.mockResolvedValue(answer("ann"));
  undone.settle(true);
  await vi.advanceTimersByTimeAsync(2100);
  expect(people()).toEqual(["ann"]);
});

it("is what the Pod has again when a choice couldn't be saved", async () => {
  api.read.mockResolvedValue(answer("ann"));
  await readTaste();
  noteChoice("of bo", "less", "person", post("bo"), Promise.resolve(false));
  expect(people()).toEqual(["ann", "bo"]);
  await vi.advanceTimersByTimeAsync(1600);
  expect(people()).toEqual(["ann"]);
});
