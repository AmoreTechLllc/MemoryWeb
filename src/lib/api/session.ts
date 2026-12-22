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

export function saveApiSession(session: MemoryApiSession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  announceSessionChange();
}

export function clearApiSession() {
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
