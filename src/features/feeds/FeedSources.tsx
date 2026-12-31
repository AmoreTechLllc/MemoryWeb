import { plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState, type ReactNode } from "react";
import Icon from "../../components/ui/Icon";
import { findSources, type FoundSource } from "../../lib/api/ownFeeds";
import { cssImage } from "../../lib/cssImage";
import { SOURCE_ICON, sourceKind } from "../../lib/feedPeople";
import { addEntries, ENTRIES_MAX, entryKey, SOURCES_MAX, sourcesIn, withoutEntry, type FeedRules, type SourceEntry } from "../../lib/feedRules";
import { peopleCount } from "../../lib/i18n/counts";
import { smallPicture } from "../../lib/smallPicture";
import { useLoaded } from "../../lib/useKept";
import { Note } from "./FeedParts";

const TYPING_PAUSE_MS = 350;
const entryOf = ({ type, value, name }: FoundSource): SourceEntry => ({ type, value, name });

/** What each kind says. In a function, so that it follows the language. */
const wordsFor = (type: SourceEntry["type"]) => ({
  list: { many: t`Lists`, title: t`Add a list.`, detail: t`The feed takes in everyone in it, and keeps up when people join or leave.`, label: t`An @account or a link to a list`, hint: t`@account, or paste a link`, yours: t`Yours`, nothing: t`None of your lists has that name. For someone else’s, type their @account or paste the link.`, none: t`You have no public lists yet. Type an @account to see theirs, or paste a link.` },
  pack: { many: t`Starter packs`, title: t`Add a starter pack.`, detail: t`The feed takes in everyone in it, and keeps up when people join or leave.`, label: t`A name, an @account or a link to a starter pack`, hint: t`Search, @account or link`, yours: t`Yours`, nothing: t`No starter pack found.`, none: t`You have no starter packs yet. Search for one, or paste a link.` },
  community: { many: t`Communities`, title: t`Add a community.`, detail: t`The feed takes in what people post to it, on Lemmy, PieFed and other fediverse servers.`, label: t`A name, an address or a link to a community`, hint: t`Search, or paste a link`, yours: t`You follow`, nothing: t`No community found.`, none: t`You follow no communities yet. Search for one, or paste a link.` },
})[type];

/** Picks lists, starter packs or communities for the feed. What is picked is in it at once, and one tap takes it out. */
export default function FeedSources({ type, rules, onType, onChange }: { type: SourceEntry["type"]; rules: FeedRules; onType: (type: SourceEntry["type"]) => void; onChange: (change: (rules: FeedRules) => FeedRules) => void }) {
  const [text, setText] = useState("");
  const typed = text.trim();
  const [asked, setAsked] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setAsked(typed), typed ? TYPING_PAUSE_MS : 0);
    return () => window.clearTimeout(timer);
  }, [typed]);
  const words = wordsFor(type);
  const kinds = ["list", "pack", "community"] as const;
  return (
    <>
      <header>
        <h1 className="text-[31px] font-bold leading-[1.1] tracking-[-0.8px]">{words.title}</h1>
        <p className="mt-2 text-[15px] leading-[1.45] text-ink2">{words.detail}</p>
      </header>
      <div role="group" aria-label={t`Kind`} className="flex flex-wrap gap-[7px]">
        {kinds.map((value) => <button key={value} type="button" aria-pressed={type === value} onClick={() => onType(value)} className={`min-h-11 rounded-full border px-3 text-[14px] font-semibold ${type === value ? "border-transparent bg-ink text-bg" : "border-rule bg-surface text-ink"}`}>{wordsFor(value).many}</button>)}
      </div>
      <label className="flex min-h-12 items-center gap-[9px] rounded-[14px] bg-chip px-[13px] focus-within:outline-2 focus-within:outline-accent">
        <Icon name="magnifying-glass" size={18} className="shrink-0 text-ink2"/>
        <input value={text} maxLength={2048} onChange={(event) => setText(event.target.value)} aria-label={words.label} placeholder={words.hint} autoCapitalize="none" autoCorrect="off" enterKeyHint="search" className="min-h-11 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2"/>
        {text && <button type="button" aria-label={t`Clear`} onClick={() => setText("")} className="-mr-2 grid h-11 w-10 shrink-0 place-items-center text-ink2"><Icon name="x" size={15}/></button>}
      </label>
      <Found key={`${type} ${asked}`} type={type} asked={asked} rules={rules} onChange={onChange}/>
    </>
  );
}

