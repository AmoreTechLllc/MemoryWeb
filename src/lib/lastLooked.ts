import { useCallback, useEffect, useState } from "react";

// When the account last had Following open on this device. Coming back after a while, Home asks Memory for what
// the people it follows posted in between, from across that whole time and not only its last hour.

/** Back sooner than this, nothing was missed: the list itself still shows it. Memory asks for the same. */
export const AWAY_MIN_MS = 3_600_000;
/** While Following is read, the time is kept this often at most. */
const KEEP_MS = 60_000;

const keyOf = (user: number) => `paper-following-looked:${user}`;

/** What was kept, when it is a time this device could have kept: a date that reads, not after `now`. */
export function lookedAt(kept: string | null, now: number): number | null {
  const time = kept ? Date.parse(kept) : NaN;
  return Number.isFinite(time) && time <= now ? time : null;
}

/** The time away to ask Memory about, or null when it was short or nothing was kept. */
export function awaySince(kept: string | null, now: number): string | null {
  const time = lookedAt(kept, now);
  return time !== null && now - time >= AWAY_MIN_MS ? new Date(time).toISOString() : null;
}

function read(user: number): string | null {
  try {
    return localStorage.getItem(keyOf(user));
  } catch {
    return null;
  }
}

function keep(user: number, now: number) {
  try {
    localStorage.setItem(keyOf(user), new Date(now).toISOString());
  } catch {
    // A device that stores nothing is never told what it missed.
  }
}

/**
 * Since when `user` was away from Following, while `open` says it is the tab on Home: set when they come back to it
 * after an hour or more, until `close` or another account. Reading is what counts as being there (the app coming
 * to the front, a scroll, a tap, a key), so a window left open overnight was away too.
 */
export function useAwaySince(user: number | null, open: boolean): { since: string | null; close: () => void } {
  const [away, setAway] = useState<{ user: number; since: string } | null>(null);

  useEffect(() => {
    if (user === null || !open) return;
    // When this page last kept the time: nothing is read from the device more often than KEEP_MS.
    let kept = -Infinity;
    const look = () => {
      const now = Date.now();
      if (document.visibilityState !== "visible" || now - kept < KEEP_MS) return;
      const since = awaySince(read(user), now);
      if (since) setAway({ user, since });
      kept = now;
      keep(user, now);
    };
    // Leaving moves the time only on from a visit that was read: a page opened in the background wasn't there.
    const leave = () => {
      if (Number.isFinite(kept)) keep(user, Date.now());
      kept = -Infinity;
    };
    const onVisibility = () => (document.visibilityState === "visible" ? look() : leave());
    look();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", leave);
    const reading = { capture: true, passive: true } as const;
    for (const type of ["scroll", "pointerdown", "keydown"]) window.addEventListener(type, look, reading);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", leave);
      for (const type of ["scroll", "pointerdown", "keydown"]) window.removeEventListener(type, look, reading);
    };
  }, [user, open]);

  const close = useCallback(() => setAway(null), []);
  return { since: away && away.user === user ? away.since : null, close };
}
