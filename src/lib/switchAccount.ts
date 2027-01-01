import { useSyncExternalStore } from "react";
import { beginPodSignIn, signOut } from "./api/auth";
import { changesSent } from "./api/client";
import { accountShownHere, changedElsewhere, readApiSession, subscribeToSession } from "./api/session";
import type { MemoryApiSession } from "./api/types";
import { nextAccount, otherAccounts, showAccount, subscribeToAccounts, waitingSession, type DeviceAccount } from "./deviceAccounts";
import { dropHere, leavePush } from "./push";

const ONBOARDED_KEY = "paper-onboarding-complete";
const SENDING_MS = 8_000;
const ENDING_MS = 1_500;
const after = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Opens Paper afresh as the account now signed in, so nothing read for the one before it is left on screen. */
function reopen() {
  localStorage.setItem(ONBOARDED_KEY, "yes");
  window.location.replace("/");
}

/** Shows another account that is signed in on this device. False when its sign-in has run out. */
export async function switchAccount(id: number): Promise<boolean> {
  if (!waitingSession(id)) return false;
  // What is being saved or posted is the account's that asked for it, and goes out first.
  await changesSent(SENDING_MS);
  await leavePush();
  const session = waitingSession(id);
  if (!session) return false;
  showAccount(session);
  reopen();
  return true;
}

/** The person picks the account at their Pod. The one shown now stays signed in. */
export const addAccount = () => beginPodSignIn({ add: true });

/**
 * A finished sign-in: the new account is shown, and one that was shown waits. True when Paper is opening afresh for it,
 * which a sign-up does not: it still has questions to ask.
 */
export async function enterAccount(session: MemoryApiSession, { signup = false }: { signup?: boolean } = {}): Promise<boolean> {
  const before = readApiSession()?.user.id;
  if (before !== undefined && before !== session.user.id) await leavePush();
  const changed = showAccount(session);
  if (!changed || signup) return false;
  reopen();
  return true;
}

/** Signs the account shown out, or all of them. True when another account is shown next, and Paper opens afresh. */
export async function signOutHere({ all = false }: { all?: boolean } = {}): Promise<boolean> {
  const next = all ? null : nextAccount();
  const ended = Promise.allSettled([dropHere(), signOut({ all })]);
  if (!next) {
    localStorage.removeItem(ONBOARDED_KEY);
    return false;
  }
  showAccount(next);
  await Promise.race([ended, after(ENDING_MS)]);
  reopen();
  return true;
}

let listed: DeviceAccount[] = [];
/** The same list until it changes, as React asks. */
function snapshot() {
  const now = otherAccounts();
  if (JSON.stringify(now) !== JSON.stringify(listed)) listed = now;
  return listed;
}

export const useOtherAccounts = () => useSyncExternalStore(subscribeToAccounts, snapshot);

/** A tab the browser brings back from its memory heard nothing while it was away. */
function subscribeToTab(onChange: () => void) {
  const stop = subscribeToSession(onChange);
  window.addEventListener("pageshow", onChange);
  return () => {
    stop();
    window.removeEventListener("pageshow", onChange);
  };
}

/** The account another tab changed to, while this tab still has the one before it open. */
export function useChangedElsewhere() {
  const id = useSyncExternalStore(subscribeToTab, () => changedElsewhere()?.user.id ?? null);
  return id === null ? null : changedElsewhere()?.user ?? null;
}

/** Shows this tab's account again, with what is open here as it was. False when it is signed out. */
export async function takeBack(): Promise<boolean> {
  const session = waitingSession(accountShownHere() ?? -1);
  if (!session) return false;
  showAccount(session);
  return true;
}

/** Goes on as the account the other tab shows. */
export const follow = reopen;