function Found({ type, asked, rules, onChange }: { type: SourceEntry["type"]; asked: string; rules: FeedRules; onChange: (change: (rules: FeedRules) => FeedRules) => void }) {
  const words = wordsFor(type);
  const { value, error, retry } = useLoaded(`${type} ${asked}`, (signal) => findSources(type, asked, signal));
  // Those in the feed stay in reach here, also when nothing found names them.
  const inFeed = sourcesIn(rules).filter((entry) => entry.type === type);
  const has = new Set(sourcesIn(rules).map(entryKey));
  const [shownFirst] = useState(inFeed);
  const found = value ?? [];
  const known = new Set(found.map((source) => entryKey(entryOf(source))));
  const before: FoundSource[] = asked ? [] : shownFirst.filter((entry) => !known.has(entryKey(entry))).map((entry) => ({ ...entry, name: entry.name ?? "", by: null, avatar: null, members: null }));
  const noMore = rules.include.length >= ENTRIES_MAX;
  const full = noMore || has.size >= SOURCES_MAX;
  const row = (source: FoundSource) => {
    const entry = entryOf(source);
    const added = has.has(entryKey(entry));
    const name = source.name || sourceKind(source.type);
    const facts = [source.by, source.members !== null && peopleCount(source.members)].filter(Boolean).join(" · ");
    return (
      <li key={entryKey(entry)} className="flex min-h-[74px] items-center gap-3 border-b border-rule py-2.5 last:border-0">
        {source.avatar ? <span aria-hidden="true" className="h-11 w-11 shrink-0 rounded-[11px] border border-rule bg-cover bg-center" style={{ backgroundImage: cssImage(smallPicture(source.avatar)) }}/>
          : <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[11px] border border-rule bg-chip text-ink2"><Icon name={SOURCE_ICON[source.type]} size={20}/></span>}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words font-serif text-[18px] font-semibold leading-[1.2] tracking-[-0.2px]">{name}</span>
          {facts && <span className="mt-0.5 block break-words text-[13px] leading-[1.35] text-ink2">{facts}</span>}
        </span>
        <button
          type="button"
          aria-pressed={added}
          aria-label={added ? t`Remove ${name}` : t`Add ${name}`}
          disabled={!added && full}
          onClick={() => onChange((now) => (added ? withoutEntry(now, "include", entry) : addEntries(now, "include", [entry]).rules))}
          className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[14px] font-semibold disabled:opacity-45 ${added ? "border-transparent bg-follow-bg text-follow" : "border-rule bg-surface text-ink"}`}
        >{added && <Icon name="check" size={14}/>}{added ? t`Added` : t`Add`}</button>
      </li>
    );
  };
  return (
    <section aria-label={words.many} className="-mt-1 flex flex-col gap-1">
      {full && <p role="status" className="pb-1 text-[14px] leading-[1.4] text-ink2">{noMore ? t`This feed is full. Take something out to add more.` : plural(SOURCES_MAX, { one: "A feed has room for # list, starter pack or community.", other: "A feed has room for # lists, starter packs and communities." })}</p>}
      {before.length > 0 && <><Heading><Trans>In this feed</Trans></Heading><ul>{before.map(row)}</ul></>}
      {found.length > 0 && <>{!asked && <Heading>{words.yours}</Heading>}<ul>{found.map(row)}</ul></>}
      {error ? <div className="-mx-4"><Note onRetry={retry}>{error}</Note></div>
        : !value ? <p role="status" className="text-[15px] text-ink2"><Trans>Looking…</Trans></p>
        : !found.length && <p role="status" className="text-[15px] leading-[1.45] text-ink2">{!asked ? words.none : type === "list" && /^@/.test(asked) ? t`They have no public lists.` : words.nothing}</p>}
    </section>
  );
}

const Heading = ({ children }: { children: ReactNode }) => <h2 className="text-[19px] font-bold tracking-[-0.3px]">{children}</h2>;
