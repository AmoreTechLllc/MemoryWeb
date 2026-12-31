import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useId, useRef, useState } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import { searchPeople, type ExplorePerson } from "../../lib/api/explore";
import { findMeanings, type FeedPerson } from "../../lib/api/ownFeeds";
import { addEntries, besideWord, canBeTogether, ENTRIES_MAX, entryKey, hasCommunity, meaningLabel, putBack, typedParts, withMeaning, withoutEntry, type FeedEntry, type FeedRules, type FeedSide, type SourceEntry, type WordEntry } from "../../lib/feedRules";
import { entryLabel, type People } from "../../lib/feedPeople";
import { formatLocale } from "../../lib/i18n/format";
import { useLoaded } from "../../lib/useKept";
import MeaningSheet from "./MeaningSheet";
import { EntryChip } from "./OwnFeedParts";

const TYPING_PAUSE_MS = 300;
const MOST_OFFERED = 4;
/** Words whose meaning is looked up at once. */
const MOST_SETTLED = 10;

const bare = (handle: string | null) => handle?.replace(/^@/, "") ?? null;
const personOf = (person: ExplorePerson): FeedPerson => ({ name: person.name ?? bare(person.handle) ?? person.id, handle: bare(person.handle), avatarUrl: person.avatarUrl });
const entryOf = (person: ExplorePerson): FeedEntry => ({ type: "account", value: person.id, ...(bare(person.handle) ? { handle: bare(person.handle)! } : {}) });

/** The @handle being typed at the end of the field, without the @. */
const handleAtEnd = (text: string) => /(?:^|[,;\n，、；])\s*@([^\s,;，、；]{2,})$/.exec(text)?.[1] ?? null;

function PeopleFound({ query, onPick }: { query: string; onPick: (person: ExplorePerson) => void }) {
  const found = useLoaded(query, (signal) => searchPeople(`@${query}`, signal));
  const people = found.value?.people.slice(0, MOST_OFFERED) ?? [];
  if (found.error) return null;
  if (!found.value) return <p role="status" className="px-1 text-[14px] text-ink2"><Trans>Looking for them…</Trans></p>;
  if (!people.length) return <p role="status" className="px-1 text-[14px] text-ink2"><Trans>Nobody found by that name yet.</Trans></p>;
  return (
    <div className="overflow-hidden rounded-[16px] border border-rule bg-surface">
      {people.map((person) => {
        const { name, handle, avatarUrl } = personOf(person);
        return (
          <button key={person.id} type="button" onClick={() => onPick(person)} className="flex min-h-[54px] w-full items-center gap-2.5 border-b border-hair px-3 py-1.5 text-left last:border-0">
            <Avatar name={name} src={avatarUrl ?? undefined} size={34}/>
            <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{name}</span>{handle && <span className="block truncate text-[13px] text-ink2">@{handle}</span>}</span>
            <Icon name="plus" size={16} className="shrink-0 text-ink2"/>
          </button>
        );
      })}
    </div>
  );
}

type Props = { rules: FeedRules; /** The words, by their key, whose meaning was chosen by hand, "any" included: Paper doesn't choose for them. */ decided: Set<string>; people: People; onChange: (change: (rules: FeedRules) => FeedRules, met?: [string, FeedPerson][]) => void; /** Opens the lists, starter packs or communities to add. */ onSources: (type: SourceEntry["type"]) => void };

