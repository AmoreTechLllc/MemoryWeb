import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import Icon from "../../components/ui/Icon";
import { feedLoads, feedPath, type CustomFeed } from "../../lib/api/feeds";
import { prefetchKept } from "../../lib/api/kept";
import { cssImage } from "../../lib/cssImage";
import { feedMaker, feedReach } from "../../lib/feedText";
import { go } from "../../lib/nav";
import { useKept } from "../../lib/useKept";

export type Following = { uris: string[]; pending: string[]; toggle: (uri: string, follow: boolean) => void };

const open = (feed: CustomFeed) => go(feedPath(feed.uri));
/** Its posts are asked for as the finger goes down, so it opens to them. */
const ahead = (feed: CustomFeed) => prefetchKept([feedLoads.posts(feed.uri, false)]);

export function Note({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <p role="status" className="px-4 py-5 text-[13.5px] leading-relaxed text-ink2">
      {children}
      {onRetry && <button type="button" onClick={onRetry} className="ml-2 font-semibold text-accent"><Trans>Try again</Trans></button>}
    </p>
  );
}

/** A feed's picture, filling the box it is given; its icon where it has none. */
export function FeedPicture({ feed, className, iconSize = 22 }: { feed: Pick<CustomFeed, "avatarUrl"> | null; className: string; iconSize?: number }) {
  const image = cssImage(feed?.avatarUrl);
  return <span className={`grid place-items-center overflow-hidden bg-chip bg-cover bg-center text-ink2 ${className}`} style={{ backgroundImage: image }}>{!image && <Icon name="rss" size={iconSize}/>}</span>;
}

export function FollowFeedButton({ feed, following, className, size = 16 }: { feed: CustomFeed; following: Following; className: string; size?: number }) {
  const followed = following.uris.includes(feed.uri);
  return (
    <button type="button" aria-label={`${followed ? t`Unfollow` : t`Follow`} ${feed.name}`} aria-pressed={followed} disabled={following.pending.includes(feed.uri)} onClick={() => following.toggle(feed.uri, !followed)} className={`grid place-items-center rounded-full disabled:opacity-60 ${className}`}>
      <Icon name={followed ? "check" : "plus"} size={size}/>
    </button>
  );
}

export function FeedRow({ feed, place, detail, following }: { feed: CustomFeed; place?: number; detail?: string; following: Following }) {
  return (
    <div className="flex min-h-16 items-center gap-3 px-4 py-2.5">
      {place !== undefined && <span className="w-4 shrink-0 text-center font-mono text-xs text-ink2">{place}</span>}
      <button type="button" onPointerDown={() => ahead(feed)} onClick={() => open(feed)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <FeedPicture feed={feed} className="h-13 w-13 shrink-0 rounded-xl"/>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{feed.name}</span>
          <span className="block truncate text-[13px] text-ink2">{feedMaker(feed)} · {detail ?? feedReach(feed)}</span>
          {feed.description && <span className="block truncate text-[13px] text-ink2">{feed.description}</span>}
        </span>
      </button>
      <FollowFeedButton feed={feed} following={following} className="h-9 w-9 shrink-0 border border-rule"/>
    </div>
  );
}

export function FeedTile({ feed, following }: { feed: CustomFeed; following: Following }) {
  return (
    <article className="flex w-[132px] shrink-0 snap-start flex-col gap-2">
      <div className="relative aspect-square overflow-hidden rounded-[17px]">
        <button type="button" aria-label={t`Open ${feed.name}`} onPointerDown={() => ahead(feed)} onClick={() => open(feed)} className="absolute inset-0"><FeedPicture feed={feed} iconSize={34} className="h-full w-full"/></button>
        <FollowFeedButton feed={feed} following={following} size={15} className="absolute right-2 top-2 h-8 w-8 bg-black/45 text-white backdrop-blur"/>
      </div>
      <button type="button" onPointerDown={() => ahead(feed)} onClick={() => open(feed)} className="px-0.5 text-left"><span className="line-clamp-2 block text-[14px] font-semibold leading-tight">{feed.name}</span><span className="mt-0.5 block truncate text-[12px] text-ink2">{feedMaker(feed)}</span></button>
    </article>
  );
}

export function FeedCard({ feed, label, following }: { feed: CustomFeed; label: string; following: Following }) {
  const image = cssImage(feed.avatarUrl);
  return (
    <article className="relative flex h-[348px] w-[276px] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-[22px] bg-[#3a3733] bg-cover bg-center text-white shadow-lg" style={{ backgroundImage: `linear-gradient(180deg,rgba(12,11,9,.05) 20%,rgba(12,11,9,.9) 78%)${image ? `,${image}` : ""}` }}>
      <span className="absolute left-3 top-3 rounded-md bg-black/45 px-2 py-1 font-mono text-[9px] uppercase tracking-wider">{label}</span>
      <button type="button" onPointerDown={() => ahead(feed)} onClick={() => open(feed)} className="flex h-full w-full flex-col justify-end text-left">
        <span className="px-4 font-mono text-[10px] uppercase tracking-wider text-white/85">{feedReach(feed)}</span>
        <span className="mt-2 line-clamp-2 px-4 font-serif text-[26px] font-semibold leading-tight">{feed.name}</span>
        {feed.description && <span className="mt-2 line-clamp-3 px-4 text-[13px] leading-snug text-white/85">{feed.description}</span>}
        <span className="truncate px-4 pb-4 pt-3 text-xs font-semibold">{feedMaker(feed)}</span>
      </button>
      <FollowFeedButton feed={feed} following={following} size={17} className="absolute right-3 top-3 h-9 w-9 bg-black/35 backdrop-blur"/>
    </article>
  );
}

/** A feed known only by its address, as a starter pack lists it: its name once that is read. Opens the feed. */
export function PackFeed({ uri, fallback }: { uri: string; fallback: string }) {
  const [feed] = useKept(feedLoads.info([uri])).value ?? [];
  return (
    <button type="button" onClick={() => go(feedPath(uri))} className="flex min-w-0 flex-1 items-center gap-3 text-left">
      <FeedPicture feed={feed ?? null} iconSize={18} className="h-10.5 w-10.5 flex-none rounded-[11px] border border-rule"/>
      <span className="min-w-0 flex-1"><span className={`block truncate text-[14px] font-semibold ${feed ? "" : "capitalize"}`}>{feed?.name ?? fallback}</span>{feed && <span className="block truncate text-[12.5px] text-ink2">{feedMaker(feed)} · {feedReach(feed)}</span>}</span>
    </button>
  );
}
