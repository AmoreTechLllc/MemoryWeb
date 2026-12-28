import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import Avatar from "./ui/Avatar";
import Icon from "./ui/Icon";
import { feedLoads, feedPath } from "../lib/api/feeds";
import { cssImage } from "../lib/cssImage";
import { feedMaker, feedMakerHandle, feedReach } from "../lib/feedText";
import { go } from "../lib/nav";
import { useKept } from "../lib/useKept";
import WholeHandle from "../features/feeds/WholeHandle";

/** The feed a post shares, in a card inside the post. A tap opens the feed. */
export default function SharedFeed({ uri, className = "" }: { uri: string; className?: string }) {
  const { value, error, retry } = useKept(feedLoads.info([uri]));
  const feed = value?.[0];
  const box = `rounded-[14px] border border-rule ${className}`;
  if (!feed) return (
    <div className={`${box} flex min-h-[76px] items-center gap-2 bg-chip/50 px-3.5 py-3 text-[13px] text-ink2`}>
      <Icon name="rss" size={15} className="shrink-0"/>
      {error ? <><Trans>The feed didn’t load.</Trans><button type="button" onClick={(event) => { event.stopPropagation(); retry(); }} className="min-h-9 font-semibold text-accent"><Trans>Try again</Trans></button></> : value ? t`This feed isn’t available` : t`Loading the feed…`}
    </div>
  );
  const picture = cssImage(feed.avatarUrl);
  const handle = feedMakerHandle(feed);
  return (
    <button type="button" aria-label={t`Open the feed ${feed.name}`} onClick={(event) => { event.stopPropagation(); go(feedPath(feed.uri)); }} className={`${box} flex min-w-0 items-start gap-3 bg-surface px-3.5 py-3 text-left text-ink`}>
      <span className="grid h-13 w-13 shrink-0 place-items-center overflow-hidden rounded-xl bg-chip bg-cover bg-center text-ink2" style={{ backgroundImage: picture }}>{!picture && <Icon name="rss" size={22}/>}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-[10px] uppercase tracking-wider text-ink2"><Trans>Feed · {feedReach(feed)}</Trans></span>
        <span className="mt-0.5 block text-[15px] font-semibold leading-tight [overflow-wrap:anywhere]">{feed.name}</span>
        <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[12.5px] leading-tight text-ink2">
          <Avatar name={feedMaker(feed)} src={feed.creator.avatarUrl ?? undefined} size={18}/>
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
            {feed.creator.name ? <span className="block max-w-full truncate">{feed.creator.name}</span> : <WholeHandle handle={feedMaker(feed)} className="block"/>}
            {handle && <WholeHandle handle={handle} className="block text-[0.9em] opacity-80"/>}
          </span>
        </span>
        {feed.description && <span className="mt-1.5 line-clamp-2 break-words text-[13px] leading-snug text-ink2">{feed.description}</span>}
      </span>
    </button>
  );
}
