import { t } from "@lingui/core/macro";
import { useMemo, useState, type FormEvent } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { designAvatar } from "../../lib/designAssets";
import { getPlatform } from "../../lib/platform";
import { bottomBar } from "../../lib/bottomBar";

type Message = { fromMe: boolean; text: string; when: string };
type Conversation = { id: string; name: string; when: string; snippet: string; unread: number; online: boolean; avatar: string; messages: Message[] };

const initialConversations: Conversation[] = [
  { id: "marina", name: "Marina Oyelaran", when: "2m", snippet: "Sent you the council filing — page 14 has the revised spec.", unread: 2, online: true, avatar: "marina", messages: [{ fromMe: false, text: "Sent you the council filing — page 14 has the revised spec.", when: "2m" }, { fromMe: true, text: "Thank you. I’ll read it tonight and reply properly.", when: "1m" }] },
  { id: "harbour-watch", name: "Harbour Watch", when: "18m", snippet: "You: will read tonight and reply properly", unread: 0, online: true, avatar: "harbour-watch", messages: [{ fromMe: false, text: "The next hearing has moved to Thursday morning.", when: "1h" }, { fromMe: true, text: "Will read tonight and reply properly.", when: "18m" }] },
  { id: "tomasz", name: "Tomasz Reid", when: "1h", snippet: "Photo", unread: 1, online: false, avatar: "tomasz", messages: [{ fromMe: false, text: "Got the contact sheets back. The third frame is the one.", when: "1h" }] },
  { id: "della", name: "Della Nwankwo", when: "4h", snippet: "That thread got out of hand fast.", unread: 0, online: false, avatar: "della", messages: [{ fromMe: true, text: "Did you see the discussion under the darkroom post?", when: "5h" }, { fromMe: false, text: "That thread got out of hand fast.", when: "4h" }] },
  { id: "shingle", name: "Shingle & Salt", when: "Mon", snippet: "You: thanks — same time next week?", unread: 0, online: false, avatar: "shingle", messages: [{ fromMe: false, text: "We’re meeting by the old slipway next Monday.", when: "Mon" }, { fromMe: true, text: "Thanks — same time next week?", when: "Mon" }] },
  { id: "ivo", name: "Ivo Lindqvist", when: "Sun", snippet: "Reacted to your post", unread: 0, online: false, avatar: "ivo", messages: [{ fromMe: false, text: "Reacted to your post about the print exchange. I’d love to join the next one.", when: "Sun" }] },
];

const initialRequests = [
  { id: "req-1", name: "Nia Bello", text: "Hi Mara, I saw your photos from the coast and wanted to ask about the camera you use.", avatar: "nia" },
  { id: "req-2", name: "Elliot Green", text: "We met at the community print night last month.", avatar: "elliot" },
  { id: "req-3", name: "Rae Okafor", text: "Could I share a local darkroom event with you?", avatar: "rae" },
  { id: "req-4", name: "Pavel Mirov", text: "Hello — I think we follow some of the same coastal feeds.", avatar: "pavel" },
];

export function MessageHeader({ title, onBack, action, actionIcon = "pencil-simple-line", actionLabel = "New message", onReport }: { title: string; onBack: () => void; onReport?: () => void; action?: () => void; actionIcon?: string; actionLabel?: string }) {
  const ios = getPlatform() === "ios";
  return <header className="sticky top-0 z-20 border-b border-rule bg-surface px-[18px] pb-[13px]">
    <div aria-hidden="true" className={ios ? "h-[50px]" : "h-[34px]"} />
    <div className="relative flex items-center gap-3 pt-[6px]">
      <button type="button" onClick={onBack} aria-label="Back" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-rule bg-transparent"><Icon name="arrow-left" size={14} /></button>
      <span className="flex-1" />
      <h1 className={`pointer-events-none absolute left-0 right-0 truncate text-center font-serif text-[23px] font-semibold tracking-[-0.02em] ${onReport && action ? "px-20" : "px-12"}`}>{title}</h1>
      {onReport && <button type="button" onClick={onReport} aria-label={t`Report`} className="z-[1] grid h-8 w-8 shrink-0 place-items-center border-0 bg-transparent text-ink"><Icon name="flag" size={18} /></button>}
      {action && <button type="button" onClick={action} aria-label={actionLabel} className="grid h-8 w-8 shrink-0 place-items-center border-0 bg-transparent text-ink"><Icon name={actionIcon} size={18} /></button>}
    </div>
  </header>;
}

