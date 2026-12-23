import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { Router } from "framework7/types";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { fetchAccount, type AccountProfile } from "../../lib/api/accounts";
import { searchPeople, type ExplorePerson } from "../../lib/api/explore";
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
import { go } from "../../lib/nav";
import SampleChat, { MessageHeader } from "./SampleChat";

/**
 * Chat, from Paper's design, with the account's real encrypted conversations (MLS in ActivityPub, through the
 * account's Pod). Signed out, the screen keeps its design samples.
 */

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
    return `@${url.pathname.split("/").filter(Boolean).pop() ?? url.hostname}@${url.hostname}`;
  } catch {
    return actor;
  }
}

function when(iso: string) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const diff = Date.now() - t;
  if (diff < 60_000) return "now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`;
  return new Date(t).toLocaleDateString(undefined, { weekday: "short" });
}

export default function MessagesPage({ f7route }: { f7route?: Router.Route }) {
  const signedIn = useSignedInUserId() !== null;
  if (!signedIn) return <SampleChat />;
  return <LiveChat startWith={typeof f7route?.query?.with === "string" ? f7route.query.with : null} />;
}

function Notice({ title, body, action, onAction }: { title: string; body: string; action?: string; onAction?: () => void }) {
  return (
    <Screen ownHeader>
      <header className="flex items-center justify-between px-5 pb-3 pt-[calc(env(safe-area-inset-top)+10px)]"><h1 className="font-serif text-[30px] font-semibold tracking-[-0.02em]">Chat.</h1></header>
      <section className="mx-4 rounded-[14px] border border-rule bg-surface p-4">
        <div className="flex items-start gap-3"><span className="grid h-[40px] w-[40px] shrink-0 place-items-center rounded-full bg-chip text-accent"><Icon name="lock-key" size={17} /></span><span className="min-w-0 flex-1"><span className="block font-serif text-[18px] font-semibold leading-tight">{title}</span><span className="mt-1 block text-[13px] leading-[1.5] text-ink2">{body}</span></span></div>
        {action && <button type="button" onClick={onAction} className="mt-4 min-h-[38px] rounded-full bg-accent px-4 text-[13px] font-semibold text-white">{action}</button>}
      </section>
    </Screen>
  );
}

