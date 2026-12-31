import { openReport } from "../../lib/report";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { Router } from "framework7/types";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { fetchAccount, type AccountProfile } from "../../lib/api/accounts";
import { searchPeople, type ExplorePerson } from "../../lib/api/explore";
import { withOriginals } from "../../lib/api/bridged";
import { useSignedInUserId } from "../../lib/api/session";
import {
  acceptRequest,
  findConversationWith,
  lastAt,
  leaveConversation,
  markRead,
  openConversationWith,
  safetyNumber,
  sendText,
  unreadCount,
  useChatConversations,
} from "../../lib/e2ee/conversations";
import type { ChatConversation } from "../../lib/e2ee/history";
import {
  acceptBlueskyRequest,
  blueskyChatStatus,
  blueskyConversationWith,
  blueskyGroupMembers,
  createBlueskyGroup,
  blueskyMessages,
  BLUESKY_MAX_TEXT,
  leaveBlueskyConversation,
  markBlueskyRead,
  refreshBlueskyChat,
  sendBlueskyText,
  useBlueskyChat,
  type BlueskyConversation,
  type BlueskyMember,
  type BlueskyMessage,
} from "../../lib/api/blueskyChat";
import { setChatUnread } from "../../lib/chatUnread";
import { go } from "../../lib/nav";
import { bottomBar } from "../../lib/bottomBar";
import SampleChat, { MessageHeader } from "./SampleChat";
import { BlueskyGroupInfo, JoinWithCode } from "./BlueskyGroup";
import { formatLocale } from "../../lib/i18n/format";

/**
 * Chat, from Paper's design, with the account's real encrypted conversations (MLS in ActivityPub, through the
 * account's Pod), and Bluesky chat for people on Bluesky only, which isn't encrypted and says so. Signed out, the
 * screen keeps its design samples.
 */

const isDid = (id: string) => id.startsWith("did:");

type Person = { name: string; handle: string; avatarUrl?: string; following: boolean };
const people = new Map<string, Person | Promise<Person | null> | null>();

function usePeople(ids: string[]): Map<string, Person> {
  const [, setVersion] = useState(0);
  const key = [...new Set(ids)].sort().join("\n");
  useEffect(() => {
    let live = true;
    for (const id of key ? key.split("\n") : []) {
      if (people.has(id)) continue;
      const loading = fetchAccount(id)
        .then((p: AccountProfile): Person => ({ name: p.name || p.handle, handle: p.handle, avatarUrl: p.avatarUrl ?? undefined, following: p.following }))
        .catch(() => null)
        .then(p => {
          people.set(id, p);
          if (live) setVersion(v => v + 1);
          return p;
        });
      people.set(id, loading);
    }
    return () => {
      live = false;
    };
  }, [key]);
  const out = new Map<string, Person>();
  for (const id of ids) {
    const p = people.get(id);
    if (p && !(p instanceof Promise)) out.set(id, p);
  }
  return out;
}

function fallbackName(actor: string) {
  try {
    const url = new URL(actor);
    const last = url.pathname.split("/").filter(Boolean).pop();
    // Bridgy Fed's addresses of Bluesky accounts end in a DID, which is nobody's username.
    return last && !last.startsWith("did:") ? `@${last}@${url.hostname}` : url.hostname;
  } catch {
    return actor;
  }
}

function when(iso: string) {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const diff = Date.now() - at;
  if (diff < 60_000) return t`now`;
  if (diff < 3_600_000) return t({ message: `${Math.floor(diff / 60_000)}m`, comment: "Minutes ago, very short: 9m" });
  if (diff < 86_400_000) return t({ message: `${Math.floor(diff / 3_600_000)}h`, comment: "Hours ago, very short: 3h" });
  return new Date(at).toLocaleDateString(formatLocale(), { weekday: "short" });
}

export default function MessagesPage({ f7route }: { f7route?: Router.Route }) {
  const signedIn = useSignedInUserId() !== null;
  if (!signedIn) return <SampleChat />;
  return <LiveChat startWith={typeof f7route?.query?.with === "string" ? f7route.query.with : null} />;
}

function Notice({ title, body, action, onAction }: { title: string; body: string; action?: string; onAction?: () => void }) {
  return (
    <Screen ownHeader>
      <header className="flex items-center justify-between px-5 pb-3 pt-[calc(env(safe-area-inset-top)+10px)]"><h1 className="font-serif text-[30px] font-semibold tracking-[-0.02em]"><Trans>Chat.</Trans></h1></header>
      <section className="mx-4 rounded-[14px] border border-rule bg-surface p-4">
        <div className="flex items-start gap-3"><span className="grid h-[40px] w-[40px] shrink-0 place-items-center rounded-full bg-chip text-accent"><Icon name="lock-key" size={17} /></span><span className="min-w-0 flex-1"><span className="block font-serif text-[18px] font-semibold leading-tight">{title}</span><span className="mt-1 block text-[13px] leading-[1.5] text-ink2">{body}</span></span></div>
        {action && <button type="button" onClick={onAction} className="mt-4 min-h-[38px] rounded-full bg-accent px-4 text-[13px] font-semibold text-white">{action}</button>}
      </section>
    </Screen>
  );
}