export default function SampleChat() {
  const [conversations, setConversations] = useState(initialConversations);
  const [requests, setRequests] = useState(initialRequests);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showRequests, setShowRequests] = useState(false);
  const [newMessage, setNewMessage] = useState(false);
  const [draft, setDraft] = useState("");
  const selected = conversations.find((conversation) => conversation.id === selectedId);
  const visibleConversations = useMemo(() => conversations.filter((item) => `${item.name} ${item.snippet}`.toLowerCase().includes(search.toLowerCase())), [conversations, search]);
  const contactResults = useMemo(() => initialRequests.filter((item) => item.name.toLowerCase().includes(search.toLowerCase())), [search]);

  const backToInbox = () => {
    setSelectedId(null);
    setShowRequests(false);
    setNewMessage(false);
    setDraft("");
  };
  const openConversation = (id: string) => {
    setSelectedId(id);
    setConversations((current) => current.map((item) => item.id === id ? { ...item, unread: 0 } : item));
  };
  const startConversation = (contact: (typeof initialRequests)[number]) => {
    const id = `contact-${contact.id}`;
    setConversations((current) => current.some((item) => item.id === id) ? current : [{ id, name: contact.name, when: "now", snippet: "Start a conversation", unread: 0, online: false, avatar: contact.avatar, messages: [] }, ...current]);
    setSelectedId(id);
    setNewMessage(false);
    setSearch("");
  };
  const sendMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !selectedId) return;
    setConversations((current) => current.map((item) => item.id === selectedId ? { ...item, when: "now", snippet: text, messages: [...item.messages, { fromMe: true, text, when: "now" }] } : item));
    setDraft("");
  };
  const answerRequest = (id: string, accept: boolean) => {
    const request = requests.find((item) => item.id === id);
    if (!request) return;
    setRequests((current) => current.filter((item) => item.id !== id));
    if (accept) startConversation(request);
  };

  if (selected) {
    return <Screen ownHeader><MessageHeader title={selected.name} onBack={backToInbox} action={() => setNewMessage(true)} /><div className="flex min-h-[55vh] flex-col gap-3 px-4 py-5">{selected.messages.length ? selected.messages.map((message, index) => <div key={`${selected.id}-${index}`} className={`flex ${message.fromMe ? "justify-end" : "justify-start"}`}><div className={`max-w-[82%] rounded-[20px] px-4 py-2.5 ${message.fromMe ? "rounded-br-md bg-accent text-white" : "rounded-bl-md bg-chip text-ink"}`}><p className="whitespace-pre-wrap text-[14px] leading-relaxed">{message.text}</p><time className={`mt-1 block text-right font-mono text-[9px] ${message.fromMe ? "text-white/70" : "text-ink2"}`}>{message.when}</time></div></div>) : <div className="m-auto text-center"><Avatar name={selected.name} src={designAvatar(selected.name)} size={58} /><h2 className="mt-3 font-semibold">{selected.name}</h2><p className="mt-1 text-sm text-ink2">This is the beginning of your conversation.</p></div>}</div><form onSubmit={sendMessage} ref={bottomBar} className="sticky bottom-0 flex items-center gap-2 border-t border-rule bg-surface px-4 py-3"><input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a message…" className="min-w-0 flex-1 rounded-full border border-rule bg-bg px-4 py-2.5 text-sm outline-none"/><button type="submit" disabled={!draft.trim()} aria-label="Send message" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-white disabled:opacity-50"><Icon name="paper-plane-right" size={18} /></button></form></Screen>;
  }

  if (showRequests) {
    return <Screen ownHeader><MessageHeader title="Message requests" onBack={backToInbox} /><div className="px-5 py-4"><h2 className="font-serif text-xl font-semibold">Requests</h2><p className="mt-1 text-sm text-ink2">Messages from people you do not follow. They will not know you have seen a request until you accept.</p></div><div className="flex flex-col gap-px border-y border-rule bg-rule">{requests.map((request) => <article key={request.id} className="bg-surface px-5 py-4"><div className="flex items-center gap-3"><Avatar name={request.name} src={designAvatar(request.name)} size={42}/><div className="font-semibold">{request.name}</div></div><p className="mt-3 text-sm leading-relaxed">{request.text}</p><div className="mt-3 flex gap-2"><button type="button" onClick={() => answerRequest(request.id, true)} className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-bg">Accept</button><button type="button" onClick={() => answerRequest(request.id, false)} className="rounded-full border border-rule px-4 py-2 text-xs font-semibold">Delete</button></div></article>)}</div>{requests.length === 0 && <p className="px-5 py-8 text-center text-sm text-ink2">No message requests.</p>}</Screen>;
  }

  return (
    <Screen ownHeader>
      {newMessage ? <MessageHeader title="New message" onBack={() => { setNewMessage(false); setSearch(""); }} /> : <header className="flex items-center justify-between px-5 pb-3 pt-[calc(env(safe-area-inset-top)+10px)]"><h1 className="font-serif text-[30px] font-semibold tracking-[-0.02em]">Chat.</h1><button type="button" onClick={() => { setNewMessage(true); setSearch(""); }} aria-label="New message" className="grid h-10 w-10 place-items-center rounded-full bg-chip"><Icon name="pencil-simple-line" size={18}/></button></header>}
      <div className="px-4 pb-4 pt-1"><label className="flex h-10 items-center gap-2 rounded-xl bg-chip px-2.5 text-ink2"><Icon name="magnifying-glass" size={17}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={newMessage ? "Search people" : "Search messages"} className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2"/>{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className="grid h-8 w-8 place-items-center"><Icon name="x" size={17}/></button>}{newMessage && <button type="button" onClick={() => { setNewMessage(false); setSearch(""); }} className="text-xs text-ink2">Cancel</button>}</label></div>
      {newMessage ? (
        <div className="bg-surface">
          <h2 className="px-5 py-3 font-mono text-[10px] uppercase tracking-wider text-ink2">Suggested people</h2>
          {contactResults.map((person) => <button type="button" key={person.id} onClick={() => startConversation(person)} className="flex w-full items-center gap-3 border-b border-hair px-5 py-3 text-left"><Avatar name={person.name} src={designAvatar(person.name)} size={42}/><span className="flex-1 text-sm font-semibold">{person.name}</span><Icon name="arrow-right" size={16} className="text-ink2"/></button>)}
          {!contactResults.length && <p className="px-5 py-8 text-center text-sm text-ink2">No people found.</p>}
        </div>
      ) : <>
        <button type="button" onClick={() => setShowRequests(true)} className="mx-4 mb-3 flex min-h-[68px] w-[calc(100%-2rem)] items-center gap-3 rounded-[14px] border border-rule bg-surface px-3.5 text-left"><span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-chip text-accent"><Icon name="user-plus" size={16}/></span><span className="flex-1 text-[15px] font-semibold">Message requests</span><span className="font-mono text-[11px] tracking-[0.036em] text-ink2">{requests.length} waiting</span><Icon name="caret-right" size={16} className="text-ink2"/></button>
        <div className="mx-4 overflow-hidden rounded-[14px] border border-rule bg-surface">
          {visibleConversations.map((conversation) => <div key={conversation.id} role="button" tabIndex={0} aria-label={`Open conversation with ${conversation.name}`} onClick={() => openConversation(conversation.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") openConversation(conversation.id); }} className="flex min-h-[68px] w-full cursor-pointer items-center gap-3 border-b border-hair px-3.5 py-2.5"><span className="relative shrink-0"><Avatar name={conversation.name} src={designAvatar(conversation.name)} size={46}/>{conversation.online && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface bg-[#4c9a6a]"/>}</span><span className="min-w-0 flex-1"><span className="flex items-baseline gap-2"><span className="truncate font-serif text-[16px] font-semibold tracking-[-0.01em]">{conversation.name}</span><time className="ml-auto shrink-0 font-mono text-[11px] tracking-[0.027em] text-ink2">{conversation.when}</time></span><span className={`mt-[2px] block truncate text-[12.5px] leading-[1.35] ${conversation.unread ? "font-medium text-ink" : "text-ink2"}`}>{conversation.snippet}</span></span>{conversation.unread > 0 && <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#c8412a] px-[5px] font-mono text-[11px] text-white">{conversation.unread}</span>}</div>)}
          {!visibleConversations.length && <p className="px-5 py-8 text-center text-sm text-ink2">No messages match that search.</p>}
        </div>
        <div className="flex items-center justify-center gap-1.5 px-5 pb-10 pt-[22px] text-[13px] text-ink2"><Icon name="lock-key" size={13}/>End-to-end encrypted</div>
      </>}
    </Screen>
  );
}
