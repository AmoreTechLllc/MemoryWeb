import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import { feedLoads, feedPath, type CustomFeed } from "../../lib/api/feeds";
import { prefetchKept } from "../../lib/api/kept";
import { cssImage } from "../../lib/cssImage";
import { previewSteps, type FeedPreview, type PreviewStep } from "../../lib/feedPreview";
import { feedMaker, feedMakerHandle, feedReach } from "../../lib/feedText";
import { go } from "../../lib/nav";
import { lineOf } from "../../lib/replyContext";
import { smallPicture } from "../../lib/smallPicture";
import { keptPreview, onHiddenChange, useFeedPreview, usePostPicture } from "../../lib/useFeedPreview";
import { useKept } from "../../lib/useKept";
import FeedPreviewViewer from "./FeedPreviewViewer";
import Slides from "./Slides";
import WholeHandle from "./WholeHandle";

export type Following = { uris: string[]; pending: string[]; toggle: (uri: string, follow: boolean) => void };

const open = (feed: CustomFeed) => go(feedPath(feed.uri));
/** Its posts are asked for as the finger goes down, so it opens to them. That names nobody: it may only be a scroll. */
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

/** Who made a feed: their picture, name and handle. The handle goes under the name where one line can't hold both. */
function Maker({ feed, size, stacked = false, className = "" }: { feed: CustomFeed; size: number; stacked?: boolean; className?: string }) {
  const handle = feedMakerHandle(feed);
  return (
    <span className={`flex min-w-0 items-center gap-1.5 ${className}`}>
      <Avatar name={feedMaker(feed)} src={feed.creator.avatarUrl ?? undefined} size={size}/>
      <span className={`min-w-0 leading-tight ${stacked ? "" : "flex flex-wrap items-baseline gap-x-1.5"}`}>
        {feed.creator.name ? <span className="block max-w-full truncate">{feed.creator.name}</span> : <WholeHandle handle={feedMaker(feed)} className="block"/>}
        {handle && <WholeHandle handle={handle} className="block text-[0.88em] font-normal tracking-tight opacity-80"/>}
      </span>
    </span>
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
          <Maker feed={feed} size={18} className="mt-0.5 text-[13px] text-ink2"/>
          <span className="block truncate text-[13px] text-ink2">{detail ?? feedReach(feed)}</span>
          {feed.description && <span className="block truncate text-[13px] text-ink2">{feed.description}</span>}
        </span>
      </button>
      <FollowFeedButton feed={feed} following={following} className="h-9 w-9 shrink-0 border border-rule"/>
    </div>
  );
}

const PILL_COLORS = ["#9a4a2c", "#4d6a62", "#755c70", "#5c6771", "#8a6a2f"];

/** One step of a tile's preview over what its post or topic shows. The feed's own picture needs nothing over it. */
function PreviewPanel({ feed, preview, shown, place, large }: { feed: CustomFeed; preview: FeedPreview; shown: PreviewStep; place: number; large: boolean }) {
  const entry = shown === "cover" || shown === "topics" ? null : shown;
  const picture = usePostPicture(entry?.post ?? null);
  if (shown === "cover") return null;
  const background = smallPicture(entry ? picture : preview.topicPicture) ?? feed.avatarUrl;
  const box = large ? "inset-x-0 top-13 gap-2 px-4" : "inset-0 gap-1.5 px-2.5 pb-5 pt-3";
  const kicker = `font-mono uppercase tracking-wider text-white/75 ${large ? "text-[10.5px]" : "max-w-[72px] text-[9.5px]"}`;
  const why = entry && { follow: large ? t`By someone you follow` : t`You follow`, popular: large ? t`Popular in this feed` : t`Popular`, new: large ? t`New in this feed` : t`New`, other: large ? t`In this feed` : t`A post` }[entry.why];
  return (
    <span className="absolute inset-0 bg-[#3a3733] bg-cover bg-center" style={{ backgroundImage: cssImage(background) }}>
      <span className="absolute inset-0" style={{ background: "linear-gradient(180deg,rgba(12,11,9,.6),rgba(12,11,9,.86))" }}/>
      {entry ? <span className={`absolute flex flex-col ${box}`}>
        <span className={`${kicker} truncate`}>{why}</span>
        <span className={`break-words font-serif ${large ? "line-clamp-4 text-[17px] leading-[1.34]" : "mt-2 line-clamp-3 text-[12.5px] leading-[1.28]"}`}>{lineOf(entry.post)}</span>
        <span className={`truncate font-semibold ${large ? "text-[12.5px]" : "mt-auto text-[11px]"}`}>{entry.post.author.name}</span>
      </span> : <span className={`absolute flex flex-col items-start ${large ? "" : "justify-center"} ${box}`}>
        <span className={kicker}>{large ? t`Trending in this feed` : t`Trending`}</span>
        {preview.topics.slice(0, large ? 4 : 3).map(({ name, hashtag }, index) => <span key={name} className={`max-w-full truncate rounded-full px-2 py-[3px] font-medium ${large ? "text-[11.5px]" : "text-[10.5px]"}`} style={{ background: PILL_COLORS[(index + place) % PILL_COLORS.length] }}>{hashtag ? "#" : ""}{name}</span>)}
      </span>}
    </span>
  );
}