function LiveChat({ startWith }: { startWith: string | null }) {
  const state = useChatConversations();
  const bluesky = useBlueskyChat();
  const bskyConversations = bluesky.status === "ready" ? bluesky.conversations : [];
  const bskySelf = bluesky.status === "ready" ? bluesky.self : "";
  /** The Bluesky conversation open, or the person a new one is for (it's made when the first message is sent). */
  const [bskyOpen, setBskyOpen] = useState<string | null>(null);
  const [bskyDraft, setBskyDraft] = useState<string | null>(null);
  const [bskyDraftName, setBskyDraftName] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const conversations = state.status === "ready" ? state.conversations : [];
  const self = state.status === "ready" ? state.self : "";
  const others = (c: ChatConversation) => c.members.filter(m => m !== self);
  const known = usePeople([
    ...conversations.flatMap(c => [...others(c), ...(c.startedBy ? [c.startedBy] : [])]),
    // The Bluesky person a profile's Message opened, for the new chat's title.
    ...(startWith && isDid(startWith) ? [startWith] : []),
  ]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showRequests, setShowRequests] = useState(false);
  const [newMessage, setNewMessage] = useState(false);
  const [search, setSearch] = useState("");
  /** People picked for a conversation that doesn't exist yet; it starts when the first message is sent. */
  const [pickedDraft, setDraftWith] = useState<string[] | null>(null);
  /** Opened from someone's profile (Message): their conversation, or a draft. Back leaves it for the inbox. */
  const [linkDone, setLinkDone] = useState(false);

  const isRequest = (c: ChatConversation) =>
    !c.accepted && c.startedBy !== self && !(c.startedBy && known.get(c.startedBy)?.following);
  const inbox = conversations.filter(c => !isRequest(c));
  const requests = conversations.filter(isRequest);
  const bskyOthers = (c: BlueskyConversation) => c.members.filter(m => m.did !== bskySelf);
  const bskyTitle = (c: BlueskyConversation) => c.group?.name ?? (bskyOthers(c).map(m => m.name).join(", ") || t`Only you`);
  const bskyInbox = bskyConversations.filter(c => !c.request);
  const bskyRequests = bskyConversations.filter(c => c.request);
  // Requests and muted chats don't count: neither should call the person over.
  const unreadTotal = inbox.reduce((sum, c) => sum + unreadCount(c, self), 0) + bskyInbox.reduce((sum, c) => sum + (c.muted ? 0 : c.unread), 0);
  const account = useSignedInUserId();
  useEffect(() => setChatUnread(account, unreadTotal), [account, unreadTotal]);
  const titleOf = (c: ChatConversation) => {
    const names = others(c).map(id => known.get(id)?.name ?? fallbackName(id));
    return names.length ? names.join(", ") : t`Only you`;
  };
  const visible = useMemo(
    () => inbox.filter(c => `${titleOf(c)} ${c.messages[c.messages.length - 1]?.text ?? ""}`.toLowerCase().includes(search.toLowerCase())),
    // titleOf reads `known`, which is in the deps through inbox's names.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inbox, search, known],
  );

  const term = search.toLowerCase();
  type Row = { kind: "mls"; c: ChatConversation; at: number } | { kind: "bsky"; c: BlueskyConversation; at: number };
  const rows: Row[] = [
    ...visible.map((c): Row => ({ kind: "mls", c, at: Date.parse(lastAt(c)) || 0 })),
    ...bskyInbox
      .filter(c => `${bskyTitle(c)} ${c.last?.text ?? ""}`.toLowerCase().includes(term))
      .map((c): Row => ({ kind: "bsky", c, at: Date.parse(c.last?.at ?? "") || 0 })),
  ].sort((a, b) => b.at - a.at);

  const fromLink = state.status === "ready" && startWith && !linkDone ? startWith : null;
  const bskyLink = fromLink && isDid(fromLink) && bluesky.status !== "loading" ? fromLink : null;
  const mlsLink = fromLink && !isDid(fromLink) ? fromLink : null;
  const linked = mlsLink ? findConversationWith([mlsLink]) : null;
  const openId = selectedId ?? linked;
  const draftWith = pickedDraft ?? (mlsLink && !linked ? [mlsLink] : null);
  const directWith = (did: string) => bskyConversations.find(c => !c.group && bskyOthers(c).length === 1 && bskyOthers(c)[0]!.did === did);
  const bskyLinked = bskyLink ? directWith(bskyLink) : undefined;
  const bskyOpenId = bskyOpen ?? bskyLinked?.id ?? null;
  const bskyDraftWith = bskyDraft ?? (bskyLink && !bskyLinked ? bskyLink : null);
  const leaveLink = () => setLinkDone(true);

  if (state.status === "loading") return <Notice title={t`Opening your chats`} body={t`One moment.`} />;
  if (state.status === "new")
    return <Notice title={t`Turn on encrypted Chat`} body={t`Messages are encrypted on your devices, and only the people in each conversation can read them. Your Pod and its host store them but can't read them.`} action={t`Set up`} onAction={() => go("/settings/")} />;
  if (state.status === "locked")
    return <Notice title={t`Unlock your chats on this device`} body={t`Encrypted Chat is on for your account. Unlock this device with your recovery passkey or recovery phrase in Settings, under Chat encryption.`} action={t`Open Settings`} onAction={() => go("/settings/")} />;
  if (state.status === "access")
    return <Notice title={t`Allow Chat for Memory on your Pod`} body={t`Open your Pod's Settings, go to Apps, and turn on Chat for Memory. Memory only passes encrypted messages along and never sees what they say.`} />;
  if (state.status === "error") return <Notice title={t`Chat isn't available right now`} body={state.message} />;

  const bskySelected = bskyConversations.find(c => c.id === bskyOpenId);
  if (joining)
    return <JoinWithCode onCancel={() => setJoining(false)} onJoined={convoId => { setJoining(false); if (convoId) setBskyOpen(convoId); }} />;
  if (bskySelected)
    return <BlueskyConversationView conversation={bskySelected} self={bskySelf} title={bskyTitle(bskySelected)} onBack={() => { setBskyOpen(null); leaveLink(); }} />;
  if (bskyDraftWith)
    return (
      <BlueskyConversationView
        conversation={{ id: "", members: [], last: null, unread: 0, request: false, muted: false, group: null }}
        self={bskySelf}
        title={bskyDraftName ?? known.get(bskyDraftWith)?.name ?? t`New Bluesky chat`}
        onBack={() => { setBskyDraft(null); setBskyDraftName(null); leaveLink(); }}
        onFirstSend={async text => {
          const convo = await blueskyConversationWith(bskyDraftWith);
          await sendBlueskyText(convo.id, text);
          // The list has the new chat before it opens, so the screen doesn't flash back to the inbox.
          await refreshBlueskyChat();
          setBskyDraft(null);
          setBskyDraftName(null);
          leaveLink();
          setBskyOpen(convo.id);
        }}
      />
    );
  const selected = conversations.find(c => c.groupId === openId);
  if (selected) return <ConversationView conversation={selected} self={self} title={titleOf(selected)} known={known} request={isRequest(selected)} onBack={() => { setSelectedId(null); leaveLink(); }} />;
  if (draftWith) {
    const draft: ChatConversation = { groupId: "", members: [...draftWith, self], messages: [], accepted: true, updatedAt: "" };
    return (
      <ConversationView
        conversation={draft}
        self={self}
        title={titleOf(draft)}
        known={known}
        request={false}
        onBack={() => { setDraftWith(null); leaveLink(); }}
        onFirstSend={async text => {
          const result = await openConversationWith(draftWith);
          if (!("groupId" in result)) {
            const names = result.unreachable.map(id => known.get(id)?.name ?? fallbackName(id));
            throw new Error(t`${names.join(", ")} can't receive encrypted messages yet: their server doesn't publish encryption keys.`);
          }
          await sendText(result.groupId, text);
          setDraftWith(null);
          leaveLink();
          setSelectedId(result.groupId);
        }}
      />
    );
  }

  if (showRequests)
    return (
      <Screen ownHeader>
        <MessageHeader title={t`Message requests`} onBack={() => setShowRequests(false)} />
        <div className="px-5 py-4"><h2 className="font-serif text-xl font-semibold"><Trans>Requests</Trans></h2><p className="mt-1 text-sm text-ink2"><Trans>Messages from people you don't follow. They won't know you've seen a request until you accept.</Trans></p></div>
        <div className="flex flex-col gap-px border-y border-rule bg-rule">
          {requests.map(c => {
            const from = c.startedBy ?? others(c)[0] ?? "";
            const person = known.get(from);
            const first = c.messages.find(m => m.sender !== self);
            return (
              <article key={c.groupId} className="bg-surface px-5 py-4">
                <div className="flex items-center gap-3"><Avatar name={person?.name ?? fallbackName(from)} src={person?.avatarUrl} size={42} /><div className="min-w-0"><div className="truncate font-semibold">{person?.name ?? fallbackName(from)}</div>{person && <div className="truncate font-mono text-[11px] text-ink2">{person.handle}</div>}</div></div>
                <p className="mt-3 text-sm leading-relaxed">{first?.text ?? t`Wants to start an encrypted conversation.`}</p>
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => void acceptRequest(c.groupId).then(() => setSelectedId(c.groupId))} className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-bg">Accept</button>
                  <button type="button" onClick={() => void leaveConversation(c.groupId)} className="rounded-full border border-rule px-4 py-2 text-xs font-semibold"><Trans>Decline</Trans></button>
                </div>
              </article>
            );
          })}
          {bskyRequests.map(c => {
            // A group invite shows its owner; a direct request, the person who wrote.
            const from = c.members.find(m => m.owner && m.did !== bskySelf) ?? bskyOthers(c)[0];
            return (
              <article key={`bsky:${c.id}`} className="bg-surface px-5 py-4">
                <div className="flex items-center gap-3"><Avatar name={from?.name ?? "Bluesky"} src={from?.avatarUrl} size={42} /><div className="min-w-0"><div className="truncate font-semibold">{from?.name ?? t`Someone on Bluesky`}</div><div className="truncate font-mono text-[11px] text-ink2"><Trans>{from?.handle} · Bluesky, not encrypted</Trans></div></div></div>
                <p className="mt-3 text-sm leading-relaxed">{c.group ? t`Added you to ${c.group.name}, a Bluesky group of ${c.group.memberCount}.` : c.last?.text || t`Wants to start a Bluesky chat.`}</p>
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => void acceptBlueskyRequest(c.id).then(() => setBskyOpen(c.id))} className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-bg">Accept</button>
                  <button type="button" onClick={() => void leaveBlueskyConversation(c.id)} className="rounded-full border border-rule px-4 py-2 text-xs font-semibold"><Trans>Decline</Trans></button>
                </div>
              </article>
            );
          })}
          {!requests.length && !bskyRequests.length && <p className="bg-surface px-5 py-8 text-center text-sm text-ink2"><Trans>No requests.</Trans></p>}
        </div>
      </Screen>
    );

  if (newMessage)
    return (
      <NewMessage
        onCancel={() => setNewMessage(false)}
        onJoin={() => { setNewMessage(false); setJoining(true); }}
        onStartGroup={async (name, dids) => {
          const convo = await createBlueskyGroup(name, dids);
          setNewMessage(false);
          setBskyOpen(convo.id);
        }}
        onStart={(actors, label) => {
          setNewMessage(false);
          const did = actors.find(isDid);
          if (did) {
            const existing = directWith(did);
            if (existing) setBskyOpen(existing.id);
            else {
              setBskyDraftName(label);
              setBskyDraft(did);
            }
            return;
          }
          const existing = findConversationWith(actors);
          if (existing) setSelectedId(existing);
          else setDraftWith(actors);
        }}
      />
    );

  return (
    <Screen ownHeader>
      <header className="flex items-center justify-between px-5 pb-3 pt-[calc(env(safe-area-inset-top)+10px)]"><h1 className="font-serif text-[30px] font-semibold tracking-[-0.02em]"><Trans>Chat.</Trans></h1><button type="button" onClick={() => setNewMessage(true)} aria-label={t`New message`} className="grid h-10 w-10 place-items-center rounded-full bg-chip"><Icon name="pencil-simple-line" size={18} /></button></header>
      <div className="px-4 pb-4 pt-1"><label className="flex h-10 items-center gap-2 rounded-xl bg-chip px-2.5 text-ink2"><Icon name="magnifying-glass" size={17} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder={t`Search messages`} className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2" />{search && <button type="button" onClick={() => setSearch("")} aria-label={t`Clear search`} className="grid h-8 w-8 place-items-center"><Icon name="x" size={17} /></button>}</label></div>
      <button type="button" onClick={() => setShowRequests(true)} className="mx-4 mb-3 flex min-h-[68px] w-[calc(100%-2rem)] items-center gap-3 rounded-[14px] border border-rule bg-surface px-3.5 text-left"><span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-chip text-accent"><Icon name="user-plus" size={16} /></span><span className="flex-1 text-[15px] font-semibold"><Trans>Message requests</Trans></span><span className="font-mono text-[11px] tracking-[0.036em] text-ink2"><Trans>{requests.length + bskyRequests.length} waiting</Trans></span><Icon name="caret-right" size={16} className="text-ink2" /></button>
      <div className="mx-4 overflow-hidden rounded-[14px] border border-rule bg-surface">
        {rows.map(row => row.kind === "bsky" ? (
          <BlueskyRow key={`bsky:${row.c.id}`} c={row.c} title={bskyTitle(row.c)} self={bskySelf} avatar={bskyOthers(row.c).length === 1 ? bskyOthers(row.c)[0]!.avatarUrl : undefined} onOpen={() => setBskyOpen(row.c.id)} />
        ) : (() => {
          const c = row.c;
          const unread = unreadCount(c, self);
          const last = c.messages[c.messages.length - 1];
          const lead = others(c)[0];
          const person = lead ? known.get(lead) : undefined;
          return (
            <div key={c.groupId} role="button" tabIndex={0} aria-label={t`Open conversation with ${titleOf(c)}`} onClick={() => setSelectedId(c.groupId)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") setSelectedId(c.groupId); }} className="flex min-h-[68px] w-full cursor-pointer items-center gap-3 border-b border-hair px-3.5 py-2.5">
              <span className="relative shrink-0"><Avatar name={titleOf(c)} src={others(c).length === 1 ? person?.avatarUrl : undefined} size={46} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2"><span className="truncate font-serif text-[16px] font-semibold tracking-[-0.01em]">{titleOf(c)}</span><time className="ml-auto shrink-0 font-mono text-[10.5px] text-ink2">{when(lastAt(c))}</time></span>
                <span className="mt-0.5 flex items-center gap-2"><span className={`truncate text-[13px] ${unread ? "font-semibold text-ink" : "text-ink2"}`}>{last ? `${last.sender === self ? t`You: ` : ""}${last.text}` : t`No messages yet`}</span>{unread > 0 && <span className="ml-auto grid h-[19px] min-w-[19px] shrink-0 place-items-center rounded-full bg-accent px-1.5 font-mono text-[10px] font-semibold text-white">{unread}</span>}</span>
              </span>
            </div>
          );
        })())}
        {!rows.length && <p className="px-5 py-8 text-center text-sm text-ink2">{search ? t`No messages match that search.` : t`No conversations yet. Start one with the pencil above.`}</p>}
      </div>
      <div className="flex items-center justify-center gap-1.5 px-5 pb-10 pt-[22px] text-[13px] text-ink2"><Icon name="lock-key" size={13} /><Trans>End-to-end encrypted</Trans>{bskyInbox.length > 0 && t` · except Bluesky chats`}</div>
    </Screen>
  );
}

