import { isInCommunity } from "../../lib/community";
import InYourLanguage from "../../components/InYourLanguage";
import { enoughToTranslate } from "../../lib/translation/languages";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useMemo, useRef, useState } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import { LabelCover, LabelWhySheet } from "../../components/ContentLabels";
import { KeywordFilterCover } from "../../components/KeywordFilterCover";
import MediaCover from "../../components/MediaCover";
import VideoPlayer from "../../components/VideoPlayer";
import { type ClipSource, LIVE_FEED_TABS } from "../../lib/api/feed";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import type { Post } from "../../lib/api/types";
import { useEngagement } from "../../lib/engagement";
import { leaves, useLeavingVersion } from "../../lib/leaving";
import { dropsPost } from "../../lib/keywordFilters";
import { blursAuthor, spoilerRuns } from "../../lib/moderationView";
import { go, goBackToOpener, openPost, postPage } from "../../lib/nav";
import { getPlatform } from "../../lib/platform";
import { useOnScreen } from "../../lib/useOnScreen";
import { useSavedPost } from "../../lib/savedPosts";
import { coversPost, useKeywordFilter } from "../../lib/useKeywordFilter";
import { useCheckNow } from "../../lib/mediaChecks";
import { usePostWarnings } from "../../lib/usePostWarnings";
import PostAbove from "../../components/PostAbove";
import PostMenu from "../../components/PostMenu";
import ReplyTo from "../../components/ReplyTo";
import { wordsOf } from "../../lib/replyContext";
import { fitsClips, noteLength } from "./clipLength";
import NextClip from "./NextClip";
import { useClipFeed } from "./useClipFeed";
import { READY, useClipOrder } from "./useClipOrder";
import { LEARNING, leftSoon, noteSeen, noteTap, noteWatching, setClipLearning, watchedEnough } from "../../lib/clipTaste";
import { useStoredOn } from "../../lib/settings";
import { compact } from "../../lib/i18n/format";

const FEEDS = LIVE_FEED_TABS.filter((tab) => !tab.comingSoon);
/** The next videos are looked for this many before the last one. */
const AHEAD = 2;
const PILL = "border border-white/15 bg-black/40 backdrop-blur-md";
/** The feeds ordered by taste. Following and the networks' own stay newest first. */
const TASTED = new Set(["foryou", "everything"]);
/** How long a clip gone back to has to play before that says something for it. */
const BACK_SECONDS = 2;
/** Where the feed's keyword filters apply, as on Home. */
const contextOf = (feed: string) => (feed === "following" || feed === "foryou" ? "Home feed" : "Subscribed feeds");

/** A post's page on its own network, to share. */
function shareAddress(post: Post): string | null {
  const uri = post.live?.uri ?? "";
  const at = /^at:\/\/(did:[^/]+)\/app\.bsky\.feed\.post\/([^/]+)$/.exec(uri);
  if (at) return `https://bsky.app/profile/${at[1]}/post/${at[2]}`;
  return /^https?:\/\//.test(uri) ? uri : null;
}

