// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readApiSession } from "../lib/api/session";
import type { MemoryApiSession } from "../lib/api/types";
import { otherAccounts, showAccount } from "../lib/deviceAccounts";
import AccountChangedNotice from "./AccountChangedNotice";
import Drawer from "./Drawer";

const reopen = vi.hoisted(() => vi.fn());
vi.mock("../lib/reopen", () => ({ ONBOARDED_KEY: "paper-onboarding-complete", reopen }));
const begin = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("../lib/api/auth", () => ({ beginPodSignIn: begin, signOut: vi.fn() }));
const leavePush = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("../lib/push", () => ({ leavePush, dropHere: vi.fn() }));
vi.mock("framework7-react", () => ({ f7: { views: {}, tab: { show: vi.fn() } }, f7ready: vi.fn() }));
vi.mock("../lib/api/activity", () => ({ useActivityBadge: () => undefined }));
vi.mock("../lib/chatUnread", () => ({ useChatBadge: () => undefined }));
vi.mock("../lib/clipPlayback", () => ({ prepareClipTabChange: vi.fn() }));

const session = (id: number, left = 3_600_000): MemoryApiSession => ({
  token: `tok-${id}`,
  expiresAt: new Date(Date.now() + left).toISOString(),
  user: { id, name: `user${id}`, email: "", webId: `https://pod.example/${id}`, providerEndpoint: "https://pod.example", atprotoDid: null, atprotoHandle: `user${id}.example` },
} as MemoryApiSession);

let root: Root;
const onSignOut = vi.fn();
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((one) => one.textContent?.includes(text));
const tap = (text: string) => act(async () => button(text)!.click());

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
  vi.clearAllMocks();
  localStorage.clear();
  showAccount(session(1));
  showAccount(session(2));
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<I18nProvider i18n={i18n}><Drawer open onClose={vi.fn()} onSignOut={onSignOut} activeTab="home" /><AccountChangedNotice /></I18nProvider>));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});
const openList = () => act(async () => document.querySelector<HTMLButtonElement>("button[aria-expanded]")!.click());

it("shows another account with a tap", async () => {
  expect(button("@user1.example")).toBeUndefined();
  await openList();
  await tap("@user1.example");
  expect(leavePush).toHaveBeenCalledTimes(1);
  expect(readApiSession()?.user.id).toBe(1);
  expect(otherAccounts().map(({ id }) => id)).toEqual([2]);
  expect(reopen).toHaveBeenCalledTimes(1);
});

it("adds one at the Pod, and the one shown stays signed in", async () => {
  await openList();
  await tap("Add another account");
  expect(begin).toHaveBeenCalledWith({ add: true });
  expect(readApiSession()?.user.id).toBe(2);
});

it("asks before what is being written is lost", async () => {
  const field = document.body.appendChild(document.createElement("textarea"));
  field.value = "Half a post";
  await openList();
  await tap("@user1.example");
  expect(readApiSession()?.user.id).toBe(2);
  await tap("Cancel");
  expect(reopen).not.toHaveBeenCalled();
  await tap("@user1.example");
  await act(async () => [...document.querySelectorAll<HTMLButtonElement>("[role=alertdialog] button")][0].click());
  expect(readApiSession()?.user.id).toBe(1);
});

it("asks which accounts to sign out", async () => {
  await tap("Sign out");
  expect(onSignOut).not.toHaveBeenCalled();
  await tap("Sign out of all accounts");
  expect(onSignOut).toHaveBeenCalledWith(true);
});

it("stops a tab whose account another tab changed, and can go back to it", async () => {
  // What another tab writes.
  const kept = { session: session(2), face: { name: "user2", handle: "@user2.example" } };
  localStorage.setItem("paper-accounts", JSON.stringify([kept]));
  localStorage.setItem("paper-api-session", JSON.stringify(session(1)));
  await act(async () => window.dispatchEvent(new StorageEvent("storage", { key: "paper-api-session" })));
  expect(document.querySelector("[role=alertdialog]")?.textContent).toContain("user1");
  await tap("Go back to the account before");
  expect(readApiSession()?.user.id).toBe(2);
  expect(document.querySelector("[role=alertdialog]")).toBeNull();
  expect(reopen).not.toHaveBeenCalled();
});
