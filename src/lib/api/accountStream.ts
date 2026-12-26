import { followStream } from "./liveStream";

/** What of the signed-in account's own can change: its notifications, its encrypted chat, what it hides
 * and whom it follows ("settings"), or its bookmarks. */
export type AccountChange = "activity" | "chat" | "settings" | "bookmarks";

const KINDS: readonly AccountChange[] = ["activity", "chat", "settings", "bookmarks"];
/** Whether the stream said so, or it only may have changed while the stream wasn't there. */
type OnChange = (said: boolean) => void;
const listeners: Record<AccountChange, Set<OnChange>> = { activity: new Set(), chat: new Set(), settings: new Set(), bookmarks: new Set() };
let stop: (() => void) | null = null;
let live = false;

/** Whether the account's stream is there now. While it isn't, changes are only found by reading on a timer. */
export const accountStreamLive = () => live;

const tell = (what: AccountChange, said: boolean) => {
  for (const listener of [...listeners[what]]) listener(said);
};

const tellAll = () => {
  for (const what of KINDS) tell(what, false);
};

function start() {
  // A read that a change asked for may have failed while the device had no connection.
  window.addEventListener("online", tellAll);
  const stopStream = followStream<{ changed?: unknown }>("account", {}, {
    items: (items) => {
      const changed = new Set(items.map((item) => item.changed));
      for (const what of KINDS) if (changed.has(what)) tell(what, true);
    },
    missed: tellAll,
    live: (now) => {
      live = now;
    },
  }, { atFirst: true });
  return () => {
    window.removeEventListener("online", tellAll);
    stopStream();
  };
}

/**
 * Calls onChange within a second or two of a change to something of the account's own.
 * One stream serves every listener: it is opened by the first and closed with the last. Callers keep a timer too.
 */
export function onAccountChange(what: AccountChange, onChange: OnChange): () => void {
  listeners[what].add(onChange);
  stop ??= start();
  return () => {
    listeners[what].delete(onChange);
    if (KINDS.every((kind) => !listeners[kind].size)) {
      stop?.();
      stop = null;
    }
  };
}
