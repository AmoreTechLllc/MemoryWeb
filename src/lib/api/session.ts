import type { MemoryApiSession } from "./types";

const SESSION_KEY = "paper-api-session";

export function readApiSession(): MemoryApiSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as MemoryApiSession;
    if (!session.token || !session.expiresAt || Date.parse(session.expiresAt) <= Date.now()) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function saveApiSession(session: MemoryApiSession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearApiSession() {
  localStorage.removeItem(SESSION_KEY);
}
