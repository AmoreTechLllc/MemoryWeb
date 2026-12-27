import { t } from "@lingui/core/macro";
import { useEffect, useSyncExternalStore } from "react";
import { toast } from "../toast";
import { apiRequest, MemoryApiRequestError } from "./client";
import { markFeedsStale } from "./feed";
import { readApiSession, subscribeToSession } from "./session";

/**
 * The hashtags the signed-in account follows, kept on its Pod. One copy for the whole app, so the hashtag's page,
 * search and Explore always agree. Tags are lower case without the #.
 */

/** Older than this, the list is read again when a screen that shows it opens: it may have changed on another device. */
const FRESH_MS = 60_000;

/** Each tap is its own object, so a save only ever settles the tap it was for. */
type Change = { follow: boolean };

type State = {
  /** The list as Memory last gave it; null until it is known. */
  saved: string[] | null;
  /** What was tapped last and isn't saved yet, by hashtag. It shows at once, and goes if the save fails. */
  changes: ReadonlyMap<string, Change>;
  failed: boolean;
};
const EMPTY: State = { saved: null, changes: new Map(), failed: false };

let state = EMPTY;
let account: number | null = null;
let readAt = 0;
let reading = false;
/** Changed on another device while the list was being read: read it once more. */
let readAgain = false;
/** Goes up with every save, so a list read before one never replaces the answer to it. */
let saves = 0;
let queue: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

const accountNow = () => readApiSession()?.user.id ?? null;

function forAccount() {
  const now = accountNow();
  if (now === account) return;
  account = now;
  readAt = 0;
  reading = false;
  readAgain = false;
  saves += 1;
  queue = Promise.resolve();
  set(EMPTY);
}
if (typeof window !== "undefined") subscribeToSession(forAccount);

function tagsOf(answer: unknown): string[] {
  const tags = (answer as { data?: { hashtags?: unknown } } | null)?.data?.hashtags;
  if (!Array.isArray(tags)) throw new Error("Not a list of hashtags");
  return tags.filter((tag): tag is string => typeof tag === "string" && tag.length > 0);
}

/** Reads the list unless it was read a moment ago. */
export async function loadFollowedHashtags(): Promise<void> {
  forAccount();
  if (account === null || reading || Date.now() - readAt < FRESH_MS) return;
  const askedFor = account;
  const savesBefore = saves;
  reading = true;
  try {
    const saved = tagsOf(await apiRequest("hashtags/follows"));
    if (account !== askedFor) return;
    if (saves === savesBefore) {
      readAt = Date.now();
      set({ saved, failed: false });
    }
  } catch {
    if (account === askedFor) set({ failed: true });
  } finally {
    if (account === askedFor) {
      reading = false;
      if (readAgain) refreshFollowedHashtags();
    }
  }
}

/** Takes in what another device followed or unfollowed. A list no screen has asked for yet is read when one does. */
export function refreshFollowedHashtags() {
  readAgain = reading;
  if (reading || state.saved === null) return;
  readAt = 0;
  void loadFollowedHashtags();
}

function errorText(error: unknown, tag: string, follow: boolean) {
  // Memory says what is wrong, and where to put it right, for these.
  if (error instanceof MemoryApiRequestError && (error.code === "HASHTAGS_ACCESS_REQUIRED" || error.code === "INVALID_HASHTAG")) return error.message;
  return follow ? t`#${tag} couldn’t be followed. Try again in a moment.` : t`#${tag} couldn’t be unfollowed. Try again in a moment.`;
}

/** Follows or unfollows a hashtag. Shows at once; changes are saved one after another. */
export function setHashtagFollowed(tag: string, follow: boolean): Promise<void> {
  forAccount();
  const askedFor = account;
  if (askedFor === null) return Promise.resolve();
  const change: Change = { follow };
  set({ changes: new Map(state.changes).set(tag, change) });
  saves += 1;
  const settle = (next: Partial<State>) => {
    const changes = new Map(state.changes);
    // Tapped again meanwhile: that later change is still on its way.
    if (changes.get(tag) === change) changes.delete(tag);
    set({ ...next, changes });
  };
  const run = async () => {
    if (account !== askedFor) return;
    try {
      const saved = tagsOf(await apiRequest("hashtags/follows", { method: "POST", body: JSON.stringify({ tag, follow }) }));
      if (account !== askedFor) return;
      saves += 1;
      readAt = Date.now();
      settle({ saved, failed: false });
      // For You has other posts now.
      markFeedsStale();
      if (follow) toast(t`#${tag} is in your For You feed`);
    } catch (error) {
      if (account !== askedFor) return;
      settle({});
      toast(errorText(error, tag, follow));
    }
  };
  queue = queue.then(run);
  return queue;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const snapshot = () => state;

/** The followed hashtags and whether they are known yet. */
export function useFollowedHashtags() {
  const { saved, changes, failed } = useSyncExternalStore(subscribe, snapshot);
  useEffect(() => { void loadFollowedHashtags(); }, []);
  const follows = (tag: string) => changes.get(tag)?.follow ?? saved?.includes(tag) ?? false;
  const added = [...changes].filter(([tag, { follow }]) => follow && !saved?.includes(tag)).map(([tag]) => tag);
  return {
    tags: [...(saved ?? []).filter(follows), ...added],
    follows,
    /** Unknown while it loads; when it can't be read, the button still works, since following twice changes nothing. */
    known: saved !== null || failed,
  };
}