/** What slides over a feed's picture while its tile steps through the feed (design: feed tiles, pvCard). */
function PreviewFace({ feed, preview, step, place, large = false }: { feed: CustomFeed; preview: FeedPreview; step: number; place: number; large?: boolean }) {
  const steps = previewSteps(preview);
  const at = step % steps.length;
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 text-left text-white">
      <Slides at={step}>{(index) => <PreviewPanel feed={feed} preview={preview} shown={steps[(index + steps.length) % steps.length]!} place={place} large={large}/>}</Slides>
      <span className={`absolute flex gap-[3px] ${large ? "left-1/2 top-[22px] -translate-x-1/2" : "bottom-[9px] left-2.5"}`}>{steps.map((_, index) => <span key={index} className={`h-1 rounded-sm transition-[width] duration-200 ${index === at ? "w-2.5 bg-white" : "w-1 bg-white/45"}`}/>)}</span>
    </span>
  );
}

type TileProps = { feed: CustomFeed; following: Following; /** Its place in the strip, so that neighbours show different things. */ place: number; onPreview: (preview: FeedPreview) => void };

function FeedTile({ feed, following, place, onPreview }: TileProps) {
  const tile = useRef<HTMLDivElement>(null);
  const { preview, step } = useFeedPreview(feed, tile, place);
  return (
    <article className="flex w-[132px] shrink-0 snap-start flex-col gap-2">
      <div ref={tile} className="relative aspect-square overflow-hidden rounded-[17px]">
        <button type="button" aria-label={preview ? t`Preview ${feed.name}` : t`Open ${feed.name}`} onPointerDown={() => ahead(feed)} onClick={() => (preview ? onPreview(preview) : open(feed))} className="absolute inset-0"><FeedPicture feed={feed} iconSize={34} className="h-full w-full"/>{preview && <PreviewFace feed={feed} preview={preview} step={step} place={place}/>}</button>
        <FollowFeedButton feed={feed} following={following} size={15} className="absolute right-2 top-2 h-8 w-8 bg-black/45 text-white backdrop-blur"/>
      </div>
      <button type="button" onPointerDown={() => ahead(feed)} onClick={() => open(feed)} className="px-0.5 text-left"><span className="line-clamp-2 block text-[14px] font-semibold leading-tight">{feed.name}</span><Maker feed={feed} size={24} stacked className="mt-1.5 text-[12px] text-ink2"/></button>
    </article>
  );
}

