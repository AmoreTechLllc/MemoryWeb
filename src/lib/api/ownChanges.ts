/** What the account's other devices are told about (Memory's services/ownChanges decides the same way). */
export type OwnChange = "settings" | "bookmarks";

/** Word of a change made here comes back to this device as well, within this long. */
const ECHO_MS = 10_000;
const changedAt: Record<OwnChange, number> = { settings: -Infinity, bookmarks: -Infinity };

function changedBy(path: string, init: RequestInit): OwnChange | null {
  if ((init.method ?? "GET").toUpperCase() === "GET") return null;
  if (/^bookmarks(\?|$)/.test(path)) return "bookmarks";
  if (/^(at\/moderation\/|accounts\/(follow|unfollow)$|follows$|hashtags\/follows$)/.test(path)) return "settings";
  // Keyword filters are kept in the vault; its other items are encrypted chat's.
  if (path === "chat/e2ee/vault" && typeof init.body === "string" && init.body.includes('"kind":"filters"')) return "settings";
  return null;
}

/** Called around each request that this device sends. */
export function noteSent(path: string, init: RequestInit) {
  const what = changedBy(path.replace(/^\/+/, ""), init);
  if (what) changedAt[what] = Date.now();
}

/** Whether word of a change now is most likely this device's own. */
export const changedHereLately = (what: OwnChange) => Date.now() - changedAt[what] < ECHO_MS;
