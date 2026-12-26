import { useSyncExternalStore } from "react";
import { useSignedInUserId } from "./api/session";

// The unread count on the Chat tab and in the menu: what the Chat screen shows as unread, on both networks.

let state: { account: number | null; count: number } = { account: null, count: 0 };
const listeners = new Set<() => void>();

/** The Chat screen says what is unread in the inbox, as it draws it. */
export function setChatUnread(account: number | null, count: number) {
  if (state.account === account && state.count === count) return;
  state = { account, count };
  listeners.forEach((listener) => listener());
}

export const chatBadgeOf = (count: number): string | undefined => (count <= 0 ? undefined : count > 9 ? "9+" : String(count));

/** Signed out, the sample's "9+". */
export function useChatBadge(): string | undefined {
  const account = useSignedInUserId();
  const known = useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, () => state);
  if (account === null) return "9+";
  return known.account === account ? chatBadgeOf(known.count) : undefined;
}