function ConversationView({ conversation, self, title, known, request, onBack, onFirstSend }: { conversation: ChatConversation; self: string; title: string; known: Map<string, Person>; request: boolean; onBack: () => void; onFirstSend?: (text: string) => Promise<void> }) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [safety, setSafety] = useState<string | null>(null);
  const group = conversation.members.filter(m => m !== self).length > 1;
  const bottom = useRef<HTMLDivElement>(null);
  const count = conversation.messages.length;

  useEffect(() => {
    if (!request && conversation.groupId) void markRead(conversation.groupId);
    bottom.current?.scrollIntoView({ block: "end" });
  }, [conversation.groupId, count, request]);

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    try {
      if (onFirstSend) await onFirstSend(text);
      else await sendText(conversation.groupId, text);
      setDraft("");
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t`Couldn't send. Try again.`);
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen ownHeader>
      <MessageHeader title={title} onBack={onBack} onReport={() => openReport({
        what: "account",
        encrypted: true,
        about: group ? "Private messages in a group chat" : "Private messages",
        people: conversation.members.filter((m) => m !== self).map((m) => ({ name: known.get(m)?.name ?? fallbackName(m), handle: known.get(m)?.handle, ids: [m] })),
      })} />
      <div className="flex min-h-[55vh] flex-col gap-3 px-4 py-5">
        {conversation.messages.length ? conversation.messages.map(m => {
          const mine = m.sender === self;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[82%] rounded-[20px] px-4 py-2.5 ${mine ? "rounded-br-md bg-accent text-white" : "rounded-bl-md bg-chip text-ink"}`}>
                {group && !mine && <p className="mb-0.5 text-[11px] font-semibold text-ink2">{known.get(m.sender)?.name ?? fallbackName(m.sender)}</p>}
                <p className="whitespace-pre-wrap text-[14px] leading-relaxed">{m.text}</p>
                <time className={`mt-1 block text-right font-mono text-[9px] ${mine ? "text-white/70" : "text-ink2"}`}>{when(m.at)}</time>
              </div>
            </div>
          );
        }) : <p className="m-auto text-center text-sm text-ink2"><Trans>Messages here are end-to-end encrypted. Say hello.</Trans></p>}
        <div ref={bottom} />
      </div>
      {request && (
        <div className="mx-4 mb-3 rounded-[14px] border border-rule bg-surface p-3.5 text-[13px]">
          <p className="text-ink2"><Trans>This is a message request. They won't know you've seen it until you accept.</Trans></p>
          <div className="mt-3 flex gap-2"><button type="button" onClick={() => void acceptRequest(conversation.groupId)} className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-bg">Accept</button><button type="button" onClick={() => void leaveConversation(conversation.groupId).then(onBack)} className="rounded-full border border-rule px-4 py-2 text-xs font-semibold"><Trans>Decline</Trans></button></div>
        </div>
      )}
      {error && <p role="alert" className="mx-4 mb-2 text-[12.5px] text-danger">{error}</p>}
      {!request && (
        <form onSubmit={e => void send(e)} ref={bottomBar} className="sticky bottom-0 flex items-center gap-2 border-t border-rule bg-surface px-3 py-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
          <input value={draft} onChange={e => setDraft(e.target.value)} placeholder={t`Message`} maxLength={4000} className="h-10 min-w-0 flex-1 rounded-full bg-chip px-4 text-[16px] outline-none" />
          <button type="submit" disabled={!draft.trim() || sending} aria-label={t`Send`} className="grid h-10 w-10 place-items-center rounded-full bg-accent text-white disabled:opacity-50"><Icon name="arrow-up" size={17} /></button>
        </form>
      )}
      <div className="px-5 pb-8 pt-3 text-center">
        {conversation.groupId && <button type="button" onClick={() => void safetyNumber(conversation.groupId).then(setSafety)} className="inline-flex items-center gap-1.5 text-[12px] text-ink2"><Icon name="lock-key" size={12} /><Trans>End-to-end encrypted · Safety number</Trans></button>}
        {safety && <p className="mt-2 font-mono text-[13px] tracking-wide text-ink">{safety}</p>}
        {safety && <p className="mt-1 text-[11px] text-ink2"><Trans>Compare this with the people in this chat. If it matches on every phone, nobody has swapped keys.</Trans></p>}
      </div>
    </Screen>
  );
}


function NewMessage({ onCancel, onStart, onStartGroup, onJoin }: { onCancel: () => void; onStart: (actors: string[], label: string) => void; onStartGroup: (name: string, dids: string[]) => Promise<void>; onJoin: () => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ExplorePerson[]>([]);
  const [picked, setPicked] = useState<ExplorePerson[]>([]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const controller = new AbortController();
    const t = setTimeout(() => {
      searchPeople(term, controller.signal)
        .then(r => withOriginals(r.people.filter(p => !!p.actorUri || !!p.did), controller.signal))
        .then(people => { if (!controller.signal.aborted) setResults(people); })
        .catch(() => undefined);
    }, 250);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [q]);

  // Someone with a fediverse address gets encrypted Chat (people on both networks too); someone on Bluesky only gets
  // Bluesky chat. A Bluesky chat can be with several people (a Bluesky group, up to 50), but it isn't encrypted, so
  // it never mixes with encrypted Chat.
  const target = (p: ExplorePerson) => p.actorUri ?? p.did!;
  const bskyOnly = (p: ExplorePerson) => !p.actorUri && !!p.did;
  const [note, setNote] = useState<string | null>(null);
  const [groupName, setGroupName] = useState("");
  const [starting, setStarting] = useState(false);
  const [limit, setLimit] = useState<{ canCreateGroups: boolean; groupMemberLimit: number } | null>(null);
  const bskyGroup = picked.length > 1 && picked.every(bskyOnly);
  useEffect(() => {
    if (!bskyGroup || limit) return;
    void blueskyChatStatus().then(setLimit).catch(() => setLimit({ canCreateGroups: true, groupMemberLimit: 50 }));
  }, [bskyGroup, limit]);
  const toggle = (p: ExplorePerson) => {
    setNote(null);
    setPicked(cur => {
      if (cur.some(x => x.id === p.id)) return cur.filter(x => x.id !== p.id);
      if (cur.length && bskyOnly(p) !== bskyOnly(cur[0]!)) {
        setNote(t`People on Bluesky only and people on the fediverse can't share one chat: Bluesky chats aren't encrypted. Start a separate chat for each.`);
        return cur;
      }
      return [...cur, p].slice(0, bskyOnly(p) ? (limit?.groupMemberLimit ?? 50) - 1 : 49);
    });
  };
  const start = async () => {
    if (!bskyGroup) {
      onStart(picked.map(target), picked.map(p => p.name || p.handle || "").filter(Boolean).join(", "));
      return;
    }
    setStarting(true);
    setNote(null);
    try {
      await onStartGroup(groupName, picked.map(p => p.did!));
    } catch (e) {
      setNote(e instanceof Error && e.message ? e.message : t`Couldn't start the group. Try again.`);
    } finally {
      setStarting(false);
    }
  };

  return (
    <Screen ownHeader>
      <MessageHeader title={t`New message`} onBack={onCancel} />
      <div className="px-4 pb-3 pt-3"><label className="flex h-10 items-center gap-2 rounded-xl bg-chip px-2.5 text-ink2"><Icon name="magnifying-glass" size={17} /><input value={q} onChange={e => setQ(e.target.value)} placeholder={t`Search people`} className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2" /></label></div>
      {!picked.length && <button type="button" onClick={onJoin} className="mx-4 mb-3 flex items-center gap-2 text-[13px] font-semibold text-accent"><Icon name="users-three" size={15} /><Trans>Join a Bluesky group with an invite code</Trans></button>}
      {picked.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
          {picked.map(p => <button key={p.id} type="button" onClick={() => toggle(p)} className="flex items-center gap-1.5 rounded-full bg-chip px-3 py-1.5 text-[12.5px]">{p.name || p.handle}<Icon name="x" size={12} /></button>)}
          <button type="button" disabled={starting || (bskyGroup && (!groupName.trim() || limit?.canCreateGroups === false))} onClick={() => void start()} className="ml-auto rounded-full bg-accent px-4 py-2 text-[12.5px] font-semibold text-white disabled:opacity-50">{bskyGroup ? t`Start Bluesky group` : picked.length > 1 ? t`Start group chat` : picked.some(bskyOnly) ? t`Start Bluesky chat` : t`Start chat`}</button>
        </div>
      )}
      {bskyGroup && (
        <div className="px-4 pb-3">
          <input value={groupName} onChange={e => setGroupName(e.target.value)} placeholder={t`Name the group`} maxLength={128} className="h-10 w-full rounded-xl bg-chip px-3 text-[16px] outline-none" />
          <p className="mt-1.5 text-[12px] leading-[1.45] text-ink2">{limit?.canCreateGroups === false ? t`Bluesky doesn't let this account start groups yet.` : t`A Bluesky group isn't end-to-end encrypted. Everyone you add gets a request, and each person's own setting decides who may add them.`}</p>
        </div>
      )}
      {note && <p className="px-4 pb-3 text-[12.5px] text-ink2">{note}</p>}
      <div className="bg-surface">
        {q.trim().length >= 2 && results.map(p => {
          const on = picked.some(x => x.id === p.id);
          return (
            <button type="button" key={p.id} aria-pressed={on} onClick={() => toggle(p)} className="flex w-full items-center gap-3 border-b border-hair px-5 py-3 text-left">
              <Avatar name={p.name ?? p.handle ?? ""} src={p.avatarUrl ?? undefined} size={42} />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.name ?? p.handle}</span>{p.handle && <span className="block truncate font-mono text-[11px] text-ink2">{p.handle}{bskyOnly(p) ? t` · Bluesky, not encrypted` : ""}</span>}</span>
              <Icon name={on ? "check-circle" : "circle"} filled={on} size={18} className={on ? "text-accent" : "text-ink2"} />
            </button>
          );
        })}
        {q.trim().length >= 2 && !results.length && <p className="px-5 py-8 text-center text-sm text-ink2"><Trans>No people found.</Trans></p>}
      </div>
    </Screen>
  );
}

