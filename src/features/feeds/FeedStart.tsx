import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import Icon from "../../components/ui/Icon";
import { useFollowedHashtags } from "../../lib/api/followedHashtags";
import { searchFeeds } from "../../lib/api/feeds";
import { typedParts, WORD_MAX } from "../../lib/feedRules";
import { useLoaded } from "../../lib/useKept";
import { usePinnedFeeds } from "../../lib/usePinnedFeeds";
import { FeedRow, Note } from "./FeedParts";

const TYPING_PAUSE_MS = 350;
const MOST_FOUND = 3;
const HEADING = "text-[19px] font-bold tracking-[-0.3px]";

/** Feeds that others made about it: following one may be all that is wanted. */
function AlreadyMade({ about }: { about: string }) {
  const found = useLoaded(about, (signal) => searchFeeds(about, null, signal));
  const { followed, pending, error, follow } = usePinnedFeeds();
  const feeds = found.value?.feeds.slice(0, MOST_FOUND) ?? [];
  if (found.value && !feeds.length) return null;
  return (
    <section>
      <h2 className={HEADING}><Trans>Already made</Trans></h2>
      {error && <p role="alert" className="mt-2 text-[13px] text-danger">{error}</p>}
      <div className="-mx-[18px] mt-2 divide-y divide-rule">
        {feeds.map((feed) => <FeedRow key={feed.uri} feed={feed} following={{ uris: followed, pending, toggle: (uri, on) => void follow(uri, on) }}/>)}
        {!found.value && <div className="px-0.5"><Note onRetry={found.error ? found.retry : undefined}>{found.error ?? t`Looking for feeds about it…`}</Note></div>}
      </div>
    </section>
  );
}

/** The first step: what the feed is about. */
export default function FeedStart({ about, onAbout, onTopic }: { about: string; onAbout: (about: string) => void; onTopic: (tag: string) => void }) {
  const { tags } = useFollowedHashtags();
  const [topicsOpen, setTopicsOpen] = useState(false);
  const wanted = typedParts(about).words[0] ?? "";
  const [settled, setSettled] = useState(wanted);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(wanted), TYPING_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [wanted]);
  const [first, second] = tags;
  const more = tags.length - 2;
  return (
    <>
      <header>
        <h1 className="text-[31px] font-bold leading-[1.1] tracking-[-0.8px]"><Trans>Make a feed.</Trans></h1>
        <p className="mt-2 text-[15px] leading-[1.45] text-ink2"><Trans>Say what it’s about. Someone may already have made it.</Trans></p>
      </header>
      <label className="flex min-h-12 items-center gap-[9px] rounded-[14px] bg-chip px-[13px] focus-within:outline-2 focus-within:outline-accent">
        <Icon name="magnifying-glass" size={18} className="shrink-0 text-ink2"/>
        <input value={about} maxLength={WORD_MAX} onChange={(event) => onAbout(event.target.value)} aria-label={t`What it’s about`} placeholder={t`A game, a team, a place…`} enterKeyHint="go" className="min-h-11 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink2"/>
      </label>
      {[...settled].length > 1 && settled === wanted && <AlreadyMade key={settled} about={settled}/>}
      {tags.length > 0 && (
        <section>
          <h2 className={HEADING}><Trans>Or start from</Trans></h2>
          <button type="button" aria-expanded={topicsOpen} onClick={() => setTopicsOpen(!topicsOpen)} className="mt-2.5 flex min-h-[58px] w-full items-center gap-[13px] border-t border-rule py-1.5 text-left">
            <Icon name="hash" size={21} className="shrink-0"/>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold"><Trans>A topic you follow</Trans></span>
              <span className="block truncate text-[13px] leading-[1.4] text-ink2">{!second ? `#${first}` : more > 0 ? t`#${first}, #${second} and ${more} more` : t`#${first} and #${second}`}</span>
            </span>
            <Icon name={topicsOpen ? "caret-down" : "caret-right"} size={15} className="shrink-0 text-ink2"/>
          </button>
          {topicsOpen && <div className="flex flex-wrap gap-2 pt-1.5">{tags.map((tag) => <button key={tag} type="button" onClick={() => onTopic(tag)} className="min-h-11 max-w-full truncate rounded-full border border-rule bg-surface px-3.5 text-[15px] font-semibold">#{tag}</button>)}</div>}
        </section>
      )}
    </>
  );
}
