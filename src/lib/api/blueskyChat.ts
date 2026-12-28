import { t } from "@lingui/core/macro";
import { useEffect, useSyncExternalStore } from "react";
import { apiRequest, MemoryApiRequestError } from "./client";
import { readApiSession, subscribeToSession } from "./session";
import { refreshSignedInUser } from "./auth";
import { shownName } from "../shownName";

/**
 * Bluesky chat (chat.bsky.convo.*) for people on Bluesky only, through Memory and the account's Pod. It isn't
 * encrypted: Bluesky's chat service keeps it, as it does for any Bluesky account. People on the fediverse, and people
 * on both networks, get encrypted Chat instead (lib/e2ee).
 */

export type BlueskyMember = { did: string; handle: string; name: string; avatarUrl?: string; owner?: boolean };
/** A message, or a group's own notice (someone joined, the name changed), which has no sender. */
export type BlueskyMessage = { id: string; text: string; sender: string; at: string; deleted: boolean; notice?: boolean };
export type JoinRule = "anyone" | "followedByOwner";
export type BlueskyJoinLink = { code: string; enabled: boolean; requireApproval: boolean; joinRule: JoinRule };
export type BlueskyGroup = {
  name: string;
  memberCount: number;
  memberLimit: number;
  locked: boolean;
  joinLink: BlueskyJoinLink | null;
  joinRequests: number;
};
export type BlueskyConversation = {
  id: string;
  members: BlueskyMember[];
  last: BlueskyMessage | null;
  unread: number;
  /** Someone wrote first, or added the account to a group, and the account hasn't accepted yet. */
  request: boolean;
  muted: boolean;
  /** A Bluesky group chat (up to 50 people), or null for a chat with one person. */
  group: BlueskyGroup | null;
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

export function memberOf(raw: unknown): BlueskyMember | null {
  const m = raw as Json | null;
  const did = str(m?.did);
  if (!did.startsWith("did:")) return null;
  const handle = str(m?.handle);
  const kind = m?.kind as Json | null;
  return {
    did,
    handle: handle ? `@${handle}` : did,
    name: shownName(str(m?.displayName)) || handle || did,
    avatarUrl: str(m?.avatar) || undefined,
    ...(kind?.role === "owner" ? { owner: true } : {}),
  };
}

function personIn(raw: unknown): string {
  const p = raw as Json | null;
  return shownName(str(p?.displayName)) || (str(p?.handle) ? `@${str(p?.handle)}` : t`Someone`);
}

/** A group's own notice in words: who joined or left, a new name, a changed link. */
function noticeText(data: Json | null): string {
  const kind = str(data?.$type).split("#")[1] ?? "";
  const who = personIn(data?.member);
  switch (kind) {
    case "systemMessageDataAddMember": return t`${personIn(data?.addedBy)} added ${who}`;
    case "systemMessageDataRemoveMember": return t`${personIn(data?.removedBy)} removed ${who}`;
    case "systemMessageDataMemberJoin": return t`${who} joined`;
    case "systemMessageDataMemberLeave": return t`${who} left`;
    case "systemMessageDataEditGroup": return str(data?.newName) ? t`The group is now called ${str(data?.newName)}` : t`The group was renamed`;
    case "systemMessageDataLockConvo": return t`The group was locked`;
    case "systemMessageDataUnlockConvo": return t`The group was unlocked`;
    case "systemMessageDataLockConvoPermanently": return t`The group was closed`;
    case "systemMessageDataCreateJoinLink": return t`An invite link was made`;
    case "systemMessageDataEditJoinLink": return t`The invite link changed`;
    case "systemMessageDataEnableJoinLink": return t`The invite link was turned on`;
    case "systemMessageDataDisableJoinLink": return t`The invite link was turned off`;
    default: return t`The group changed`;
  }
}

export function messageOf(raw: unknown): BlueskyMessage | null {
  const m = raw as Json | null;
  const id = str(m?.id);
  if (!id) return null;
  const type = str(m?.$type);
  if (type.endsWith("#systemMessageView")) return { id, text: noticeText(m?.data as Json | null), sender: "", at: str(m?.sentAt), deleted: false, notice: true };
  const sender = str((m?.sender as Json | null)?.did);
  if (!sender) return null;
  const deleted = type.endsWith("#deletedMessageView");
  return { id, text: deleted ? "" : str(m?.text), sender, at: str(m?.sentAt), deleted };
}

function joinLinkOf(raw: unknown): BlueskyJoinLink | null {
  const l = raw as Json | null;
  const code = str(l?.code);
  if (!code) return null;
  return { code, enabled: l?.enabledStatus === "enabled", requireApproval: l?.requireApproval === true, joinRule: l?.joinRule === "anyone" ? "anyone" : "followedByOwner" };
}

function groupOf(raw: unknown): BlueskyGroup | null {
  const k = raw as Json | null;
  if (!str(k?.$type).endsWith("#groupConvo")) return null;
  const num = (v: unknown) => (typeof v === "number" && v >= 0 ? v : 0);
  return {
    name: str(k?.name) || t`Group chat`,
    memberCount: num(k?.memberCount),
    memberLimit: num(k?.memberLimit) || 50,
    locked: typeof k?.lockStatus === "string" && k.lockStatus !== "unlocked",
    joinLink: joinLinkOf(k?.joinLink),
    joinRequests: num(k?.joinRequestCount),
  };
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
    group: groupOf(c?.kind),
  };
}

