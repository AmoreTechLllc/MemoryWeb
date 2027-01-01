import { useSyncExternalStore } from "react";
import { readApiSession } from "./api/session";
import { notifySettingsChanged, subscribeSettings } from "./settings";

// Your private notes on other people, kept on this device and apart for each account that signs in here.

export const MAX_NOTE = 500;
const PREFIX = "paper-profile-notes:";
const keyOf = (user: number | null) => `${PREFIX}${user ?? ""}`;

function read(user: number | null): string {
  try {
    return localStorage.getItem(keyOf(user)) ?? "{}";
  } catch {
    return "{}";
  }
}

function parse(stored: string): Record<string, string> {
  try {
    const notes: unknown = JSON.parse(stored);
    if (notes && typeof notes === "object" && !Array.isArray(notes)) {
      return Object.fromEntries(Object.entries(notes).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
    }
  } catch {
    // Not notes.
  }
  return {};
}

export function useProfileNote(user: number | null, account: string | null): string {
  const notes = parse(useSyncExternalStore(subscribeSettings, () => read(user)));
  return user !== null && account && Object.hasOwn(notes, account) ? notes[account] : "";
}

/** Whether it was saved. An empty note is taken away. */
export function saveProfileNote(account: string, note: string): boolean {
  const user = readApiSession()?.user.id ?? null;
  if (user === null) return false;
  try {
    const notes = new Map(Object.entries(parse(read(user))));
    const text = note.trim().slice(0, MAX_NOTE);
    if (text) notes.set(account, text);
    else notes.delete(account);
    localStorage.setItem(keyOf(user), JSON.stringify(Object.fromEntries(notes)));
  } catch {
    return false;
  }
  notifySettingsChanged();
  return true;
}