/** Clips for a signed-in account, one at a time: the videos in its own feeds, or those with a hashtag it looked up. */
export default function LiveClips({ accountId, lookedUp }: { accountId: number; lookedUp?: { name: string; tag: string; words: string } }) {
  const ios = getPlatform() === "ios";
  const [feedId, setFeedId] = useState("following");
  const [picked, setPicked] = useState(false);
  // Every tab of the app is on the page from the start: nothing is read before this one is first opened.
  const page = useRef<HTMLDivElement>(null);
  const onScreen = useOnScreen(page);
  const [shown, setShown] = useState(false);
  if (onScreen && !shown) setShown(true);
  const [tab, context] = useMemo((): [ClipSource, string] => (lookedUp
    ? [{ id: `tag ${lookedUp.tag}`, label: `#${lookedUp.name}`, description: "", topic: true, mode: "chronological", tag: lookedUp.tag, words: lookedUp.words }, "Search results"]
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by its parts: the object is made anew at each render
    : [FEEDS.find((feed) => feed.id === feedId) ?? FEEDS[0]!, contextOf(feedId)]), [feedId, lookedUp?.name, lookedUp?.tag, lookedUp?.words]);
  // The clip on screen, by its post: a filter that drops one before it doesn't move the reader.
  const [at, setAt] = useState<{ id: string; index: number } | null>(null);
  const watching = useRef<{ id: string; index: number } | null>(null);
  const { posts, status, error, hasMore, more, again } = useClipFeed(tab, accountId, shown, {
    page, onScreen, onNewer: () => setAt((now) => now ?? watching.current),
  });
  const [picking, setPicking] = useState(false);
  const [muted, setMuted] = useState(true);
  const [notice, setNotice] = useState("");
  const touchStart = useRef<number | null>(null);
  const lastWheel = useRef(0);

  // A post a keyword filter hides is left out; one behind a warning stays, under its cover.
  useKeywordFiltersVersion();
  useLeavingVersion();
  // One that proved too long is left out too, mostly before the reader comes to it.
  const [, setLong] = useState(0);
  const onLength = (src: string, seconds: number) => { if (noteLength(src, seconds)) setLong((count) => count + 1); };
  const fitting = posts.filter((post) => !dropsPost(post, context) && !leaves(post, "list") && fitsClips(tab, post));
  const learning = useStoredOn(LEARNING);
  const tasted = learning && !lookedUp && TASTED.has(tab.id);
  const { list: clips, left } = useClipOrder(fitting, tasted, `${accountId} ${tab.id}`, at);
  const found = at ? clips.findIndex((post) => post.id === at.id) : 0;
  const index = Math.max(0, found >= 0 ? found : Math.min(at?.index ?? 0, clips.length - 1));
  const clip = clips[index];
  useEffect(() => { watching.current = clip ? { id: clip.id, index } : null; });
  // Someone who follows nobody with videos starts at For You, not at an empty page. A feed they pick themselves stays.
  if (!lookedUp && !picked && feedId === "following" && status === "ready" && clips.length === 0) setFeedId("foryou");
  // In the order of taste, more are read while there are still enough to choose from.
  const nearEnd = tasted ? left < READY : index >= clips.length - AHEAD;

  useEffect(() => {
    if (status === "ready" && hasMore && nearEnd && clips.length > 0) more();
  }, [status, hasMore, nearEnd, clips.length, more]);

  /** How much of the clip on screen was watched, and whether the reader came back to it. */
  const played = useRef<Played | null>(null);
  const move = (amount: number) => {
    const next = Math.max(0, Math.min(clips.length - 1, index + amount));
    if (!clips[next] || next === index) return;
    const was = played.current;
    // Going back is about the clip before, not about this one.
    if (clip && amount > 0 && was?.id === clip.id && !was.back && leftSoon(was.watched, was.seconds)) noteWatching(clip, "skip");
    played.current = { id: clips[next].id, watched: 0, last: null, seconds: NaN, back: amount < 0 };
    setAt({ id: clips[next].id, index: next });
  };
  const onTime = (post: Post, at: number, seconds: number) => {
    if (played.current?.id !== post.id) played.current = { id: post.id, watched: 0, last: null, seconds, back: false };
    const now = played.current;
    const before = now.watched;
    // A jump, or beginning again, is no watching.
    const passed = now.last === null ? 0 : at - now.last;
    if (passed > 0 && passed < 2) now.watched += passed;
    now.last = at;
    now.seconds = seconds;
    if (before === 0 && now.watched > 0) noteSeen(post);
    const most = (watched: number) => watchedEnough(watched, seconds) || (now.back && watched >= BACK_SECONDS);
    if (most(now.watched) && !most(before)) noteWatching(post, "watch");
  };
  const step = useRef(move);
  useEffect(() => { step.current = move; });
  useEffect(() => {
    if (!onScreen || picking) return;
    const onKey = (event: KeyboardEvent) => {
      const amount = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      if (!amount || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      // Not while something is being written, or a sheet or menu is open over the clip.
      if ((event.target as Element | null)?.closest?.("input, textarea, select, [contenteditable='true']") || document.querySelector(".modal-in, [aria-modal='true']")) return;
      event.preventDefault();
      step.current(amount);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onScreen, picking]);
  const toast = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 1600);
  };
  const choose = (id: string) => {
    setPicked(true);
    setFeedId(id);
    setAt(null);
    setPicking(false);
  };

  return (
    <div
      ref={page}
      className="app-fullscreen-media fixed inset-y-0 left-1/2 z-[5000] isolate w-full max-w-[480px] -translate-x-1/2 overflow-hidden bg-[#0b0b0a] text-white"
      // React also passes on what happens in a menu or sheet opened from a clip, which is elsewhere on the page.
      onTouchStart={(event) => { touchStart.current = event.currentTarget.contains(event.target as Node) ? event.touches[0]?.clientY ?? null : null; }}
      onTouchEnd={(event) => {
        if (touchStart.current === null) return;
        const moved = touchStart.current - (event.changedTouches[0]?.clientY ?? touchStart.current);
        if (Math.abs(moved) > 40) move(moved > 0 ? 1 : -1);
        touchStart.current = null;
      }}
      onWheel={(event) => {
        // One turn of the wheel sends many of these: one clip per turn.
        if (!event.currentTarget.contains(event.target as Node) || Math.abs(event.deltaY) <= 20 || event.timeStamp - lastWheel.current < 500) return;
        lastWheel.current = event.timeStamp;
        move(event.deltaY > 0 ? 1 : -1);
      }}
    >
      {clip ? (
        <Clip key={clip.id} post={clip} context={context} onLength={onLength} onTime={onTime} muted={muted} onMuted={setMuted} ios={ios} onNotice={toast} />
      ) : (
        <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-10 text-center text-[14.5px] leading-[1.45] text-white/80">
          {status === "loading" ? t`Looking for videos…` : status === "error" ? <>
            <span>{error}</span>
            <button type="button" onClick={again} className="rounded-full border border-white/30 px-4 py-2 text-[13px] font-semibold text-white"><Trans>Try again</Trans></button>
          </> : <>
            <span><Trans>No videos in the latest posts of {tab.label}.</Trans></span>
            {hasMore && <button type="button" onClick={more} className="rounded-full border border-white/30 px-4 py-2 text-[13px] font-semibold text-white"><Trans>Look further back</Trans></button>}
          </>}
        </div>
      )}

      {onScreen && clips.slice(index + 1, index + 1 + AHEAD).map((post) => <NextClip key={post.id} post={post} context={context} onLength={onLength}/>)}

      <div className="absolute left-[14px] right-[14px] z-[2] flex items-start justify-center" style={{ top: ios ? 56 : 40 }}>
        {lookedUp ? <>
          <button type="button" aria-label={t`Back`} onClick={() => goBackToOpener("/clips/")} className={`absolute left-0 grid h-[34px] w-[34px] place-items-center rounded-full ${PILL}`}><Icon name="arrow-left" size={16}/></button>
          <h1 className={`max-w-[62%] truncate rounded-full px-[15px] py-2 text-[14px] font-bold ${PILL}`}>{tab.label}</h1>
        </> : <div className="flex flex-col items-center">
          <div className={`flex items-center gap-[3px] rounded-full p-1 ${PILL}`}>
            {FEEDS.slice(0, 2).map((feed) => <button type="button" key={feed.id} aria-pressed={feedId === feed.id} onClick={() => choose(feed.id)} className={`rounded-full px-[15px] py-2 text-[14px] font-bold ${feedId === feed.id ? "bg-[#26241f] text-white" : "text-white/75"}`}>{feed.label}</button>)}
          </div>
          <button type="button" onClick={() => setPicking((open) => !open)} aria-label={t`Choose clips feed`} aria-expanded={picking} className={`-mt-px flex h-[22px] w-[46px] items-center justify-center rounded-b-[13px] border-t-0 text-white/80 ${PILL}`}><Icon name="caret-down" size={14}/></button>
        </div>}
        <button type="button" onClick={() => setMuted((value) => !value)} aria-label={muted ? t`Unmute` : t`Mute`} className={`absolute right-0 grid h-[34px] w-[34px] place-items-center rounded-full ${PILL}`}><Icon name={muted ? "speaker-slash" : "speaker-high"} size={16}/></button>
      </div>

      {picking && <>
        <button type="button" aria-label={t`Close feed picker`} onClick={() => setPicking(false)} className="absolute inset-0 z-[5] bg-black/55"/>
        <section className="absolute left-[14px] right-[14px] z-[6] flex flex-col rounded-[20px] border border-white/15 bg-[rgba(24,23,20,.94)] px-[14px] pb-2 pt-[13px] shadow-xl backdrop-blur-xl" style={{ top: ios ? 106 : 90 }}>
          <span className="px-1 pb-2 font-mono text-[11px] text-white/55"><Trans>Videos from</Trans></span>
          {FEEDS.map((feed) => <button key={feed.id} type="button" aria-pressed={feedId === feed.id} onClick={() => choose(feed.id)} className="flex items-center gap-3 border-b border-white/10 px-1 py-3 text-left last:border-0"><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{feed.label}</span><span className="mt-0.5 block text-[12px] text-white/60">{feed.description}</span></span>{feedId === feed.id && <Icon name="check" size={16}/>}</button>)}
          <div className="flex items-center gap-3 border-t border-white/10 px-1 py-3">
            <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold"><Trans>Learn what I like</Trans></span><span className="mt-0.5 block text-[12px] leading-[1.4] text-white/60"><Trans>For You and Everything follow your likes, saves and swipes here. They stay on this device, and turning this off erases them.</Trans></span></span>
            <button type="button" role="switch" aria-checked={learning} aria-label={t`Learn what I like`} onClick={() => setClipLearning(!learning)} className={`relative flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] after:absolute after:-inset-y-2.5 after:inset-x-0 ${learning ? "justify-end bg-accent" : "justify-start bg-white/25"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button>
          </div>
        </section>
      </>}
      {notice && <div role="status" className="absolute left-1/2 top-1/2 z-[6] -translate-x-1/2 rounded-full bg-black/75 px-4 py-2 text-xs">{notice}</div>}
    </div>
  );
}

type Played = { id: string; watched: number; last: number | null; seconds: number; back: boolean };

const ACTION = "flex flex-col items-center gap-[3px] text-[11px] font-bold drop-shadow";

function Clip({ post, context, onLength, onTime, muted, onMuted, ios, onNotice }: { post: Post; context: string; onLength: (src: string, seconds: number) => void; onTime: (post: Post, at: number, seconds: number) => void; muted: boolean; onMuted: (muted: boolean) => void; ios: boolean; onNotice: (message: string) => void }) {
  const filter = useKeywordFilter(post, context);
  const warnings = usePostWarnings(post, filter?.action === "blur");
  const { view, covered, cwHidden, coverOn } = warnings;
  // The cover can't tell that it is on screen: this lies over the page that it would be looked for in.
  useCheckNow(post.mediaCheck);
  const [filterOpened, setFilterOpened] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);
  const filterCovers = coversPost(filter) && (!filterOpened || view.locked);
  const { saved, toggleSaved } = useSavedPost(post.id, post);
  const { liked, likes, toggleLike, reposted, reposts, toggleRepost } = useEngagement(post);
  // How someone watches what has a warning on it isn't noted: only what they tap.
  // The video is only on the page, and so only fetched, once nothing covers it.
  const open = !covered && !filterCovers && !coverOn;
  const words = !covered && !filterCovers && !cwHidden;
  // A caption with inline spoilers is read in the thread, where each opens on its own.
  const caption = spoilerRuns(post.text) ? t`This caption has a spoiler. Open the post to read it.` : wordsOf(post).text;
  const video = post.video!;
  const wide = Boolean(video.width && video.height && video.width > video.height);

  const share = async () => {
    const address = shareAddress(post);
    if (!address) return onNotice(t`This clip has no link to share`);
    try {
      if (navigator.share) await navigator.share({ url: address });
      else {
        await navigator.clipboard.writeText(address);
        onNotice(t`Clip link copied`);
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) onNotice(t`The link couldn’t be shared`);
    }
  };

  return <>
    {open ? (
      <div className="absolute inset-0"><VideoPlayer key={video.src} video={video} contain={wide} clip={{ muted, onMuted, onLength: (seconds) => onLength(video.src, seconds), ...(warnings.canCover ? {} : { onTime: (at, seconds) => onTime(post, at, seconds) }) }} from={{ title: t`Clip by ${post.author.name}`, by: post.author.handle, page: postPage(post), author: post.author.id }} /></div>
    ) : (
      <div className="absolute inset-x-4 top-1/2 z-[2] -translate-y-1/2 text-ink">
        {covered && view.cover ? <div className="rounded-[20px] bg-surface p-3"><LabelCover view={view.cover} labels={post.labels} inset="mx-0" onShow={warnings.openLabel} onWhy={() => setWhyOpen(true)} /></div>
          : filterCovers && filter ? <KeywordFilterCover filter={filter} locked={view.locked} className="w-full" onShow={() => setFilterOpened(true)} />
          : <MediaCover item={post} labels={post.labels} warnings={warnings} keyword={filter?.word} ratio="1 / 1" className="rounded-[24px]" onWhy={() => setWhyOpen(true)} />}
      </div>
    )}
    {open && <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/50 via-transparent via-[26%] to-black/80" />}

    <div className="absolute z-[2] flex flex-col items-center gap-[15px]" style={{ right: 11, bottom: ios ? 98 : 96 }}>
      {open && warnings.canCover && <button type="button" aria-label={t`Hide again`} onClick={warnings.cover} className={ACTION}><Icon name="eye-slash" size={26}/></button>}
      <button type="button" aria-label={t`Like clip`} aria-pressed={liked} onClick={() => { noteTap(post, "like", !liked); toggleLike(); }} className={ACTION}><Icon name="hand-heart" size={26} filled={liked} className={liked ? "text-[#e2503f]" : ""}/><span>{compact.format(likes)}</span></button>
      <button type="button" aria-label={t`Reply`} onClick={() => go(`/compose/?replyTo=${encodeURIComponent(post.id)}`)} className={ACTION}><Icon name="chat-teardrop-text" size={26}/><span>{compact.format(post.replies)}</span></button>
      {!isInCommunity(post.live?.uri) && <button type="button" aria-label={reposted ? t`Undo repost` : t`Repost`} aria-pressed={reposted} onClick={() => { noteTap(post, "repost", !reposted); toggleRepost(); }} className={ACTION}><Icon name="repeat" size={26} filled={reposted}/><span>{compact.format(reposts)}</span></button>}
      <button type="button" aria-label={t`Share`} onClick={() => void share()} className={ACTION}><Icon name="paper-plane-right" size={26}/></button>
      <button type="button" aria-label={saved ? t`Remove saved clip` : t`Save clip`} aria-pressed={saved} onClick={() => { noteTap(post, "save", !saved); toggleSaved(); }} className={ACTION}><Icon name="bookmark-simple" size={26} filled={saved}/></button>
      <PostMenu post={post} size={26} className={ACTION} />
    </div>

    <div className="absolute z-[2] flex flex-col gap-[7px]" style={{ left: 16, right: 68, bottom: ios ? 84 : 82 }}>
      <button type="button" aria-label={t`Open post by ${post.author.name}`} onClick={() => openPost(post)} className="flex min-w-0 items-center gap-[9px] text-left">
        <span className={`shrink-0 overflow-hidden rounded-full ${blursAuthor(post) ? "[&>img]:blur-[6px]" : ""}`}><Avatar name={post.author.name} src={post.author.avatar} size={34}/></span>
        <span className="min-w-0 flex-1"><span className="flex items-baseline gap-[7px]"><span className="truncate text-[15px] font-bold tracking-tight drop-shadow">{post.author.name}</span><span className="shrink-0 text-[13px] text-white/70">{post.when}</span></span><span className="block truncate text-[12px] text-white/75">{post.author.handle}</span></span>
      </button>
      {words && post.live?.answered && <PostAbove answered={post.live.answered} context={context} place="dark" />}
      {words && post.live?.parentUri && !post.live.answered && <ReplyTo name={post.live.replyTo?.name} id={post.live.replyTo?.id} missing="another" tone="text-white/80 drop-shadow" />}
      {words && caption && <button type="button" onClick={() => openPost(post)} className="line-clamp-2 text-left text-[13.5px] leading-[1.45] text-white/95 drop-shadow">{post.live && !post.cw && !spoilerRuns(post.text) && enoughToTranslate(caption) ? <InYourLanguage text={caption} lang={post.live.language} /> : caption}</button>}
    </div>
    {whyOpen && <LabelWhySheet reasons={view.labels} labels={post.labels} unavailable={view.labelsUnavailable} onClose={() => setWhyOpen(false)} />}
  </>;
}
