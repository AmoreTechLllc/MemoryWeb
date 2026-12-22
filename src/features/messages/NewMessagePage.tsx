import { useState } from "react";
import { Page } from "framework7-react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import { designAvatar } from "../../lib/designAssets";
import { startConversation, suggestedPeople } from "../../lib/messages";
import { goInstead } from "../../lib/nav";
import MessageNavbar from "./MessageNavbar";

export default function NewMessagePage() {
  const [search, setSearch] = useState("");
  const people = suggestedPeople.filter((person) => person.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <Page>
      <MessageNavbar title="New message" />
      <div className="px-4 pb-4 pt-3"><label className="flex h-10 items-center gap-2 rounded-xl bg-chip px-2.5 text-ink2"><Icon name="magnifying-glass" size={17}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search people" className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2"/>{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className="grid h-8 w-8 place-items-center"><Icon name="x" size={17}/></button>}</label></div>
      <div className="bg-surface">
        <h2 className="px-5 py-3 font-mono text-[10px] uppercase tracking-wider text-ink2">Suggested people</h2>
        {people.map((person) => <button type="button" key={person.id} onClick={() => goInstead(`/messages/${startConversation(person)}/`)} className="flex w-full items-center gap-3 border-b border-hair px-5 py-3 text-left"><Avatar name={person.name} src={designAvatar(person.name)} size={42}/><span className="flex-1 text-sm font-semibold">{person.name}</span><Icon name="arrow-right" size={16} className="text-ink2"/></button>)}
        {!people.length && <p className="px-5 py-8 text-center text-sm text-ink2">No people found.</p>}
      </div>
    </Page>
  );
}
