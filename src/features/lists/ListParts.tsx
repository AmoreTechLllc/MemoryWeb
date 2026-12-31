import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import { searchPeople, type ExplorePerson } from "../../lib/api/explore";
import { prefetchKept } from "../../lib/api/kept";
import { createList, LIST_DESCRIPTION_MAX, LIST_NAME_MAX, listPosts, listView, updateList, type ListPerson, type OwnList } from "../../lib/api/lists";
import { cssImage } from "../../lib/cssImage";
import { listPath } from "../../lib/listUri";
import { go } from "../../lib/nav";
import { smallPicture } from "../../lib/smallPicture";
import { useLoaded } from "../../lib/useKept";
import { FeedMosaic } from "../feeds/OwnFeedParts";
import Sheet, { SHEET_BUTTON } from "../feeds/Sheet";
import { useSettled, whyNot } from "./listHelpers";

export function SearchField({ value, label, onChange }: { value: string; label: string; onChange: (value: string) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-2 rounded-xl bg-chip px-3 text-ink2 focus-within:outline-2 focus-within:outline-accent">
      <Icon name="magnifying-glass" size={17} className="shrink-0"/>
      <input value={value} maxLength={100} onChange={(event) => onChange(event.target.value)} placeholder={label} aria-label={label} autoCapitalize="none" autoCorrect="off" enterKeyHint="search" className="min-h-11 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2"/>
      {value && <button type="button" aria-label={t`Clear search`} onClick={() => onChange("")} className="-mr-2 grid h-11 w-10 shrink-0 place-items-center"><Icon name="x" size={16}/></button>}
    </label>
  );
}

/** A list's picture: its own, else one made from the people on it, else the sign for lists. */
export function ListPicture({ avatarUrl, people, className, iconSize = 21 }: { avatarUrl?: string | null; people?: readonly ListPerson[]; className: string; iconSize?: number }) {
  if (avatarUrl) return <span aria-hidden="true" className={`bg-chip bg-cover bg-center ${className}`} style={{ backgroundImage: cssImage(smallPicture(avatarUrl)) }}/>;
  if (people?.length) return <FeedMosaic people={people} className={className}/>;
  return <span aria-hidden="true" className={`grid place-items-center bg-chip text-ink2 ${className}`}><Icon name="list-bullets" size={iconSize}/></span>;
}

/** One list in a row that opens it. `action` stands beside what opens it. */
export function ListRow({ uri, name, facts, description, picture, action }: { uri: string; name: string; facts: ReactNode; description?: string | null; picture: ReactNode; action?: ReactNode }) {
  return (
    <li className="flex items-center gap-2 bg-surface pr-4">
      <button type="button" onPointerDown={() => prefetchKept([listView(uri), listPosts(uri)])} onClick={() => go(listPath(uri))} className="flex min-h-[74px] min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left">
        {picture}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">{name}</span>
          <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[13px] leading-[1.4] text-ink2 [overflow-wrap:anywhere]">{facts}</span>
          {description && <span className="mt-0.5 line-clamp-2 break-words text-[13px] leading-[1.4] text-ink2">{description}</span>}
        </span>
      </button>
      {action ?? <Icon name="caret-right" size={15} className="shrink-0 text-ink2"/>}
    </li>
  );
}

const FIELD = "mt-1.5 block w-full rounded-[14px] border border-rule bg-bg px-3.5 text-[16px] font-normal text-ink outline-offset-2 focus:outline-2 focus:outline-accent";

