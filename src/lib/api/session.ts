import { useSyncExternalStore } from "react";
import type { MemoryApiSession } from "./types";

const SESSION_KEY = "paper-api-session";
/** Fired on this window whenever the session is saved or cleared. */
export const SESSION_CHANGE_EVENT = "paper:session-change";

function announceSessionChange() {
  window.dispatchEvent(new Event(SESSION_CHANGE_EVENT));
}

export function readApiSession(): MemoryApiSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as MemoryApiSession;
    if (!session.token || !session.expiresAt || Date.parse(session.expiresAt) <= Date.now()) {
      localStorage.removeItem(SESSION_KEY);
      // Told after this read returns (it may run while React renders), so what follows the session sees it end.
      setTimeout(announceSessionChange, 0);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

/**
 * The account this tab is showing. Another tab can change to another account, and what is open here (a half-written
 * post, a list being changed) is still this one's: lib/api/client.ts sends nothing as the other account from here.
 */
let shownHere: number | null = null;

/** The account now signed in, when another tab changed it from the one this tab shows. */
export function changedElsewhere(): MemoryApiSession | null {
  const session = readApiSession();
  if (!session) return null;
  shownHere ??= session.user.id;
  return session.user.id === shownHere ? null : session;
}

let leaving = false;
/** Set while this page is about to open afresh as another account: its screens are still the one before's. */
export function setLeaving(now: boolean) {
  leaving = now;
}
export const isLeaving = () => leaving;

export const accountShownHere = () => shownHere;

export function saveApiSession(session: MemoryApiSession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  shownHere = session.user.id;
  announceSessionChange();
}

export function clearApiSession() {
  shownHere = null;
  localStorage.removeItem(SESSION_KEY);
  announceSessionChange();
}

/** Calls onChange when the session is saved or cleared, in this tab or another one. */
export function subscribeToSession(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === SESSION_KEY || event.key === null) onChange();
  };
  window.addEventListener(SESSION_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(SESSION_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** The signed-in account's id, or null when signed out; updates when the session is saved or cleared. */
export function useSignedInUserId(): number | null {
  const id = useSyncExternalStore(subscribeToSession, () => readApiSession()?.user.id ?? null);
  return typeof id === "number" ? id : null;
}