function LiveChat({ startWith }: { startWith: string | null }) {
  const state = useChatConversations();
  const conversations = state.status === "ready" ? state.conversations : [];
  const self = state.status === "ready" ? state.self : "";
  const others = (c: ChatConversation) => c.members.filter(m => m !== self);
  const known = usePeople(conversations.flatMap(c => [...others(c), ...(c.startedBy ? [c.startedBy] : [])]));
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
  const titleOf = (c: ChatConversation) => {
    const names = others(c).map(id => known.get(id)?.name ?? fallbackName(id));
    return names.length ? names.join(", ") : "Only you";
  };
  const visible = useMemo(
    () => inbox.filter(c => `${titleOf(c)} ${c.messages[c.messages.length - 1]?.text ?? ""}`.toLowerCase().includes(search.toLowerCase())),
    // titleOf reads `known`, which is in the deps through inbox's names.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inbox, search, known],
  );

  const fromLink = state.status === "ready" && startWith && !linkDone ? startWith : null;
  const linked = fromLink ? findConversationWith([fromLink]) : null;
  const openId = selectedId ?? linked;
  const draftWith = pickedDraft ?? (fromLink && !linked ? [fromLink] : null);
  const leaveLink = () => setLinkDone(true);

  if (state.status === "loading") return <Notice title="Opening your chats" body="One moment." />;
  if (state.status === "new")
    return <Notice title="Turn on encrypted Chat" body="Messages are encrypted on your devices, and only the people in each conversation can read them. Your Pod and its host store them but can't read them." action="Set up" onAction={() => go("/settings/")} />;
  if (state.status === "locked")
    return <Notice title="Unlock your chats on this device" body="Encrypted Chat is on for your account. Unlock this device with your recovery passkey or recovery phrase in Settings, under Chat encryption." action="Open Settings" onAction={() => go("/settings/")} />;
  if (state.status === "access")
    return <Notice title="Allow Chat for Memory on your Pod" body="Open your Pod's Settings, go to Apps, and turn on Chat for Memory. Memory only passes encrypted messages along and never sees what they say." />;
  if (state.status === "error") return <Notice title="Chat isn't available right now" body={state.message} />;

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
            throw new Error(`${names.join(", ")} can't receive encrypted messages yet: their server doesn't publish encryption keys.`);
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
        <MessageHeader title="Message requests" onBack={() => setShowRequests(false)} />
        <div className="px-5 py-4"><h2 className="font-serif text-xl font-semibold">Requests</h2><p className="mt-1 text-sm text-ink2">Messages from people you don't follow. They won't know you've seen a request until you accept.</p></div>
        <div className="flex flex-col gap-px border-y border-rule bg-rule">
          {requests.map(c => {
            const from = c.startedBy ?? others(c)[0] ?? "";
            const person = known.get(from);
            const first = c.messages.find(m => m.sender !== self);
            return (
              <article key={c.groupId} className="bg-surface px-5 py-4">
                <div className="flex items-center gap-3"><Avatar name={person?.name ?? fallbackName(from)} src={person?.avatarUrl} size={42} /><div className="min-w-0"><div className="truncate font-semibold">{person?.name ?? fallbackName(from)}</div>{person && <div className="truncate font-mono text-[11px] text-ink2">{person.handle}</div>}</div></div>
                <p className="mt-3 text-sm leading-relaxed">{first?.text ?? "Wants to start an encrypted conversation."}</p>
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => void acceptRequest(c.groupId).then(() => setSelectedId(c.groupId))} className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-bg">Accept</button>
                  <button type="button" onClick={() => void leaveConversation(c.groupId)} className="rounded-full border border-rule px-4 py-2 text-xs font-semibold">Decline</button>
                </div>
              </article>
            );
          })}
          {!requests.length && <p className="bg-surface px-5 py-8 text-center text-sm text-ink2">No requests.</p>}
        </div>
      </Screen>
    );

  if (newMessage)
    return (
      <NewMessage
        onCancel={() => setNewMessage(false)}
        onStart={actors => {
          setNewMessage(false);
          const existing = findConversationWith(actors);
          if (existing) setSelectedId(existing);
          else setDraftWith(actors);
        }}
      />
    );

  return (
    <Screen ownHeader>
      <header className="flex items-center justify-between px-5 pb-3 pt-[calc(env(safe-area-inset-top)+10px)]"><h1 className="font-serif text-[30px] font-semibold tracking-[-0.02em]">Chat.</h1><button type="button" onClick={() => setNewMessage(true)} aria-label="New message" className="grid h-10 w-10 place-items-center rounded-full bg-chip"><Icon name="pencil-simple-line" size={18} /></button></header>
      <div className="px-4 pb-4 pt-1"><label className="flex h-10 items-center gap-2 rounded-xl bg-chip px-2.5 text-ink2"><Icon name="magnifying-glass" size={17} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search messages" className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2" />{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className="grid h-8 w-8 place-items-center"><Icon name="x" size={17} /></button>}</label></div>
      <button type="button" onClick={() => setShowRequests(true)} className="mx-4 mb-3 flex min-h-[68px] w-[calc(100%-2rem)] items-center gap-3 rounded-[14px] border border-rule bg-surface px-3.5 text-left"><span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-chip text-accent"><Icon name="user-plus" size={16} /></span><span className="flex-1 text-[15px] font-semibold">Message requests</span><span className="font-mono text-[11px] tracking-[0.036em] text-ink2">{requests.length} waiting</span><Icon name="caret-right" size={16} className="text-ink2" /></button>
      <div className="mx-4 overflow-hidden rounded-[14px] border border-rule bg-surface">
        {visible.map(c => {
          const unread = unreadCount(c, self);
          const last = c.messages[c.messages.length - 1];
          const lead = others(c)[0];
          const person = lead ? known.get(lead) : undefined;
          return (
            <div key={c.groupId} role="button" tabIndex={0} aria-label={`Open conversation with ${titleOf(c)}`} onClick={() => setSelectedId(c.groupId)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") setSelectedId(c.groupId); }} className="flex min-h-[68px] w-full cursor-pointer items-center gap-3 border-b border-hair px-3.5 py-2.5">
              <span className="relative shrink-0"><Avatar name={titleOf(c)} src={others(c).length === 1 ? person?.avatarUrl : undefined} size={46} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2"><span className="truncate font-serif text-[16px] font-semibold tracking-[-0.01em]">{titleOf(c)}</span><time className="ml-auto shrink-0 font-mono text-[10.5px] text-ink2">{when(lastAt(c))}</time></span>
                <span className="mt-0.5 flex items-center gap-2"><span className={`truncate text-[13px] ${unread ? "font-semibold text-ink" : "text-ink2"}`}>{last ? `${last.sender === self ? "You: " : ""}${last.text}` : "No messages yet"}</span>{unread > 0 && <span className="ml-auto grid h-[19px] min-w-[19px] shrink-0 place-items-center rounded-full bg-accent px-1.5 font-mono text-[10px] font-semibold text-white">{unread}</span>}</span>
              </span>
            </div>
          );
        })}
        {!visible.length && <p className="px-5 py-8 text-center text-sm text-ink2">{search ? "No messages match that search." : "No conversations yet. Start one with the pencil above."}</p>}
      </div>
      <div className="flex items-center justify-center gap-1.5 px-5 pb-10 pt-[22px] text-[13px] text-ink2"><Icon name="lock-key" size={13} />End-to-end encrypted</div>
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
      setError(e instanceof Error && e.message ? e.message : "Couldn't send. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen ownHeader>
      <MessageHeader title={title} onBack={onBack} />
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
        }) : <p className="m-auto text-center text-sm text-ink2">Messages here are end-to-end encrypted. Say hello.</p>}
        <div ref={bottom} />
      </div>
      {request && (
        <div className="mx-4 mb-3 rounded-[14px] border border-rule bg-surface p-3.5 text-[13px]">
          <p className="text-ink2">This is a message request. They won't know you've seen it until you accept.</p>
          <div className="mt-3 flex gap-2"><button type="button" onClick={() => void acceptRequest(conversation.groupId)} className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-bg">Accept</button><button type="button" onClick={() => void leaveConversation(conversation.groupId).then(onBack)} className="rounded-full border border-rule px-4 py-2 text-xs font-semibold">Decline</button></div>
        </div>
      )}
      {error && <p role="alert" className="mx-4 mb-2 text-[12.5px] text-danger">{error}</p>}
      {!request && (
        <form onSubmit={e => void send(e)} className="sticky bottom-0 flex items-center gap-2 border-t border-rule bg-surface px-3 py-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
          <input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Message" maxLength={4000} className="h-10 min-w-0 flex-1 rounded-full bg-chip px-4 text-[16px] outline-none" />
          <button type="submit" disabled={!draft.trim() || sending} aria-label="Send" className="grid h-10 w-10 place-items-center rounded-full bg-accent text-white disabled:opacity-50"><Icon name="arrow-up" size={17} /></button>
        </form>
      )}
      <div className="px-5 pb-8 pt-3 text-center">
        {conversation.groupId && <button type="button" onClick={() => void safetyNumber(conversation.groupId).then(setSafety)} className="inline-flex items-center gap-1.5 text-[12px] text-ink2"><Icon name="lock-key" size={12} />End-to-end encrypted · Safety number</button>}
        {safety && <p className="mt-2 font-mono text-[13px] tracking-wide text-ink">{safety}</p>}
        {safety && <p className="mt-1 text-[11px] text-ink2">Compare this with the people in this chat. If it matches on every phone, nobody has swapped keys.</p>}
      </div>
    </Screen>
  );
}

