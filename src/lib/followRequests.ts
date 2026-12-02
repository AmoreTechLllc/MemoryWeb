import { useSyncExternalStore } from "react";

export const followRequests: { id: string; name: string; handle: string; when: string; bio: string; alreadyFollowing?: boolean }[] = [
  { id: "della-nwankwo", name: "Della Nwankwo", handle: "@della@photog.social", when: "35m", bio: "Shoots Portra on a Pentax 67. Mostly harbours." },
  { id: "gus-pyle", name: "Gus Pyle", handle: "@gus@mastodon.art", when: "5h", bio: "Printmaker. Linocuts, letterpress, too much ink.", alreadyFollowing: true },
  { id: "wayne-tsai", name: "Wayne Tsai", handle: "@wtsai@friendica.world", when: "1d", bio: "Urban planner. Writes about bike lanes and bad bus maps." },
];

export type FollowRequestState = Record<string, "accepted" | "declined" | "dismissed">;
const STORAGE_KEY = "paper-follow-request-states";
const CHANGE_EVENT = "paper-follow-requests-change";
const EMPTY_STATE: FollowRequestState = {};
let cachedStorageValue: string | null | undefined;
let cachedState: FollowRequestState = EMPTY_STATE;

function readState(): FollowRequestState {
  let storedValue: string | null;
  try {
    storedValue = localStorage.getItem(STORAGE_KEY);
  } catch {
    return cachedState;
  }

  // useSyncExternalStore requires the same snapshot reference until the data changes.
  if (storedValue === cachedStorageValue) return cachedState;
  cachedStorageValue = storedValue;

  try {
    const stored: unknown = JSON.parse(storedValue ?? "{}");
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
      cachedState = EMPTY_STATE;
      return cachedState;
    }
    cachedState = Object.fromEntries(Object.entries(stored).filter((entry): entry is [string, "accepted" | "declined" | "dismissed"] => entry[1] === "accepted" || entry[1] === "declined" || entry[1] === "dismissed"));
    return cachedState;
  } catch {
    cachedState = EMPTY_STATE;
    return cachedState;
  }
}

function subscribe(callback: () => void) {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function updateFollowRequest(id: string, state: "accepted" | "declined") {
  const next = { ...readState(), [id]: state };
  saveState(next);
}

export function dismissFollowRequest(id: string) {
  saveState({ ...readState(), [id]: "dismissed" });
}

export function restoreFollowRequest(id: string) {
  const next = { ...readState() };
  delete next[id];
  saveState(next);
}

function saveState(next: FollowRequestState) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* Keep the current screen usable without storage. */ }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useFollowRequests() {
  const states = useSyncExternalStore(subscribe, readState, () => EMPTY_STATE);
  return { states, pending: followRequests.filter((request) => !states[request.id]).length };
}