function FeedCard({ feed, following, place, onPreview, label }: TileProps & { label: string }) {
  const card = useRef<HTMLElement>(null);
  const { preview, step } = useFeedPreview(feed, card, place);
  const onCover = !preview || step % previewSteps(preview).length === 0;
  const image = cssImage(feed.avatarUrl);
  return (
    <article ref={card} className="relative flex h-[348px] w-[276px] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-[22px] bg-[#3a3733] bg-cover bg-center text-white shadow-lg" style={{ backgroundImage: `linear-gradient(180deg,rgba(12,11,9,.05) 20%,rgba(12,11,9,.9) 78%)${image ? `,${image}` : ""}` }}>
      <button type="button" aria-label={preview ? t`Preview ${feed.name}` : t`Open ${feed.name}`} onPointerDown={() => ahead(feed)} onClick={() => (preview ? onPreview(preview) : open(feed))} className="absolute inset-0">{preview && <PreviewFace feed={feed} preview={preview} step={step} place={place} large/>}</button>
      <span className="pointer-events-none absolute left-3 top-3 rounded-md bg-black/45 px-2 py-1 font-mono text-[9px] uppercase tracking-wider">{label}</span>
      <button type="button" onPointerDown={() => ahead(feed)} onClick={() => open(feed)} className="relative flex w-full flex-col text-left">
        <span className="px-4 font-mono text-[10px] uppercase tracking-wider text-white/85">{feedReach(feed)}</span>
        <span className="mt-2 line-clamp-2 px-4 font-serif text-[26px] font-semibold leading-tight">{feed.name}</span>
        {feed.description && onCover && <span className="mt-2 line-clamp-3 px-4 text-[13px] leading-snug text-white/85">{feed.description}</span>}
        <Maker feed={feed} size={26} className="px-4 pb-4 pt-3 text-xs font-semibold"/>
      </button>
      <FollowFeedButton feed={feed} following={following} size={17} className="absolute right-3 top-3 h-9 w-9 bg-black/35 backdrop-blur"/>
    </article>
  );
}

/** Feeds side by side; `label` makes them the large cards. A tap on one that has a preview opens it, and the preview goes on to the feeds beside it. */
export function FeedStrip({ feeds, following, label }: { feeds: CustomFeed[]; following: Following; label?: (feed: CustomFeed) => string }) {
  const [viewing, setViewing] = useState<{ entries: { feed: CustomFeed; preview: FeedPreview }[]; start: number } | null>(null);
  const close = useCallback(() => setViewing(null), []);
  // An open preview holds posts chosen before the change, so it closes rather than show what is hidden now.
  useEffect(() => onHiddenChange(close, close), [close]);
  const show = (tapped: CustomFeed, preview: FeedPreview) => {
    const entries = feeds.flatMap((feed) => {
      const its = feed.uri === tapped.uri ? preview : keptPreview(feed);
      return its ? [{ feed, preview: its }] : [];
    });
    setViewing({ entries, start: entries.findIndex(({ feed }) => feed.uri === tapped.uri) });
  };
  return (
    <>
      <div className="no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1">{feeds.map((feed, place) => {
        const tile = { feed, following, place: label ? place + 1 : place, onPreview: (preview: FeedPreview) => show(feed, preview) };
        return label ? <FeedCard key={feed.uri} {...tile} label={label(feed)}/> : <FeedTile key={feed.uri} {...tile}/>;
      })}</div>
      {viewing && <FeedPreviewViewer {...viewing} onClose={close}/>}
    </>
  );
}

/** A feed known only by its address, as a starter pack lists it: its name once that is read. Opens the feed. */
export function PackFeed({ uri, fallback }: { uri: string; fallback: string }) {
  const [feed] = useKept(feedLoads.info([uri])).value ?? [];
  return (
    <button type="button" onClick={() => go(feedPath(uri))} className="flex min-w-0 flex-1 items-center gap-3 text-left">
      <FeedPicture feed={feed ?? null} iconSize={18} className="h-10.5 w-10.5 flex-none rounded-[11px] border border-rule"/>
      <span className="min-w-0 flex-1"><span className={`block truncate text-[14px] font-semibold ${feed ? "" : "capitalize"}`}>{feed?.name ?? fallback}</span>{feed && <><Maker feed={feed} size={18} className="mt-0.5 text-[12.5px] text-ink2"/><span className="block truncate text-[12.5px] text-ink2">{feedReach(feed)}</span></>}</span>
    </button>
  );
}
