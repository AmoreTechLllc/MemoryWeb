import { useEffect, useSyncExternalStore } from "react";
import { apiRequest, MemoryApiRequestError } from "./client";
import { readApiSession, subscribeToSession } from "./session";

/**
 * Bluesky chat (chat.bsky.convo.*) for people on Bluesky only, through Memory and the account's Pod. It isn't
 * encrypted: Bluesky's chat service keeps it, as it does for any Bluesky account. People on the fediverse, and people
 * on both networks, get encrypted Chat instead (lib/e2ee).
 */

export type BlueskyMember = { did: string; handle: string; name: string; avatarUrl?: string };
export type BlueskyMessage = { id: string; text: string; sender: string; at: string; deleted: boolean };
export type BlueskyConversation = {
  id: string;
  members: BlueskyMember[];
  last: BlueskyMessage | null;
  unread: number;
  /** Someone wrote first and the account hasn't accepted yet. */
  request: boolean;
  muted: boolean;
};

export type BlueskyChatState =
  | { status: "loading" }
  /** The account has no Bluesky identity on its server, so there is no Bluesky chat. */
  | { status: "none" }
  | { status: "ready"; self: string; conversations: BlueskyConversation[] }
  | { status: "error"; message: string };

const LIST_EVERY_MS = 15_000;
const MAX_TEXT = 1000;

type Json = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");

function call<T>(method: "GET" | "POST", nsid: string, params: Record<string, string | string[] | unknown> = {}): Promise<T> {
  if (method === "POST") return apiRequest<T>(`chat/bsky/${nsid}`, { method: "POST", body: JSON.stringify(params) });
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const item of Array.isArray(value) ? value : [value]) if (typeof item === "string") search.append(key, item);
  }
  const text = search.toString();
  return apiRequest<T>(`chat/bsky/${nsid}${text ? `?${text}` : ""}`);
}

function memberOf(raw: unknown): BlueskyMember | null {
  const m = raw as Json | null;
  const did = str(m?.did);
  if (!did.startsWith("did:")) return null;
  const handle = str(m?.handle);
  return { did, handle: handle ? `@${handle}` : did, name: str(m?.displayName) || handle || did, avatarUrl: str(m?.avatar) || undefined };
}

export function messageOf(raw: unknown): BlueskyMessage | null {
  const m = raw as Json | null;
  const id = str(m?.id);
  const sender = str((m?.sender as Json | null)?.did);
  if (!id || !sender) return null;
  const deleted = str(m?.$type).endsWith("#deletedMessageView");
  return { id, text: deleted ? "" : str(m?.text), sender, at: str(m?.sentAt), deleted };
}

export function conversationOf(raw: unknown): BlueskyConversation | null {
  const c = raw as Json | null;
  const id = str(c?.id);
  if (!id) return null;
  return {
    id,
    members: (Array.isArray(c?.members) ? c.members : []).map(memberOf).filter((m): m is BlueskyMember => !!m),
    last: c?.lastMessage ? messageOf(c.lastMessage) : null,
    unread: typeof c?.unreadCount === "number" && c.unreadCount > 0 ? c.unreadCount : 0,
    request: c?.status === "request",
    muted: c?.muted === true,
  };
}

function refusal(error: unknown): string {
  if (error instanceof MemoryApiRequestError) {
    const upstream = (error.details as unknown as { upstream?: unknown } | undefined)?.upstream;
    if (error.code === "BSKY_CHAT_REFUSED") return upstream === "MessagesDisabled" || /disabled/i.test(error.message) ? "They don't take messages on Bluesky." : error.message;
    return error.message;
  }
  return "Bluesky chat isn't available right now.";
}

// One shared list for every screen that shows it, read again every 15 s while one is open.
let state: BlueskyChatState = { status: "loading" };
const listeners = new Set<() => void>();
let users = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let loading: Promise<void> | null = null;

function set(next: BlueskyChatState) {
  state = next;
  for (const l of listeners) l();
}