function BlueskyRow({ c, title, self, avatar, onOpen }: { c: BlueskyConversation; title: string; self: string; avatar?: string; onOpen: () => void }) {
  const last = c.last;
  return (
    <div role="button" tabIndex={0} aria-label={t`Open Bluesky chat with ${title}`} onClick={onOpen} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") onOpen(); }} className="flex min-h-[68px] w-full cursor-pointer items-center gap-3 border-b border-hair px-3.5 py-2.5">
      <span className="relative shrink-0"><Avatar name={title} src={avatar} size={46} /></span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2"><span className="truncate font-serif text-[16px] font-semibold tracking-[-0.01em]">{title}</span><span className="shrink-0 rounded-full bg-chip px-1.5 py-px font-mono text-[9.5px] text-ink2">{c.group ? t`Bluesky group · not encrypted` : t`Bluesky · not encrypted`}</span><time className="ml-auto shrink-0 font-mono text-[10.5px] text-ink2">{when(last?.at ?? "")}</time></span>
        <span className="mt-0.5 flex items-center gap-2"><span className={`truncate text-[13px] ${c.unread ? "font-semibold text-ink" : "text-ink2"}`}>{last ? `${last.sender === self ? t`You: ` : ""}${last.deleted ? t`Message deleted` : last.text}` : c.group ? t`${c.group.memberCount} people` : t`No messages yet`}</span>{c.unread > 0 && <span className="ml-auto grid h-[19px] min-w-[19px] shrink-0 place-items-center rounded-full bg-accent px-1.5 font-mono text-[10px] font-semibold text-white">{c.unread}</span>}</span>
      </span>
    </div>
  );
}