/** Names a list and says who sees it: a new one, or one the account made. */
export function ListSheet({ list, onDone, onClose }: { list: OwnList | null; onDone: (list: OwnList) => void; onClose: () => void }) {
  const form = useId();
  const [name, setName] = useState(list?.name ?? "");
  const [description, setDescription] = useState(list?.description ?? "");
  const [isPublic, setPublic] = useState(list?.isPublic ?? false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const save = async () => {
    if (busy) return;
    if (!name.trim()) return setProblem(t`Give the list a name first.`);
    setBusy(true);
    setProblem("");
    try {
      const input = { name: name.trim(), description: description.trim(), isPublic };
      onDone(await (list ? updateList(list.id, input) : createList(input)));
    } catch (error) {
      setProblem(whyNot(error));
      setBusy(false);
    }
  };
  const choices: [boolean, string, string, string][] = [
    [false, "lock-key", t`Only you`, t`Nobody else can see the list, or that they are on it.`],
    [true, "globe-simple", t`Everyone`, t`Anyone can find it, follow it and see who is on it, in Paper and in other ATProto apps.`],
  ];
  return (
    <Sheet title={list ? t`Edit list` : t`New list`} busy={busy} onClose={onClose} foot={<div className="flex flex-col gap-1">
      <p role="alert" className="pb-1.5 text-[14px] leading-[1.45] text-danger empty:hidden">{problem}</p>
      <button type="submit" form={form} disabled={busy} className={SHEET_BUTTON}>{busy ? t`Saving…` : list ? t`Save` : t`Create list`}</button>
      <button type="button" disabled={busy} onClick={onClose} className="min-h-11 text-[15px] font-semibold text-ink2 disabled:opacity-60"><Trans>Cancel</Trans></button>
    </div>}>
      <form id={form} onSubmit={(event) => { event.preventDefault(); void save(); }} className="flex flex-col gap-3.5 px-0.5 pb-1">
        <label className="text-[14px] font-semibold"><Trans>Name</Trans><input value={name} maxLength={LIST_NAME_MAX} onChange={(event) => setName(event.target.value)} placeholder={t`Local photographers`} enterKeyHint="done" className={`${FIELD} min-h-12 placeholder:text-ink2`}/></label>
        <label className="text-[14px] font-semibold"><Trans>Description <span className="font-normal text-ink2">(optional)</span></Trans><textarea value={description} maxLength={LIST_DESCRIPTION_MAX} rows={2} onChange={(event) => setDescription(event.target.value)} className={`${FIELD} resize-none py-3`}/></label>
        <fieldset className="min-w-0">
          <legend className="text-[14px] font-semibold"><Trans>Who can see it</Trans></legend>
          <div className="mt-1.5 overflow-hidden rounded-[14px] border border-rule">
            {choices.map(([value, icon, label, detail]) => (
              <label key={icon} className="flex cursor-pointer items-start gap-3 border-t border-rule px-3.5 py-3 first:border-0 has-focus-visible:bg-chip">
                <input type="radio" name="who" checked={isPublic === value} onChange={() => setPublic(value)} className="sr-only"/>
                <Icon name={icon} size={18} className="mt-0.5 shrink-0"/>
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{label}</span><span className="block text-[13.5px] leading-[1.4] text-ink2">{detail}</span></span>
                <span aria-hidden="true" className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${isPublic === value ? "bg-ink text-bg" : "border border-rule"}`}>{isPublic === value && <Icon name="check" size={13}/>}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </form>
    </Sheet>
  );
}

const bare = (handle: string | null) => handle?.replace(/^@/, "") ?? null;
const personOf = ({ id, name, handle, avatarUrl }: ExplorePerson): ListPerson => ({ id, name: name ?? bare(handle) ?? id, handle: bare(handle), avatarUrl });

/** Finds people on both networks to put on a list. */
export function PeopleToAdd({ has, busy, onAdd }: { has: (id: string) => boolean; /** Those being added or taken off. */ busy: ReadonlySet<string>; onAdd: (person: ListPerson) => void }) {
  const [typed, setTyped] = useState("");
  const query = typed.trim();
  const settled = useSettled(query);
  return (
    <div className="flex flex-col gap-2">
      <SearchField value={typed} onChange={setTyped} label={t`Add people by name or @handle`}/>
      {[...query].length > 1 && (settled !== query ? <p role="status" className="px-1 text-[14px] text-ink2"><Trans>Looking for them…</Trans></p> : <Found key={settled} query={settled} has={has} busy={busy} onAdd={onAdd}/>)}
    </div>
  );
}

function Found({ query, has, busy, onAdd }: { query: string; has: (id: string) => boolean; busy: ReadonlySet<string>; onAdd: (person: ListPerson) => void }) {
  const { value, error, retry } = useLoaded(query, (signal) => searchPeople(query, signal));
  // A community posts under its members' names, so it is for a feed and not for a list of people.
  const people = value?.people.filter(({ group }) => !group).slice(0, 8).map(personOf) ?? [];
  if (error) return <p role="status" className="px-1 text-[14px] text-ink2">{error} <button type="button" onClick={retry} className="font-semibold text-accent"><Trans>Try again</Trans></button></p>;
  if (!value) return <p role="status" className="px-1 text-[14px] text-ink2"><Trans>Looking for them…</Trans></p>;
  if (!people.length) return <p role="status" className="px-1 text-[14px] text-ink2"><Trans>Nobody found by that name yet.</Trans></p>;
  return (
    <ul className="overflow-hidden rounded-[16px] border border-rule bg-surface">
      {people.map((person) => {
        const on = has(person.id);
        return (
          <li key={person.id} className="flex min-h-[58px] items-center gap-2.5 border-b border-hair px-3 py-1.5 last:border-0">
            <Avatar name={person.name} src={person.avatarUrl ?? undefined} size={36}/>
            <PersonText person={person}/>
            <button type="button" aria-label={on ? t`${person.name} is on the list` : t`Add ${person.name}`} disabled={on || busy.has(person.id)} onClick={() => onAdd(person)} className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[14px] font-semibold ${on ? "border-transparent text-follow" : "border-rule bg-surface disabled:opacity-60"}`}>{on && <Icon name="check" size={14}/>}{on ? t`Added` : t`Add`}</button>
          </li>
        );
      })}
    </ul>
  );
}

export const PersonText = ({ person: { name, handle } }: { person: ListPerson }) => <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{name}</span>{handle && <span className="block text-[13px] leading-[1.35] text-ink2 [overflow-wrap:anywhere]">@{handle}</span>}</span>;

export type MenuItem = { icon: string; label: string; tap: () => void; danger?: boolean };
/** What can be done with a list: a card at the bottom on a phone, in the middle where there is room. The last item of someone else's is Report, once that is there. */
export function ListMenu({ items, onClose }: { items: MenuItem[]; onClose: () => void }) {
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/30 md:items-center md:bg-black/40 md:px-4" onClick={(event) => { event.stopPropagation(); onClose(); }} onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}>
      <div role="menu" aria-label={t`List options`} onClick={(event) => event.stopPropagation()} className="absolute bottom-[calc(env(safe-area-inset-bottom)+10px)] left-[10px] right-[10px] flex flex-col overflow-hidden rounded-2xl border border-rule bg-surface p-1 text-ink shadow-[0_20px_44px_rgba(20,16,12,.26)] md:static md:mx-auto md:w-[360px] md:max-w-full">
        {items.map(({ icon, label, tap, danger }, index) => (
          <button key={label} type="button" role="menuitem" autoFocus={index === 0} onClick={() => { onClose(); tap(); }} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium hover:bg-chip ${danger ? "text-[#c8412a]" : ""}`}><Icon name={icon} size={17}/>{label}</button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