function refusal(error: unknown): string {
  if (error instanceof MemoryApiRequestError) {
    const upstream = (error.details as unknown as { upstream?: unknown } | undefined)?.upstream;
    if (error.code === "BSKY_CHAT_REFUSED") return upstream === "MessagesDisabled" || /disabled/i.test(error.message) ? t`They don't take messages on Bluesky.` : error.message;
    return error.message;
  }
  return t`Bluesky chat isn't available right now.`;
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
  const run = async () => {
    // The account's Bluesky identity is often linked after sign-in, so a session without one asks Memory first.
    let self = readApiSession()?.user.atprotoDid ?? null;
    if (!self && readApiSession()) {
      await refreshSignedInUser();
      self = readApiSession()?.user.atprotoDid ?? null;
    }
    if (!self) {
      set({ status: "none" });
      return;
    }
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
    }
  };
  // Cleared only once the run is over, never from inside it before `loading` is assigned.
  const current = run().finally(() => {
    if (loading === current) loading = null;
  });
  loading = current;
  return current;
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
    if (availability.canChat === false) throw new Error(t`They don't take messages from you on Bluesky.`);
    const existing = availability.convo ? conversationOf(availability.convo) : null;
    if (existing) return existing;
    const made = conversationOf((await call<{ convo?: unknown }>("GET", "chat.bsky.convo.getConvoForMembers", { members: [did] })).convo);
    if (!made) throw new Error(t`Bluesky chat isn't available right now.`);
    return made;
  } catch (error) {
    throw error instanceof MemoryApiRequestError ? new Error(refusal(error)) : error;
  }
}

