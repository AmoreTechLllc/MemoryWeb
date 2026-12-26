import { followStream } from "./liveStream";

/** What of the signed-in account's own can change: its notifications, or its encrypted chat. */
export type AccountChange = "activity" | "chat";

const listeners: Record<AccountChange, Set<() => void>> = { activity: new Set(), chat: new Set() };
let stop: (() => void) | null = null;
let live = false;

/** Whether the account's stream is there now. While it isn't, changes are only found by reading on a timer. */
export const accountStreamLive = () => live;

const tell = (what: AccountChange) => {
  for (const listener of [...listeners[what]]) listener();
};

const tellAll = () => {
  tell("activity");
  tell("chat");
};

function start() {
  // A read that a change asked for may have failed while the device had no connection.
  window.addEventListener("online", tellAll);
  const stopStream = followStream<{ changed?: unknown }>("account", {}, {
    items: (items) => {
      const changed = new Set(items.map((item) => item.changed));
      if (changed.has("activity")) tell("activity");
      if (changed.has("chat")) tell("chat");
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
 * Calls onChange within a second or two of a change to the account's own notifications or chat, from the account's Pod.
 * One stream serves every listener: it is opened by the first and closed with the last. Callers keep a timer too.
 */
export function onAccountChange(what: AccountChange, onChange: () => void): () => void {
  listeners[what].add(onChange);
  stop ??= start();
  return () => {
    listeners[what].delete(onChange);
    if (!listeners.activity.size && !listeners.chat.size) {
      stop?.();
      stop = null;
    }
  };
}
