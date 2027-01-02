import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import { ownFeedPosts, type FeedPerson, type OwnFeed } from "../../lib/api/ownFeeds";
import { cssImage } from "../../lib/cssImage";
import { entryLabel, peopleIn, SOURCE_ICON, type People } from "../../lib/feedPeople";
import { isSource, type FeedEntry, type FeedSide } from "../../lib/feedRules";
import { initialsOf } from "../../lib/initials";
import { smallPicture } from "../../lib/smallPicture";
import { useKept } from "../../lib/useKept";

const CELLS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-2 [&>:first-child]:row-span-2", 4: "grid-cols-2" };

/** A feed's picture, made from up to four of the people in it. */
export function FeedMosaic({ people, className, iconSize = 24 }: { people: readonly FeedPerson[]; className: string; iconSize?: number }) {
  const shown = people.slice(0, 4);
  if (!shown.length) return <span aria-hidden="true" className={`grid place-items-center bg-chip text-ink2 ${className}`}><Icon name="rss" size={iconSize}/></span>;
  return (
    <span aria-hidden="true" className={`grid auto-rows-fr gap-px overflow-hidden bg-rule ${CELLS[shown.length]} ${className}`}>
      {shown.map(({ name, avatarUrl }, index) => (
        <span key={index} className="grid min-h-0 min-w-0 place-items-center bg-chip bg-cover bg-center font-mono text-[11px] font-medium text-ink2" style={{ backgroundImage: cssImage(smallPicture(avatarUrl ?? undefined)) }}>{!avatarUrl && initialsOf(name)}</span>
      ))}
    </span>
  );
}

/** The picture of a feed the account made: its own, or else one made from people. `live` reads its posts for it, which a long row of feeds does for the first few only. */
export function OwnFeedPicture({ feed, people, live, ...look }: { feed: OwnFeed; people: People; live: boolean; className: string; iconSize?: number }) {
  // One that can't be shown any more gives way to the people.
  const [broken, setBroken] = useState<string | null>(null);
  if (feed.avatarUrl && feed.avatarUrl !== broken) return <img src={feed.avatarUrl} alt="" onError={() => setBroken(feed.avatarUrl)} className={`bg-chip object-cover ${look.className}`}/>;
  return live ? <LivePicture feed={feed} people={people} {...look}/> : <FeedMosaic people={peopleIn(feed.include, people, [])} {...look}/>;
}

function LivePicture({ feed, people, ...look }: { feed: OwnFeed; people: People; className: string; iconSize?: number }) {
  const posts = useKept(ownFeedPosts(feed)).value?.posts ?? [];
  return <FeedMosaic people={peopleIn(feed.include, people, posts)} {...look}/>;
}

/** One thing in a feed or kept out of it. A word stands for its hashtag too, a phrase for its words in that order. */
export function EntryChip({ entry, side, people, onRemove }: { entry: FeedEntry; side: FeedSide; people: People; onRemove?: () => void }) {
  const label = entryLabel(entry, people);
  const phrase = entry.type === "word" && side === "exclude" && /\s/.test(entry.value);
  return (
    <span role="listitem" className={`flex min-h-11 max-w-full flex-none items-center gap-[7px] rounded-full pl-3 text-[15px] font-semibold ${onRemove ? "" : "pr-3.5"} ${side === "include" ? "border border-rule bg-surface text-ink" : "bg-danger/13 text-[color-mix(in_oklab,var(--color-danger)_72%,var(--ink))]"}`}>
      {entry.type === "account" ? <span aria-hidden="true" className="flex"><Avatar name={label} src={people.get(entry.value)?.avatarUrl ?? undefined} size={24}/></span> : <Icon name={isSource(entry) ? SOURCE_ICON[entry.type] : phrase ? "chat-teardrop-text" : "hash"} size={15} className="shrink-0"/>}
      <span className="min-w-0 truncate">{label}</span>
      {onRemove && <button type="button" aria-label={t`Remove ${label}`} onClick={onRemove} className="grid h-11 w-10 shrink-0 place-items-center opacity-80"><Icon name="x" size={14}/></button>}
    </span>
  );
}

/** A small window over the page that asks before something is lost. */
export function AskFirst({ title, detail, stay, leave, busy = false, onStay, onLeave }: { title: string; detail?: string; stay: string; leave: string; busy?: boolean; onStay: () => void; onLeave: () => void }) {
  return createPortal(
    <div className="fixed inset-0 z-[11000] flex items-center justify-center bg-black/45 px-[34px]" role="presentation" onClick={onStay}>
      <section role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === "Escape") onStay(); }} className="w-full max-w-[320px] rounded-[24px] border border-rule bg-surface p-3 text-ink shadow-2xl">
        <h2 className="px-2 pt-3 text-center font-serif text-[19px] font-semibold">{title}</h2>
        {detail && <p className="px-3 pt-1.5 text-center text-[13px] leading-relaxed text-ink2">{detail}</p>}
        <div className="mt-3 flex flex-col items-center gap-1.5 rounded-[18px] bg-tint p-2">
          <button type="button" autoFocus onClick={onStay} className="min-h-11 w-full max-w-[210px] rounded-full border border-rule bg-surface text-[14px] font-semibold">{stay}</button>
          <button type="button" disabled={busy} onClick={onLeave} className="min-h-11 w-full max-w-[210px] rounded-full text-[14px] font-semibold text-danger disabled:opacity-60">{leave}</button>
        </div>
      </section>
    </div>,
    document.body,
  );
}

/** Says that a list, starter pack or community of the feed is missing from what is shown. */
export const CantBeRead = ({ name }: { name: string }) => <p role="status" className="flex items-start gap-2 text-[14px] leading-[1.4] text-ink2"><Icon name="warning" size={17} className="mt-px shrink-0"/><span><Trans>{name} can’t be read right now, so its posts are missing here.</Trans></span></p>;

export const OnlyYou = ({ children }: { children?: ReactNode }) => <span className="inline-flex items-center gap-1.5 text-[14px] leading-tight text-ink2"><Icon name="lock-key" size={15}/>{children ?? <Trans>Only you can see it</Trans>}</span>;