function NewMessage({ onCancel, onStart }: { onCancel: () => void; onStart: (actors: string[]) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ExplorePerson[]>([]);
  const [picked, setPicked] = useState<ExplorePerson[]>([]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const controller = new AbortController();
    const t = setTimeout(() => {
      searchPeople(term, controller.signal)
        .then(r => setResults(r.people.filter(p => !!p.actorUri)))
        .catch(() => undefined);
    }, 250);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [q]);

  const toggle = (p: ExplorePerson) => setPicked(cur => (cur.some(x => x.id === p.id) ? cur.filter(x => x.id !== p.id) : [...cur, p].slice(0, 49)));
  const start = () => onStart(picked.map(p => p.actorUri!));

  return (
    <Screen ownHeader>
      <MessageHeader title="New message" onBack={onCancel} />
      <div className="px-4 pb-3 pt-3"><label className="flex h-10 items-center gap-2 rounded-xl bg-chip px-2.5 text-ink2"><Icon name="magnifying-glass" size={17} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search people" className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2" /></label></div>
      {picked.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
          {picked.map(p => <button key={p.id} type="button" onClick={() => toggle(p)} className="flex items-center gap-1.5 rounded-full bg-chip px-3 py-1.5 text-[12.5px]">{p.name || p.handle}<Icon name="x" size={12} /></button>)}
          <button type="button" onClick={start} className="ml-auto rounded-full bg-accent px-4 py-2 text-[12.5px] font-semibold text-white disabled:opacity-50">{picked.length > 1 ? "Start group chat" : "Start chat"}</button>
        </div>
      )}
      <div className="bg-surface">
        {q.trim().length >= 2 && results.map(p => {
          const on = picked.some(x => x.id === p.id);
          return (
            <button type="button" key={p.id} aria-pressed={on} onClick={() => toggle(p)} className="flex w-full items-center gap-3 border-b border-hair px-5 py-3 text-left">
              <Avatar name={p.name ?? p.handle ?? ""} src={p.avatarUrl ?? undefined} size={42} />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.name ?? p.handle}</span>{p.handle && <span className="block truncate font-mono text-[11px] text-ink2">{p.handle}</span>}</span>
              <Icon name={on ? "check-circle" : "circle"} filled={on} size={18} className={on ? "text-accent" : "text-ink2"} />
            </button>
          );
        })}
        {q.trim().length >= 2 && !results.length && <p className="px-5 py-8 text-center text-sm text-ink2">No people found.</p>}
      </div>
    </Screen>
  );
}