export async function sendBlueskyText(convoId: string, text: string): Promise<BlueskyMessage> {
  const body = text.trim().slice(0, MAX_TEXT);
  if (!body) throw new Error(t`Write something first.`);
  try {
    const sent = messageOf(await call("POST", "chat.bsky.convo.sendMessage", { convoId, message: { text: body } }));
    void refreshBlueskyChat();
    if (!sent) throw new Error(t`Couldn't send. Try again.`);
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

// Bluesky group chats (chat.bsky.group.*): up to 50 people, one owner who manages members, the name and the invite
// link. People choose who may add them (everyone, people they follow, or nobody); Bluesky checks that.

async function guarded<T>(task: () => Promise<T>): Promise<T> {
  try {
    return await task();
  } catch (error) {
    throw error instanceof MemoryApiRequestError ? new Error(groupRefusal(error)) : error;
  }
}

function groupRefusal(error: MemoryApiRequestError): string {
  const upstream = String((error.details as unknown as { upstream?: unknown } | undefined)?.upstream ?? "");
  switch (upstream) {
    case "UserForbidsGroups": return t`Someone you picked doesn't take group invites.`;
    case "NotFollowedBySender": return t`Someone you picked only takes group invites from people they follow.`;
    case "NewAccountCannotCreateGroup": return t`Bluesky doesn't let new accounts start groups yet.`;
    case "MemberLimitReached": return t`The group is full.`;
    case "InsufficientRole": return t`Only the group's owner can do that.`;
    case "ConvoLocked": return t`The group is locked.`;
    case "FollowRequired": return t`This group only takes people its owner follows.`;
    case "LinkDisabled": return t`This invite link is turned off.`;
    case "InvalidCode": return t`This invite link doesn't work.`;
    case "UserKicked": return t`You were removed from this group, so you can't rejoin with the link.`;
    case "BlockedActor": case "BlockedSubject": return t`You can't add someone you've blocked or who has blocked you.`;
    default: return refusal(error);
  }
}

export type BlueskyChatStatus = { canCreateGroups: boolean; groupMemberLimit: number };

export async function blueskyChatStatus(): Promise<BlueskyChatStatus> {
  const r = await call<{ canCreateGroups?: unknown; groupMemberLimit?: unknown }>("GET", "chat.bsky.actor.getStatus");
  return { canCreateGroups: r.canCreateGroups === true, groupMemberLimit: typeof r.groupMemberLimit === "number" ? r.groupMemberLimit : 50 };
}

const GROUP_NAME_MAX = 128;

export async function createBlueskyGroup(name: string, members: string[]): Promise<BlueskyConversation> {
  const title = name.trim().slice(0, GROUP_NAME_MAX);
  if (!title) throw new Error(t`Give the group a name.`);
  const made = await guarded(() => call<{ convo?: unknown }>("POST", "chat.bsky.group.createGroup", { name: title, members }));
  const convo = conversationOf(made.convo);
  if (!convo) throw new Error(t`Bluesky chat isn't available right now.`);
  await refreshBlueskyChat();
  return convo;
}

export async function blueskyGroupMembers(convoId: string): Promise<BlueskyMember[]> {
  const out: BlueskyMember[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 3; page++) {
    const r = await call<{ members?: unknown[]; cursor?: unknown }>("GET", "chat.bsky.convo.getConvoMembers", { convoId, limit: "50", ...(cursor ? { cursor } : {}) });
    for (const raw of r.members ?? []) {
      const m = memberOf(raw);
      if (m) out.push(m);
    }
    cursor = str(r.cursor) || undefined;
    if (!cursor) break;
  }
  return out;
}

const changed = async (raw: { convo?: unknown }) => {
  await refreshBlueskyChat();
  return conversationOf(raw.convo);
};

export const addBlueskyMembers = (convoId: string, members: string[]) =>
  guarded(async () => changed(await call<{ convo?: unknown }>("POST", "chat.bsky.group.addMembers", { convoId, members })));

export const removeBlueskyMember = (convoId: string, member: string) =>
  guarded(async () => changed(await call<{ convo?: unknown }>("POST", "chat.bsky.group.removeMembers", { convoId, members: [member] })));

export const renameBlueskyGroup = (convoId: string, name: string) => {
  const title = name.trim().slice(0, GROUP_NAME_MAX);
  if (!title) return Promise.reject(new Error(t`Give the group a name.`));
  return guarded(async () => changed(await call<{ convo?: unknown }>("POST", "chat.bsky.group.editGroup", { convoId, name: title })));
};

export async function makeBlueskyJoinLink(convoId: string, joinRule: JoinRule, requireApproval: boolean): Promise<BlueskyJoinLink | null> {
  const r = await guarded(() => call<{ joinLink?: unknown }>("POST", "chat.bsky.group.createJoinLink", { convoId, joinRule, requireApproval }));
  void refreshBlueskyChat();
  return joinLinkOf(r.joinLink);
}

export async function editBlueskyJoinLink(convoId: string, change: { joinRule?: JoinRule; requireApproval?: boolean }): Promise<BlueskyJoinLink | null> {
  const r = await guarded(() => call<{ joinLink?: unknown }>("POST", "chat.bsky.group.editJoinLink", { convoId, ...change }));
  void refreshBlueskyChat();
  return joinLinkOf(r.joinLink);
}

export async function setBlueskyJoinLinkOn(convoId: string, on: boolean): Promise<void> {
  await guarded(() => call("POST", on ? "chat.bsky.group.enableJoinLink" : "chat.bsky.group.disableJoinLink", { convoId }));
  await refreshBlueskyChat();
}

export type BlueskyJoinRequest = { member: BlueskyMember; at: string };

export async function blueskyJoinRequests(convoId: string): Promise<BlueskyJoinRequest[]> {
  const r = await call<{ requests?: unknown[] }>("GET", "chat.bsky.group.listJoinRequests", { convoId, limit: "50" });
  const out: BlueskyJoinRequest[] = [];
  for (const raw of r.requests ?? []) {
    const q = raw as Json | null;
    const member = memberOf(q?.requestedBy);
    if (member) out.push({ member, at: str(q?.requestedAt) });
  }
  void call("POST", "chat.bsky.group.updateJoinRequestsRead", { convoId }).catch(() => undefined);
  return out;
}

export async function answerBlueskyJoinRequest(convoId: string, member: string, approve: boolean): Promise<void> {
  await guarded(() => call("POST", approve ? "chat.bsky.group.approveJoinRequest" : "chat.bsky.group.rejectJoinRequest", { convoId, member }));
  await refreshBlueskyChat();
}

export type BlueskyJoinPreview =
  | { status: "ok"; code: string; convoId: string; name: string; owner: BlueskyMember | null; memberCount: number; memberLimit: number; requireApproval: boolean; joinRule: JoinRule; member: boolean; requested: boolean }
  | { status: "off" | "invalid"; code: string };

/** What an invite link opens: the group's name, owner and size, before joining. */
export async function blueskyJoinPreview(code: string): Promise<BlueskyJoinPreview> {
  const r = await call<{ joinLinkPreviews?: unknown[] }>("GET", "chat.bsky.group.getJoinLinkPreviews", { codes: [code] });
  const p = (r.joinLinkPreviews ?? [])[0] as Json | undefined;
  const type = str(p?.$type);
  if (type.endsWith("#joinLinkPreviewView")) {
    return {
      status: "ok",
      code,
      convoId: str(p?.convoId),
      name: str(p?.name) || t`Group chat`,
      owner: memberOf(p?.owner),
      memberCount: typeof p?.memberCount === "number" ? p.memberCount : 0,
      memberLimit: typeof p?.memberLimit === "number" ? p.memberLimit : 50,
      requireApproval: p?.requireApproval === true,
      joinRule: p?.joinRule === "anyone" ? "anyone" : "followedByOwner",
      member: !!p?.convo,
      requested: !!str((p?.viewer as Json | null)?.requestedAt),
    };
  }
  return { status: type.endsWith("#disabledJoinLinkPreviewView") ? "off" : "invalid", code };
}

/** Joins by invite link, or asks the owner when the link needs approval. */
export async function joinBlueskyGroup(code: string): Promise<{ joined: boolean; convoId: string | null }> {
  const r = await guarded(() => call<{ status?: unknown; convo?: unknown }>("POST", "chat.bsky.group.requestJoin", { code }));
  await refreshBlueskyChat();
  return { joined: r.status === "joined", convoId: conversationOf(r.convo)?.id ?? null };
}
