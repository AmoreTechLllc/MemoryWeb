import { useEffect, useState, useSyncExternalStore } from "react";
import { apiRequest } from "./api/client";
import { useSignedInUserId } from "./api/session";
import { notifySettingsChanged, subscribeSettings } from "./settings";

// One-time prompts the person closed. Memory keeps them with the account, so one closed here doesn't come back after
// a new sign-in or on another device; this device keeps them too, for when Memory can't be reached.

export type Prompt = "presence";

const keyOf = (user: number | null) => `paper-closed-prompts:${user ?? ""}`;
/** Closed during this visit, for when this device can't store anything. */
const closedNow = new Map<string, Set<string>>();

function stored(user: number | null): string {
  try {
    return localStorage.getItem(keyOf(user)) ?? "";
  } catch {
    return "";
  }
}

const closedHere = (user: number | null, prompt: Prompt) => stored(user).split(",").includes(prompt) || closedNow.get(keyOf(user))?.has(prompt) === true;

function keepHere(user: number | null, prompt: Prompt) {
  if (closedHere(user, prompt)) return;
  const key = keyOf(user);
  closedNow.set(key, new Set(closedNow.get(key)).add(prompt));
  try {
    localStorage.setItem(key, [...stored(user).split(",").filter(Boolean), prompt].join(","));
  } catch {
    // Memory still has it.
  }
  notifySettingsChanged();
}

// Tried again the next time the prompt's page opens.
const saveClosed = (prompt: Prompt) => void apiRequest(`prompts/closed/${prompt}`, { method: "PUT" }).catch(() => undefined);

/** Whether to show a prompt, and what closes it for good. Until Memory has said it wasn't closed elsewhere, it isn't shown. */
export function usePrompt(prompt: Prompt): { shown: boolean; close: () => void } {
  const user = useSignedInUserId();
  const closed = useSyncExternalStore(subscribeSettings, () => closedHere(user, prompt));
  const [openFor, setOpenFor] = useState<number | null>(null);

  useEffect(() => {
    if (user === null) return;
    let left = false;
    apiRequest<{ data: { closed: string[] } }>("prompts/closed").then(({ data }) => {
      if (left) return;
      if (data.closed.includes(prompt)) keepHere(user, prompt);
      else if (closedHere(user, prompt)) saveClosed(prompt);
      else setOpenFor(user);
    }).catch(() => undefined);
    return () => { left = true; };
  }, [user, prompt]);

  return {
    shown: !closed && (user === null || openFor === user),
    close: () => {
      keepHere(user, prompt);
      if (user !== null) saveClosed(prompt);
    },
  };
}