export function refreshBlueskyChat(): Promise<void> {
  if (loading) return loading;
  const self = readApiSession()?.user.atprotoDid ?? null;
  if (!self) {
    set({ status: "none" });
    return Promise.resolve();
  }
  loading = (async () => {
    try {
      const conversations: BlueskyConversation[] = [];
      let cursor: string | undefined;
      // The 100 most recent conversations, as Bluesky apps show them.
      for (let page = 0; page < 2; page++) {
        const result = await call<{ convos?: unknown[]; cursor?: unknown }>("GET", "chat.bsky.convo.listConvos", { limit: "50", ...(cursor ? { cursor } : {}) });
        for (const raw of result.convos ?? []) {
          const c = conversationOf(raw);
          if (c) conversations.push(c);
        }
        cursor = str(result.cursor) || undefined;
        if (!cursor) break;
      }
      set({ status: "ready", self, conversations });
    } catch (error) {
      if (error instanceof MemoryApiRequestError && (error.code === "NO_BLUESKY_ACCOUNT" || error.code === "CHAT_ACCESS_REQUIRED")) set({ status: "none" });
      else if (state.status !== "ready") set({ status: "error", message: refusal(error) });
    } finally {
      loading = null;
    }
  })();
  return loading;
}

export function useBlueskyChat(): BlueskyChatState {
  useEffect(() => {
    users++;
    void refreshBlueskyChat();
    if (!timer)
      timer = setInterval(() => {
        if (document.visibilityState === "visible") void refreshBlueskyChat();
      }, LIST_EVERY_MS);
    const off = subscribeToSession(() => {
      set({ status: "loading" });
      void refreshBlueskyChat();
    });
    return () => {
      off();
      users--;
      if (users <= 0 && timer) {
        clearInterval(timer);
        timer = null;
      }
    };
  }, []);
  return useSyncExternalStore(
    l => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** A conversation's messages, oldest first (the 100 newest). */
export async function blueskyMessages(convoId: string): Promise<BlueskyMessage[]> {
  const result = await call<{ messages?: unknown[] }>("GET", "chat.bsky.convo.getMessages", { convoId, limit: "100" });
  return (result.messages ?? []).map(messageOf).filter((m): m is BlueskyMessage => !!m).reverse();
}

/** The conversation with this person, made if needed; refused when they don't take messages from the account. */
export async function blueskyConversationWith(did: string): Promise<BlueskyConversation> {
  try {
    const availability = await call<{ canChat?: unknown; convo?: unknown }>("GET", "chat.bsky.convo.getConvoAvailability", { members: [did] });
    if (availability.canChat === false) throw new Error("They don't take messages from you on Bluesky.");
    const existing = availability.convo ? conversationOf(availability.convo) : null;
    if (existing) return existing;
    const made = conversationOf((await call<{ convo?: unknown }>("GET", "chat.bsky.convo.getConvoForMembers", { members: [did] })).convo);
    if (!made) throw new Error("Bluesky chat isn't available right now.");
    return made;
  } catch (error) {
    throw error instanceof MemoryApiRequestError ? new Error(refusal(error)) : error;
  }
}

export async function sendBlueskyText(convoId: string, text: string): Promise<BlueskyMessage> {
  const body = text.trim().slice(0, MAX_TEXT);
  if (!body) throw new Error("Write something first.");
  try {
    const sent = messageOf(await call("POST", "chat.bsky.convo.sendMessage", { convoId, message: { text: body } }));
    void refreshBlueskyChat();
    if (!sent) throw new Error("Couldn't send. Try again.");
    return sent;
  } catch (error) {
    throw error instanceof MemoryApiRequestError ? new Error(refusal(error)) : error;
  }
}

export async function markBlueskyRead(convoId: string): Promise<void> {
  await call("POST", "chat.bsky.convo.updateRead", { convoId }).catch(() => undefined);
  void refreshBlueskyChat();
}

export async function acceptBlueskyRequest(convoId: string): Promise<void> {
  await call("POST", "chat.bsky.convo.acceptConvo", { convoId });
  await refreshBlueskyChat();
}

export async function leaveBlueskyConversation(convoId: string): Promise<void> {
  await call("POST", "chat.bsky.convo.leaveConvo", { convoId });
  await refreshBlueskyChat();
}

export const BLUESKY_MAX_TEXT = MAX_TEXT;
