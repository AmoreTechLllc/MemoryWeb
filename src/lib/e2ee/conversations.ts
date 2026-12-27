import { t } from "@lingui/core/macro";
import { useEffect, useSyncExternalStore } from "react";
import { accountStreamLive, onAccountChange } from "../api/accountStream";
import { MemoryApiRequestError } from "../api/client";
import { readApiSession, subscribeToSession } from "../api/session";
import { wipe } from "./bytes";
import { chatFor, type ChatClient, type ChatEvent, type ChatState } from "./client";
import { HistoryVault, mergeConversation, type ChatConversation } from "./history";
import { recoveryKeyId } from "./keys";

/**
 * The signed-in account's encrypted conversations for the Chat screen: the history vault read once, then kept up to
 * date from the account's messages collection while Chat is open: at once when the account's live stream says so, and
 * on a timer besides. Each change is written back to the vault, so the
 * account's other devices show the same thing.
 */

export type ChatScreenState =
  | { status: "signed-out" | "loading" | "new" | "access" }
  | { status: "locked" }
  | { status: "error"; message: string }
  | { status: "ready"; conversations: ChatConversation[]; self: string };

const SYNC_EVERY_MS = 15_000;
/** While the account's live stream says when to sync, this is only in case a word of it got lost. */
const SYNC_WHEN_LIVE_MS = 60_000;
const AS = "https://www.w3.org/ns/activitystreams";

type Session = {
  actor: string;
  chat: ChatClient;
  vault: HistoryVault;
  conversations: Map<string, ChatConversation>;
  dirty: Set<string>;
  off: () => void;
};

let state: ChatScreenState = { status: "loading" };
let session: Session | null = null;
let starting: Promise<void> | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let offLive: (() => void) | null = null;
let syncedAt = 0;
let ticking: Promise<void> | null = null;
let tickAgain = false;
let users = 0;
const listeners = new Set<() => void>();

function publish(next: ChatScreenState) {
  state = next;
  for (const l of listeners) l();
}

function snapshot(s: Session): ChatScreenState {
  const conversations = [...s.conversations.values()]
    .filter(c => !c.closed)
    .sort((a, b) => (lastAt(b) > lastAt(a) ? 1 : -1));
  return { status: "ready", conversations, self: s.actor };
}

export function lastAt(c: ChatConversation): string {
  return c.messages[c.messages.length - 1]?.at ?? c.updatedAt;
}

export function unreadCount(c: ChatConversation, self: string): number {
  return c.messages.filter(m => m.sender !== self && (!c.readAt || m.at > c.readAt)).length;
}

function textOf(activity: unknown): string | null {
  const a = activity as { type?: string; object?: { type?: string; content?: unknown; name?: unknown } };
  const object = a?.type === "Create" ? a.object : (activity as { type?: string; content?: unknown });
  if (!object || (object as { type?: string }).type !== "Note") return null;
  const content = (object as { content?: unknown }).content;
  if (typeof content !== "string") return null;
  // Application data is the sender's own words; anything that looks like markup is shown as plain text.
  return content.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "").slice(0, 4000);
}

function now() {
  return new Date().toISOString();
}

function touch(s: Session, c: ChatConversation) {
  s.conversations.set(c.groupId, { ...c, updatedAt: now() });
  s.dirty.add(c.groupId);
}

function membersOf(s: Session, groupId: string): string[] {
  try {
    return [...new Set(s.chat.members(groupId).map(m => m.identity).filter((id): id is string => !!id))];
  } catch {
    return s.conversations.get(groupId)?.members ?? [];
  }
}

function onEvent(s: Session, event: ChatEvent) {
  const existing = s.conversations.get(event.groupId);
  switch (event.type) {
    case "joined":
      touch(s, mergeConversation(existing, {
        groupId: event.groupId,
        conversation: event.conversation,
        startedBy: event.inviter ?? undefined,
        members: membersOf(s, event.groupId),
        messages: [],
        accepted: event.inviter === s.actor,
        updatedAt: now(),
      }));
      break;
    case "message": {
      const text = textOf(event.activity);
      if (text === null || !event.sender) return;
      const base: ChatConversation = existing ?? { groupId: event.groupId, conversation: event.conversation, members: membersOf(s, event.groupId), messages: [], accepted: false, updatedAt: now() };
      touch(s, mergeConversation(base, {
        ...base,
        messages: [{ id: event.id, sender: event.sender, text, at: event.at ?? now() }],
        // A message this account sent from another device means the conversation is its own.
        accepted: base.accepted || event.sender === s.actor,
        updatedAt: now(),
      }));
      break;
    }
    case "members":
      if (existing) touch(s, { ...existing, members: membersOf(s, event.groupId) });
      break;
    case "removed":
      if (existing) touch(s, { ...existing, closed: true });
      break;
  }
}

async function flush(s: Session) {
  const ids = [...s.dirty];
  s.dirty.clear();
  for (const id of ids) {
    const c = s.conversations.get(id);
    if (!c) continue;
    try {
      s.conversations.set(id, await s.vault.write(c));
    } catch {
      s.dirty.add(id);
    }
  }
}

/** One at a time: a change that comes in while a sync runs gets one more after it. */
function tick(): Promise<void> {
  if (ticking) {
    tickAgain = true;
    return ticking;
  }
  ticking = (async () => {
    do {
      tickAgain = false;
      await syncOnce();
    } while (tickAgain);
  })().finally(() => {
    ticking = null;
  });
  return ticking;
}