/** What goes into the feed and what stays out of it: one at a time, or under each other where the screen has the height (`both`). */
export default function FeedEntries({ both, ...props }: Props & { both: boolean }) {
  const { rules } = props;
  const [side, setSide] = useState<FeedSide>("include");
  const tabs: [FeedSide, string][] = [["include", t`In this feed`], ["exclude", t`Keep out`]];
  if (both) return tabs.map(([value, label]) => (
    <section key={value} className="flex flex-col gap-3">
      <h2 className="text-[19px] font-bold tracking-[-0.3px]">{label} <span className="font-normal text-ink2">{rules[value].length}</span></h2>
      <Side side={value} wrap {...props}/>
    </section>
  ));
  return (
    <section className="flex flex-col gap-3">
      <div role="group" aria-label={t`Choose what to change`} className="flex gap-5 border-b border-rule">
        {tabs.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={side === value} onClick={() => setSide(value)} className={`min-h-11 text-[17px] font-semibold ${side === value ? "text-ink shadow-[inset_0_-3px_0_var(--ink)]" : "text-ink2"}`}>{label} {rules[value].length}</button>
        ))}
      </div>
      <Side key={side} side={side} {...props}/>
    </section>
  );
}

function Side({ side, wrap = false, rules, decided, people, onChange, onSources }: Props & { side: FeedSide; wrap?: boolean }) {
  const goesIn = side === "include";
  const field = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [note, setNote] = useState<{ text: string; wrong?: boolean; undo?: () => void } | null>(null);
  const [busy, setBusy] = useState(false);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);
  const typing = handleAtEnd(text);
  const [asked, setAsked] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setAsked(typing), TYPING_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [typing]);

  const [choosing, setChoosing] = useState<string | null>(null);
  const chosen = rules.include.find((entry): entry is WordEntry => entry.type === "word" && entryKey(entry) === choosing);
  /** Chooses what words mean where the rest of the feed says so: "Cloud" beside "Final Fantasy VII" is the character. */
  const settle = async (next: FeedRules) => {
    const open = (rules: FeedRules) => rules.include.filter((entry): entry is WordEntry => entry.type === "word" && !entry.about && !decided.has(entryKey(entry)));
    const found = await Promise.all(open(next).slice(0, MOST_SETTLED).map(async (entry) => {
      const beside = besideWord(next, entry);
      const meanings = beside.length ? await findMeanings(entry.value, beside).catch(() => []) : [];
      return meanings.length > 1 && meanings[0]!.linked ? [{ entry, beside, about: { id: meanings[0]!.id, name: meanings[0]!.name }, called: meaningLabel(entry.value, meanings[0]!) }] : [];
    }));
    // Not one that was chosen, or taken out, meanwhile.
    const left = here.current ? found.flat().filter(({ entry }) => open(latest.current).some((other) => entryKey(other) === entryKey(entry))) : [];
    // Nor one that followed from a word that is gone since: that is looked up again.
    const clear = left.filter(({ entry, beside }) => {
      const now = besideWord(latest.current, entry);
      return beside.every((word) => now.includes(word));
    });
    if (clear.length < left.length) void settle(latest.current);
    if (!clear.length) return;
    onChange((now) => clear.reduce((rules, { entry, about }) => withMeaning(rules, entry, about), now));
    setNote((before) => ({ ...before, text: [before?.text, ...clear.map(({ entry, called }) => t`${entry.value} means ${called} here. Tap it to change that.`)].filter(Boolean).join(" ") }));
  };
  const latest = useRef(rules);
  useEffect(() => { latest.current = rules; });
  // Those typed on the page before this one.
  const first = useRef(() => { if (goesIn) void settle(rules); });
  useEffect(() => { first.current(); }, []);

  const listed = (labels: string[]) => new Intl.ListFormat(formatLocale(), { type: "unit" }).format(labels);
  /** Puts them in and says what happened. `rest`: what is still in the field afterwards. */
  const put = (entries: FeedEntry[], met: [string, FeedPerson][] = [], missing: string[] = [], rest = "") => {
    const known = new Map([...people, ...met]);
    const names = (some: FeedEntry[]) => listed(some.map((entry) => entryLabel(entry, known)));
    const { rules: next, added, had, noRoom } = addEntries(rules, side, entries);
    if (added.length) onChange((now) => addEntries(now, side, entries).rules, met);
    const said = [
      added.length && (goesIn ? t`Added ${names(added)}.` : t`Keeping out ${names(added)}.`),
      had.length && t`Already here: ${names(had)}. One entry finds both the word and the #.`,
      noRoom.length && t`There is room for ${ENTRIES_MAX}. Not added: ${names(noRoom)}.`,
      missing.length && t`Couldn’t find ${listed(missing.map((handle) => `@${handle}`))}. Check how it’s written.`,
    ].filter(Boolean).join(" ");
    setNote({ text: said, wrong: noRoom.length > 0 || missing.length > 0 });
    setText(missing.length ? missing.map((handle) => `@${handle}`).join(", ") : rest);
    if (goesIn && added.length) void settle(next);
  };

  const add = async (typed = text) => {
    if (busy) return;
    const { words, handles } = typedParts(typed);
    if (!words.length && !handles.length) {
      setNote({ text: t`Type something first.`, wrong: true });
      input.current?.focus();
      return;
    }
    const entries: FeedEntry[] = words.map((value) => ({ type: "word", value }));
    if (!handles.length) return put(entries);
    setBusy(true);
    // An account is only taken when its handle is the one typed: a near miss could be someone else.
    const found = await Promise.all(handles.map(async (handle) => {
      const answer = await searchPeople(`@${handle}`).catch(() => null);
      return answer?.people.find((person) => bare(person.handle)?.toLowerCase() === handle.toLowerCase()) ?? null;
    }));
    if (!here.current) return;
    setBusy(false);
    const persons = found.filter((person): person is ExplorePerson => person !== null);
    put([...entries, ...persons.map(entryOf)], persons.map((person) => [person.id, personOf(person)]), handles.filter((_, index) => !found[index]));
  };

  /** Takes it out, with a way back to where it was. */
  const remove = (entry: FeedEntry, label: string) => {
    const at = rules[side].indexOf(entry);
    onChange((now) => withoutEntry(now, side, entry));
    setNote({ text: t`Removed ${label}.`, undo: () => {
      onChange((now) => putBack(now, side, entry, at));
      setNote({ text: t`${label} is back.` });
      input.current?.focus({ preventScroll: true });
    } });
  };

  const pick = (person: ExplorePerson) => {
    put([entryOf(person)], [[person.id, personOf(person)]], [], text.slice(0, text.length - (typing ? typing.length + 1 : 0)).replace(/[\s,;，、；]+$/, ""));
    input.current?.focus();
  };

  return (
    <>
      <div className="flex flex-col gap-[9px]">
        <label htmlFor={field} className="text-[14px] leading-[1.45] text-ink2">
          {goesIn ? <Trans>Type or paste names. <strong className="font-semibold text-ink">NieR also finds #NieR.</strong></Trans>
            : <Trans>Words, tags, phrases or accounts. <strong className="font-semibold text-ink">giveaway also removes #giveaway.</strong></Trans>}
        </label>
        <form onSubmit={(event) => { event.preventDefault(); void add(); }} className="flex items-center gap-2">
          <span className="flex min-h-12 min-w-0 flex-1 items-center gap-[9px] rounded-[14px] bg-chip px-[13px] focus-within:outline-2 focus-within:outline-accent">
            <Icon name="magnifying-glass" size={18} className="shrink-0 text-ink2"/>
            <input
              ref={input}
              id={field}
              value={text}
              onChange={(event) => setText(event.target.value)}
              // A field of one line would run a pasted list's lines together.
              onPaste={(event) => {
                const pasted = event.clipboardData.getData("text");
                if (!/[\r\n]/.test(pasted)) return;
                event.preventDefault();
                const { selectionStart, selectionEnd } = event.currentTarget;
                setText(`${text.slice(0, selectionStart ?? text.length)}${pasted.split(/[\r\n]+/).map((line) => line.trim()).filter(Boolean).join(", ")}${text.slice(selectionEnd ?? text.length)}`);
              }}
              placeholder={goesIn ? "NieR, Persona" : t`spoilers, @account`}
              autoCapitalize="none"
              autoCorrect="off"
              enterKeyHint="done"
              className="min-h-11 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2"
            />
          </span>
          <button type="submit" disabled={busy} aria-busy={busy} className={`flex min-h-11 flex-none items-center gap-[7px] rounded-full px-4 text-[15px] font-semibold disabled:opacity-60 ${goesIn ? "bg-ink text-bg" : "bg-danger/13 text-[color-mix(in_oklab,var(--color-danger)_72%,var(--ink))]"}`}>
            <Icon name={goesIn ? "plus" : "prohibit"} size={16}/>{goesIn ? t`Add` : t`Keep out`}
          </button>
        </form>
        {typing && asked === typing && <PeopleFound key={asked} query={asked} onPick={pick}/>}
        <p role="status" className={`text-[14px] leading-[1.4] empty:hidden ${note?.wrong ? "text-danger" : "text-follow"}`}>{note?.text}{note?.undo && <button type="button" onClick={note.undo} className="-my-3 ml-1 min-h-11 px-2 font-semibold text-accent"><Trans>Undo</Trans></button>}</p>
        {goesIn && <div role="group" aria-label={t`Add more from`} className="flex flex-wrap gap-[7px]">
          {([["list", t`Lists`], ["pack", t`Starter packs`], ["community", t`Communities`]] as const).map(([type, label]) => <button key={type} type="button" onClick={() => onSources(type)} className="min-h-11 rounded-full border border-rule bg-surface px-3 text-[14px] font-semibold">{label}</button>)}
        </div>}
      </div>
      {rules[side].length > 0 && (
        <div role="list" aria-label={goesIn ? t`In this feed` : t`Keep out`} className={`flex gap-2 ${wrap ? "flex-wrap" : "no-scrollbar -mx-[18px] overflow-x-auto px-[18px] py-px"}`}>
          {rules[side].map((entry) => {
            const label = entryLabel(entry, people);
            return <EntryChip key={`${entry.type}:${entry.value}`} entry={entry} side={side} people={people} onRemove={() => remove(entry, label)} onMeaning={goesIn && entry.type === "word" ? () => setChoosing(entryKey(entry)) : undefined}/>;
          })}
        </div>
      )}
      {chosen && <MeaningSheet entry={chosen} rules={rules} onClose={() => setChoosing(null)} onChoose={(about) => {
        decided.add(entryKey(chosen));
        setNote(null);
        onChange((now) => withMeaning(now, chosen, about));
      }}/>}
      {goesIn && canBeTogether(rules) && <Together on={rules.together} places={hasCommunity(rules)} onChange={(together) => onChange((now) => ({ ...now, together }))}/>}
    </>
  );
}

/** With both names and people, or communities (`places`), in the feed: whether either is enough. */
function Together({ on, places, onChange }: { on: boolean; places: boolean; onChange: (on: boolean) => void }) {
  const choices: [boolean, string][] = [[false, places ? t`Either one` : t`Names or people`], [true, t`Both at once`]];
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label={t`What a post needs`} className="flex rounded-full bg-chip p-[3px]">
        {choices.map(([value, label]) => <button key={label} type="button" aria-pressed={on === value} onClick={() => onChange(value)} className={`min-h-11 min-w-0 flex-1 truncate rounded-full px-2 text-[14px] font-semibold ${on === value ? "bg-ink text-bg" : "text-ink"}`}>{label}</button>)}
      </div>
      <p className="text-[14px] leading-[1.4] text-ink2">{places
        ? on ? t`Only posts about these names from these people and communities.` : t`Posts about these names from anywhere, and everything from these people and communities.`
        : on ? t`Only posts about these names by these people.` : t`Posts about these names by anyone, and everything these people post.`}</p>
    </div>
  );
}