const OPEN_EVERY_MS = 5_000;

function BlueskyConversationView({ conversation, self, title, onBack, onFirstSend }: { conversation: BlueskyConversation; self: string; title: string; onBack: () => void; onFirstSend?: (text: string) => Promise<void> }) {
  const [info, setInfo] = useState(false);
  const [members, setMembers] = useState<Map<string, BlueskyMember>>(() => new Map(conversation.members.map(m => [m.did, m])));
  const group = conversation.group;
  useEffect(() => {
    if (!group || !conversation.id) return;
    let live = true;
    void blueskyGroupMembers(conversation.id)
      .then(list => live && list.length && setMembers(new Map(list.map(m => [m.did, m]))))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [conversation.id, group, group?.memberCount]);
  if (info && group) return <BlueskyGroupInfo conversation={conversation} self={self} onBack={() => setInfo(false)} onLeft={onBack} />;
  return <BlueskyThread conversation={conversation} self={self} title={title} members={members} onBack={onBack} onFirstSend={onFirstSend} onInfo={group ? () => setInfo(true) : undefined} />;
}

function BlueskyThread({ conversation, self, title, members, onBack, onFirstSend, onInfo }: { conversation: BlueskyConversation; self: string; title: string; members: Map<string, BlueskyMember>; onBack: () => void; onFirstSend?: (text: string) => Promise<void>; onInfo?: () => void }) {
  const [messages, setMessages] = useState<BlueskyMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const id = conversation.id;
  const request = conversation.request;

  useEffect(() => {
    if (!id) return;
    let live = true;
    let newest = "";
    const load = () =>
      blueskyMessages(id)
        .then(list => {
          if (!live) return;
          setMessages(list);
          const last = list[list.length - 1]?.id ?? "";
          // Read only what was shown, and only once it's accepted (a request stays unseen until then).
          if (last && last !== newest && !request) void markBlueskyRead(id);
          newest = last;
        })
        .catch(() => undefined);
    void load();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, OPEN_EVERY_MS);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [id, request]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    try {
      if (onFirstSend) await onFirstSend(text);
      else {
        const sent = await sendBlueskyText(id, text);
        setMessages(cur => (cur.some(m => m.id === sent.id) ? cur : [...cur, sent]));
      }
      setDraft("");
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t`Couldn't send. Try again.`);
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen ownHeader>
      <MessageHeader title={title} onBack={onBack} onReport={() => openReport({
        what: "account",
        about: conversation.group ? "Messages in a Bluesky group chat" : "Messages in a Bluesky chat",
        people: [...members.values()].filter((m) => m.did !== self).map((m) => ({ name: m.name, handle: m.handle, ids: [m.did] })),
      })} action={onInfo} actionIcon="info" actionLabel={t`Group info`} />
      <div className="mx-4 mt-3 flex items-start gap-2 rounded-[12px] bg-chip px-3 py-2.5 text-[12.5px] leading-[1.45] text-ink2"><Icon name="lock-key-open" size={14} className="mt-0.5 shrink-0" />{conversation.group ? t`This is a Bluesky group chat, so it isn't end-to-end encrypted. Bluesky's chat service can read and keeps these messages.` : t`This is a Bluesky chat, so it isn't end-to-end encrypted. Bluesky's chat service can read and keeps these messages.`}</div>
      <div className="flex min-h-[55vh] flex-col gap-3 px-4 py-5">
        {messages.length ? messages.map(m => {
          if (m.notice) return <p key={m.id} className="mx-auto max-w-[85%] text-center text-[11.5px] text-ink2">{m.text}</p>;
          const mine = m.sender === self;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[82%] rounded-[20px] px-4 py-2.5 ${mine ? "rounded-br-md bg-accent text-white" : "rounded-bl-md bg-chip text-ink"}`}>
                {conversation.group && !mine && <p className="mb-0.5 text-[11px] font-semibold text-ink2">{members.get(m.sender)?.name ?? t`Someone`}</p>}
                <p className={`whitespace-pre-wrap text-[14px] leading-relaxed ${m.deleted ? "italic opacity-70" : ""}`}>{m.deleted ? t`Message deleted` : m.text}</p>
                <time className={`mt-1 block text-right font-mono text-[9px] ${mine ? "text-white/70" : "text-ink2"}`}>{when(m.at)}</time>
              </div>
            </div>
          );
        }) : <p className="m-auto text-center text-sm text-ink2">{id ? t`No messages yet.` : t`Say hello. The chat starts when you send the first message.`}</p>}
        <div ref={bottom} />
      </div>
      {request && (
        <div className="mx-4 mb-3 rounded-[14px] border border-rule bg-surface p-3.5 text-[13px]">
          <p className="text-ink2">{conversation.group ? t`You were added to this group. Accept to join it, or decline to leave it.` : t`This is a message request. They won't know you've seen it until you accept.`}</p>
          <div className="mt-3 flex gap-2"><button type="button" onClick={() => void acceptBlueskyRequest(id)} className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-bg">Accept</button><button type="button" onClick={() => void leaveBlueskyConversation(id).then(onBack)} className="rounded-full border border-rule px-4 py-2 text-xs font-semibold"><Trans>Decline</Trans></button></div>
        </div>
      )}
      {error && <p role="alert" className="mx-4 mb-2 text-[12.5px] text-danger">{error}</p>}
      {!request && (
        <form onSubmit={e => void send(e)} ref={bottomBar} className="sticky bottom-0 flex items-center gap-2 border-t border-rule bg-surface px-3 py-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
          <input value={draft} onChange={e => setDraft(e.target.value)} placeholder={t`Bluesky message`} maxLength={BLUESKY_MAX_TEXT} className="h-10 min-w-0 flex-1 rounded-full bg-chip px-4 text-[16px] outline-none" />
          <button type="submit" disabled={!draft.trim() || sending} aria-label={t`Send`} className="grid h-10 w-10 place-items-center rounded-full bg-accent text-white disabled:opacity-50"><Icon name="arrow-up" size={17} /></button>
        </form>
      )}
    </Screen>
  );
}
