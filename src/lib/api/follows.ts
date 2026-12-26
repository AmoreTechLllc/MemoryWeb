import { useSyncExternalStore } from "react";
import { apiRequest } from "./client";
import { readApiSession, subscribeToSession } from "./session";

// Whom the account follows, as far as Paper's screens have been told: every button for the same person agrees.

export type FollowState = { following: boolean; requested: boolean };
export type Relationship = FollowState & { isSelf: boolean };

/** Follows made here since a screen was read. */
const changed = new Map<string, FollowState>();
/** What Memory answered for people in a list, and when. */
const answered = new Map<string, Relationship & { at: number }>();
const asking = new Set<string>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
/** Counts changes of account, so an answer for the one before is dropped. */
let generation = 0;

if (typeof window !== "undefined") {
  subscribeToSession(() => {
    generation += 1;
    changed.clear();
    answered.clear();
    asking.clear();
    tell();
  });
}

const PER_REQUEST = 20;
const KEEP_MS = 60_000;

const watchers = new Set<(id: string, state: FollowState) => void>();

/** Hears of every follow and unfollow made anywhere in Paper, for a screen that keeps its own copy of a profile. */
export function onFollowChange(watcher: (id: string, state: FollowState) => void): () => void {
  watchers.add(watcher);
  return () => { watchers.delete(watcher); };
}

export function noteFollow(id: string, { following, requested }: FollowState) {
  changed.set(id, { following, requested });
  const known = answered.get(id);
  if (known) answered.set(id, { ...known, following, requested });
  tell();
  watchers.forEach((watcher) => watcher(id, { following, requested }));
}

export function useFollowState(person: FollowState & { id: string }): FollowState {
  return useSyncExternalStore(listen, () => changed.get(person.id)) ?? person;
}

/** Whether the account follows someone in a list; undefined until `askRelationships` has the answer. */
export function useRelationship(id: string | undefined): Relationship | undefined {
  return useSyncExternalStore(listen, () => (id ? answered.get(id) : undefined));
}

/** Reads whether the account follows these people, leaving out who was just asked about. */
export async function askRelationships(ids: string[]): Promise<void> {
  if (!readApiSession()) return;
  const now = Date.now();
  const open = [...new Set(ids)].filter((id) => !asking.has(id) && now - (answered.get(id)?.at ?? 0) > KEEP_MS);
  const asked = generation;
  open.forEach((id) => asking.add(id));
  const pages = Array.from({ length: Math.ceil(open.length / PER_REQUEST) }, (_, page) => open.slice(page * PER_REQUEST, (page + 1) * PER_REQUEST));
  await Promise.all(pages.map(async (page) => {
    // A follow made while the answer is on its way is newer than the answer.
    const before = new Map(page.map((id) => [id, changed.get(id)]));
    try {
      const { data } = await apiRequest<{ data: (Relationship & { id: string })[] }>("accounts/relationships", { method: "POST", body: JSON.stringify({ ids: page }) });
      if (asked !== generation) return;
      for (const { id, following, requested, isSelf } of data) {
        const since = changed.get(id);
        const state = since && since !== before.get(id) ? since : { following: following === true, requested: requested === true };
        if (since) changed.set(id, state);
        answered.set(id, { ...state, isSelf: isSelf === true, at: Date.now() });
      }
    } catch {
      // Without an answer there is no button; the list asks again the next time it is shown.
    } finally {
      if (asked === generation) page.forEach((id) => asking.delete(id));
    }
  }));
  if (asked === generation) tell();
}
