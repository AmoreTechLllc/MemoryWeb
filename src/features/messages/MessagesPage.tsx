import { useMemo, useState } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { designAvatar } from "../../lib/designAssets";
import { useMessages } from "../../lib/messages";
import { go } from "../../lib/nav";

export default function MessagesPage() {
  const { conversations, requests } = useMessages();
  const [search, setSearch] = useState("");
  const visibleConversations = useMemo(() => conversations.filter((item) => `${item.name} ${item.snippet}`.toLowerCase().includes(search.toLowerCase())), [conversations, search]);
  const open = (id: string) => go(`/messages/${id}/`);

  return (
    <Screen ownHeader>
      <header className="flex items-center justify-between px-5 pb-3 pt-[calc(env(safe-area-inset-top)+10px)]"><h1 className="font-serif text-[30px] font-semibold tracking-[-0.02em]">Chat.</h1><button type="button" onClick={() => go("/messages/new/")} aria-label="New message" className="grid h-10 w-10 place-items-center rounded-full bg-chip"><Icon name="pencil-simple-line" size={18}/></button></header>
      <div className="px-4 pb-4 pt-1"><label className="flex h-10 items-center gap-2 rounded-xl bg-chip px-2.5 text-ink2"><Icon name="magnifying-glass" size={17}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search messages" className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2"/>{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className="grid h-8 w-8 place-items-center"><Icon name="x" size={17}/></button>}</label></div>
      <button type="button" onClick={() => go("/messages/requests/")} className="mx-4 mb-3 flex min-h-[68px] w-[calc(100%-2rem)] items-center gap-3 rounded-[14px] border border-rule bg-surface px-3.5 text-left"><span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-chip text-accent"><Icon name="user-plus" size={16}/></span><span className="flex-1 text-[15px] font-semibold">Message requests</span><span className="font-mono text-[11px] tracking-[0.036em] text-ink2">{requests.length} waiting</span><Icon name="caret-right" size={16} className="text-ink2"/></button>
      <div className="mx-4 overflow-hidden rounded-[14px] border border-rule bg-surface">
        {visibleConversations.map((conversation) => <div key={conversation.id} role="button" tabIndex={0} aria-label={`Open conversation with ${conversation.name}`} onClick={() => open(conversation.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") open(conversation.id); }} className="flex min-h-[68px] w-full cursor-pointer items-center gap-3 border-b border-hair px-3.5 py-2.5"><span className="relative shrink-0"><Avatar name={conversation.name} src={designAvatar(conversation.name)} size={46}/>{conversation.online && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface bg-[#4c9a6a]"/>}</span><span className="min-w-0 flex-1"><span className="flex items-baseline gap-2"><span className="truncate font-serif text-[16px] font-semibold tracking-[-0.01em]">{conversation.name}</span><time className="ml-auto shrink-0 font-mono text-[11px] tracking-[0.027em] text-ink2">{conversation.when}</time></span><span className={`mt-[2px] block truncate text-[12.5px] leading-[1.35] ${conversation.unread ? "font-medium text-ink" : "text-ink2"}`}>{conversation.snippet}</span></span>{conversation.unread > 0 && <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#c8412a] px-[5px] font-mono text-[11px] text-white">{conversation.unread}</span>}</div>)}
        {!visibleConversations.length && <p className="px-5 py-8 text-center text-sm text-ink2">No messages match that search.</p>}
      </div>
      <div className="flex items-center justify-center gap-1.5 px-5 pb-10 pt-[22px] text-[13px] text-ink2"><Icon name="lock-key" size={13}/>End-to-end encrypted</div>
    </Screen>
  );
}
