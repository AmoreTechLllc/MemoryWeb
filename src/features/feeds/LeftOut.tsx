import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import { fetchLeftOut, type LeftOut as LeftOutPosts } from "../../lib/api/ownFeeds";
import { entryLabel, type People } from "../../lib/feedPeople";
import { entryKey, putBack, withMeaning, withoutEntry, type FeedEntry, type FeedRules, type WordEntry } from "../../lib/feedRules";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import { openPost } from "../../lib/nav";
import { useLoaded } from "../../lib/useKept";
import { FILTERED_AS } from "../../lib/useFeedPreview";
import { Note } from "./FeedParts";
import MeaningSheet from "./MeaningSheet";

/** What fits the feed and is kept out of it, each post with what does that and a way to stop it. */
export default function LeftOut({ rules, decided, people, onChange }: { rules: FeedRules; /** Words whose meaning was chosen by hand. */ decided: Set<string>; people: People; onChange: (change: (rules: FeedRules) => FeedRules) => void }) {
  const key = JSON.stringify([rules.include, rules.exclude, rules.together]);
  const { value, error, retry } = useLoaded(key, () => fetchLeftOut(rules));
  // What was there stays while the list is read again without what was just let in.
  const [last, setLast] = useState<LeftOutPosts | null>(null);
  if (value && value !== last) setLast(value);
  const [grown, setGrown] = useState<{ of: LeftOutPosts; posts: LeftOutPosts["posts"]; nextCursor: string | null } | null>(null);
  const [more, setMore] = useState<"idle" | "busy" | "failed">("idle");
  const [allowed, setAllowed] = useState<{ entry: FeedEntry; at: number } | null>(null);
  const undo = useRef<HTMLButtonElement>(null);
  // The button that was pressed goes away with its post.
  useEffect(() => { if (allowed) undo.current?.focus({ preventScroll: true }); }, [allowed]);

  const first = value ?? last;
  const page = first && (grown?.of === first ? grown : first);
  const [choosing, setChoosing] = useState<string | null>(null);
  const chosen = rules.include.find((entry): entry is WordEntry => entry.type === "word" && entryKey(entry) === choosing);
  /** What a word that goes in has to mean, when the post says it and isn't clearly about that. */
  const meantOf = (entry: FeedEntry) => (entry.type === "word" ? entry.about : undefined);
  const stillOut = (entry: FeedEntry) => meantOf(entry) ? rules.include.some((other) => entryKey(other) === entryKey(entry) && meantOf(other)?.id === meantOf(entry)!.id) : rules.exclude.some(({ type, value: its }) => type === entry.type && its === entry.value);
  const seen = new Set<string>();
  const shown = (page?.posts ?? [])
    .filter(({ post, by }) => stillOut(by) && !seen.has(post.id) && Boolean(seen.add(post.id)))
    .map((one) => ({ ...one, filter: matchedKeywordFilter(one.post, FILTERED_AS) })).filter(({ filter }) => filter?.action !== "drop");

  const loadMore = async () => {
    if (!first || !page?.nextCursor || more === "busy") return;
    setMore("busy");
    try {
      const next = await fetchLeftOut(rules, page.nextCursor);
      setGrown({ of: first, posts: [...page.posts, ...next.posts], nextCursor: next.nextCursor });
      setMore("idle");
    } catch {
      setMore("failed");
    }
  };
  const allow = (entry: FeedEntry) => {
    const at = rules.exclude.findIndex(({ type, value: its }) => type === entry.type && its === entry.value);
    onChange((now) => withoutEntry(now, "exclude", entry));
    setAllowed({ entry: rules.exclude[at] ?? entry, at });
  };

  return (
    <div className="mx-auto flex w-full max-w-[620px] flex-col gap-5">
      <header>
        <h1 className="text-[31px] font-bold leading-[1.1] tracking-[-0.8px]"><Trans>Left out.</Trans></h1>
        <p className="mt-2 text-[15px] leading-[1.45] text-ink2"><Trans>These posts have what your feed looks for, but something you keep out is in them, or they aren’t clearly about it.</Trans></p>
      </header>
      <p role="status" className="text-[14px] leading-[1.4] text-follow empty:hidden">{allowed && <>{t`${entryLabel(allowed.entry, people)} can come in again.`}<button ref={undo} type="button" onClick={() => { onChange((now) => putBack(now, "exclude", allowed.entry, allowed.at)); setAllowed(null); }} className="-my-3 ml-1 min-h-11 px-2 font-semibold text-accent"><Trans>Undo</Trans></button></>}</p>
      {error ? <div className="-mx-4"><Note onRetry={retry}>{error}</Note></div>
        : shown.length ? <div aria-busy={!value} className="-mx-[18px]"><PostList>{shown.map(({ post, by, filter }) => {
          const label = entryLabel(by, people);
          const meant = meantOf(by)?.name;
          return (
            <div key={post.id} data-post-row>
              <PostCard post={post} keywordFilter={filter} filterContext={FILTERED_AS} onOpen={() => openPost(post)}/>
              <div className="flex items-center justify-between gap-3 px-5 pb-4 pt-1">
                <span className="min-w-0 break-words text-[13.5px] font-semibold leading-[1.35] text-ink2">{meant ? <Trans>Not clearly about {meant}</Trans> : by.type === "word" ? <Trans>You keep out “{label}”</Trans> : <Trans>You keep out {label}</Trans>}</span>
                {meant ? <button type="button" aria-haspopup="dialog" onClick={() => setChoosing(entryKey(by))} className="min-h-11 max-w-[50%] shrink-0 truncate rounded-full border border-rule bg-surface px-4 text-[14px] font-semibold">{t`Which ${label}?`}</button>
                  : <button type="button" aria-label={t`Stop keeping out ${label}`} onClick={() => allow(by)} className="min-h-11 shrink-0 rounded-full border border-rule bg-surface px-4 text-[14px] font-semibold"><Trans>Let in</Trans></button>}
              </div>
            </div>
          );
        })}</PostList></div>
        : !page || (!value && !error) ? <p role="status" className="text-[15px] text-ink2"><Trans>Looking for posts…</Trans></p>
        : <p className="text-[15px] leading-[1.45] text-ink2">{page.nextCursor ? t`Nothing left out lately.` : t`Nothing is left out.`}</p>}
      {chosen && <MeaningSheet entry={chosen} rules={rules} onClose={() => setChoosing(null)} onChoose={(about) => {
        decided.add(entryKey(chosen));
        onChange((now) => withMeaning(now, chosen, about));
      }}/>}
      {value && page?.nextCursor && <button type="button" disabled={more === "busy"} onClick={() => void loadMore()} className="min-h-11 self-center px-4 text-[14px] font-semibold text-accent disabled:opacity-60">{more === "busy" ? t`Loading…` : more === "failed" ? t`Didn’t load. Try again` : shown.length ? t`Show more` : t`Look further back`}</button>}
    </div>
  );
}
