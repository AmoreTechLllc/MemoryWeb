// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { apiRequest } from "./api/client";
import { readApiSession, setLeaving } from "./api/session";
import type { MemoryApiSession } from "./api/types";
import { otherAccounts, showAccount } from "./deviceAccounts";
import { signOutHere, switchAccount } from "./switchAccount";

const reopen = vi.hoisted(() => vi.fn());
vi.mock("./reopen", () => ({ ONBOARDED_KEY: "paper-onboarding-complete", reopen }));
vi.mock("./push", () => ({ leavePush: vi.fn(async () => undefined), dropHere: vi.fn(async () => undefined) }));
vi.mock("./ai/ownAi", () => ({ forgetOwnAi: vi.fn() }));
vi.mock("./translation/ownService", () => ({ forgetOwnTranslation: vi.fn() }));

const session = (id: number): MemoryApiSession => ({
  token: `tok-${id}`,
  expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  user: { id, name: `user${id}`, email: "", webId: `https://pod.example/${id}`, providerEndpoint: "https://pod.example", atprotoDid: null, atprotoHandle: null },
} as MemoryApiSession);
const post = () => apiRequest("posts", { method: "POST", body: "{}" });
let sent: string[];
let answer: (() => void)[];
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  setLeaving(false);
  sent = [];
  answer = [];
  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => {
    sent.push(`${new URL(url).pathname} ${new Headers(init.headers).get("Authorization")}`);
    return new Promise((resolve) => answer.push(() => resolve(new Response("{}", { status: 200 }))));
  }));
  showAccount(session(2));
  showAccount(session(1));
});
afterEach(() => vi.unstubAllGlobals());
const turn = () => new Promise((resolve) => setTimeout(resolve, 5));

it("waits for what is being posted, and posts nothing more as the other account", async () => {
  const first = post();
  const change = switchAccount(2);
  await turn();
  expect(readApiSession()?.user.id).toBe(1);
  await expect(post()).rejects.toMatchObject({ code: "ACCOUNT_CHANGED" });
  answer[0]();
  await first;
  expect(await change).toBe(true);
  expect(readApiSession()?.user.id).toBe(2);
  // The page is still there until the new one opens.
  await expect(post()).rejects.toMatchObject({ code: "ACCOUNT_CHANGED" });
  expect(sent).toEqual(["/v1/posts Bearer tok-1"]);
  expect(reopen).toHaveBeenCalledTimes(1);
});

it("signs one out and shows the next, and the page left behind posts nothing", async () => {
  const change = signOutHere();
  await turn();
  await expect(post()).rejects.toMatchObject({ code: "ACCOUNT_CHANGED" });
  answer[0]();
  expect(await change).toBe(true);
  await expect(post()).rejects.toMatchObject({ code: "ACCOUNT_CHANGED" });
  expect(sent).toEqual(["/v1/logout Bearer tok-1"]);
  expect(readApiSession()?.user.id).toBe(2);
  expect(otherAccounts()).toEqual([]);
});

it("signs all out", async () => {
  expect(await signOutHere({ all: true })).toBe(false);
  expect(readApiSession()).toBeNull();
  expect(otherAccounts()).toEqual([]);
  expect(sent.sort()).toEqual(["/v1/logout Bearer tok-1", "/v1/logout Bearer tok-2"]);
  expect(reopen).not.toHaveBeenCalled();
});