async function syncOnce() {
  const s = session;
  if (!s) return;
  try {
    const askedAt = Date.now();
    await s.chat.sync();
    syncedAt = askedAt;
    // A conversation another of the account's devices left or declined is gone here too.
    for (const g of s.chat.groupList()) if (s.conversations.get(g.groupId)?.closed) await s.chat.forget(g.groupId);
    await s.chat.addOwnClients();
    await flush(s);
    if (session === s) publish(snapshot(s));
  } catch {
    /* the next tick tries again */
  }
}

async function start(actor: string) {
  const chat = chatFor(actor);
  let status: ChatState;
  try {
    status = await chat.status();
  } catch (error) {
    if (error instanceof MemoryApiRequestError && error.code === "CHAT_ACCESS_REQUIRED") return publish({ status: "access" });
    return publish({ status: "error", message: error instanceof Error ? error.message : t`Chat isn't available right now.` });
  }
  if (status.state === "new") return publish({ status: "new" });
  if (status.state === "locked") return publish({ status: "locked" });
  if (status.state !== "ready") return publish({ status: "error", message: t`Chat isn't available right now.` });
  const vault = new HistoryVault();
  const rk = await chat.recoveryKey();
  try {
    await vault.init(rk, await recoveryKeyId(rk));
  } finally {
    wipe(rk);
  }
  const conversations = new Map<string, ChatConversation>();
  for (const c of await vault.readAll()) conversations.set(c.groupId, mergeConversation(conversations.get(c.groupId), c));
  const s: Session = { actor, chat, vault, conversations, dirty: new Set(), off: () => {} };
  s.off = chat.on(event => onEvent(s, event));
  session = s;
  publish(snapshot(s));
  await tick();
}

function stop() {
  session?.off();
  session = null;
  starting = null;
}

function ensure() {
  const actor = readApiSession()?.user.webId ?? null;
  if (!actor) {
    stop();
    return publish({ status: "signed-out" });
  }
  if (session?.actor === actor || starting) return;
  stop();
  publish({ status: "loading" });
  starting = start(actor).finally(() => {
    starting = null;
  });
}

/** Re-reads after something outside this module changed the device's state (set up or unlocked in Settings). */
export function refreshChat() {
  stop();
  ensure();
}

export function useChatConversations(): ChatScreenState {
  useEffect(() => {
    users++;
    ensure();
    if (!timer) {
      timer = setInterval(() => {
        if (!accountStreamLive() || Date.now() - syncedAt >= SYNC_WHEN_LIVE_MS) void tick();
      }, SYNC_EVERY_MS);
    }
    offLive ??= onAccountChange("chat", () => void tick());
    const offSession = subscribeToSession(() => refreshChat());
    return () => {
      offSession();
      users--;
      if (users <= 0 && timer) {
        clearInterval(timer);
        timer = null;
        offLive?.();
        offLive = null;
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

function need(): Session {
  if (!session) throw new Error(t`Chat isn't ready.`);
  return session;
}

/** The open conversation with exactly these people (and this account), if there is one. */
export function findConversationWith(actors: string[]): string | null {
  const s = session;
  if (!s) return null;
  const wanted = [...new Set([...actors, s.actor])].sort().join("\n");
  for (const c of s.conversations.values()) {
    if (!c.closed && [...new Set(c.members)].sort().join("\n") === wanted) return c.groupId;
  }
  return null;
}

/**
 * The conversation with exactly these people, or a new encrypted one. Called only when the person sends the first
 * message, so opening a link or a profile never starts a conversation by itself.
 */
export async function openConversationWith(actors: string[]): Promise<{ groupId: string } | { unreachable: string[] }> {
  const s = need();
  const existing = findConversationWith(actors);
  if (existing) return { groupId: existing };
  const started = await s.chat.startConversation(actors);
  if ("unreachable" in started) return started;
  touch(s, { groupId: started.groupId, conversation: started.conversation, startedBy: s.actor, members: [...new Set([...actors, s.actor])], messages: [], accepted: true, updatedAt: now() });
  await flush(s);
  publish(snapshot(s));
  return { groupId: started.groupId };
}

export async function sendText(groupId: string, text: string): Promise<void> {
  const s = need();
  const body = text.trim().slice(0, 4000);
  if (!body) return;
  const at = now();
  const id = `urn:uuid:${crypto.randomUUID()}`;
  const activity = {
    "@context": AS,
    type: "Create",
    id: `urn:uuid:${crypto.randomUUID()}`,
    actor: s.actor,
    published: at,
    object: { type: "Note", id, attributedTo: s.actor, content: body, published: at },
  };
  const posted = await s.chat.send(groupId, activity);
  const c = s.conversations.get(groupId);
  if (c) touch(s, mergeConversation(c, { ...c, accepted: true, messages: [{ id: posted ?? id, sender: s.actor, text: body, at }], readAt: at, updatedAt: at }));
  publish(snapshot(s));
  await flush(s);
}

export async function markRead(groupId: string) {
  const s = session;
  const c = s?.conversations.get(groupId);
  if (!s || !c) return;
  const at = lastAt(c);
  if (c.readAt && c.readAt >= at) return;
  touch(s, { ...c, readAt: at });
  publish(snapshot(s));
  await flush(s);
}

export async function acceptRequest(groupId: string) {
  const s = need();
  const c = s.conversations.get(groupId);
  if (!c) return;
  touch(s, { ...c, accepted: true });
  publish(snapshot(s));
  await flush(s);
}

/** Declines a request or leaves a conversation: the others are told, and it is gone from every device. */
export async function leaveConversation(groupId: string) {
  const s = need();
  const c = s.conversations.get(groupId);
  await s.chat.leave(groupId).catch(() => undefined);
  if (c) touch(s, { ...c, closed: true });
  publish(snapshot(s));
  await flush(s);
}

export async function safetyNumber(groupId: string): Promise<string | null> {
  try {
    return await need().chat.safetyNumber(groupId);
  } catch {
    return null;
  }
}
