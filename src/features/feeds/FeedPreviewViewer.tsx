import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useCallback, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import PostAbove from "../../components/PostAbove";
import ReplyTo from "../../components/ReplyTo";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import { feedPath, type CustomFeed } from "../../lib/api/feeds";
import { cssImage } from "../../lib/cssImage";
import { viewerFrames, type FeedPreview, type FeedTopic, type PreviewPost } from "../../lib/feedPreview";
import { postCount } from "../../lib/i18n/counts";
import { go, openPost, openTag } from "../../lib/nav";
import { wordsOf } from "../../lib/replyContext";
import { FILTERED_AS, usePostPicture } from "../../lib/useFeedPreview";
import { useStoryControls } from "../feed/useStoryControls";
import Slides from "./Slides";
import WholeHandle from "./WholeHandle";

const FRAME_MS = 6200;
const LABEL = "font-mono text-[11px] uppercase tracking-wider";
const PILL = "pointer-events-auto rounded-full bg-white/20 px-3 text-[12.5px] font-semibold";
const why = (reason: PreviewPost["why"]) => ({ follow: t`You follow`, popular: t`Popular here`, new: t`New here`, other: t`From this feed` })[reason];

type Entry = { feed: CustomFeed; preview: FeedPreview };
type Leave = (open: () => void) => void;

/** A topic's timeline; one that isn't a hashtag is found by its words as well. */
const openTopic = ({ name, hashtag }: FeedTopic) => (hashtag ? openTag(name) : openTag(name.replace(/[^\p{L}\p{N}_]/gu, ""), name));

function Frame({ entry: { feed, preview }, shown, leave }: { entry: Entry; shown: "about" | PreviewPost; leave: Leave }) {
  const post = shown === "about" ? null : shown.post;
  const words = post ? wordsOf(post).text : "";
  const picture = usePostPicture(post) ?? (post ? undefined : preview.topicPicture) ?? feed.avatarUrl;
  return (
    <span className="absolute inset-0 block overflow-hidden bg-[#100f0d]">
      <span className="absolute inset-0 scale-105 bg-cover bg-center saturate-[.85]" style={{ backgroundImage: cssImage(picture) }}/>
      <span className="absolute inset-0" style={{ background: "linear-gradient(180deg,rgba(10,9,8,.82) 0 24%,rgba(10,9,8,.5) 52%,rgba(10,9,8,.92))" }}/>
      {post ? (
        <span className="absolute inset-x-0 bottom-0 flex flex-col gap-3.5 px-5 pb-[calc(env(safe-area-inset-bottom)+28px)]">
          {post.live?.answered && <PostAbove answered={post.live.answered} context={FILTERED_AS} place="dark" onOpen={(above) => leave(() => openPost(above))}/>}
          {post.live?.parentUri && !post.live.answered && <ReplyTo name={post.live.replyTo?.name} missing="another" tone="text-white/80"/>}
          <span className={`whitespace-pre-line break-words font-serif leading-[1.3] tracking-[-0.01em] ${words.length > 220 ? "line-clamp-[12] text-[19px]" : "text-[23px]"}`}>{words}</span>
          <span className="flex items-center gap-2.5 border-t border-white/20 pt-3">
            <Avatar name={post.author.name} src={post.author.avatar} size={32}/>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold">{post.author.name}</span>
              <span className="block font-mono text-[11px] leading-snug text-white/70"><WholeHandle handle={post.author.handle}/> · {post.when}</span>
            </span>
            <button type="button" onClick={() => leave(() => openPost(post))} className={`${PILL} flex h-9 shrink-0 items-center gap-1.5`}><Trans>Open post</Trans><Icon name="arrow-up-right" size={13}/></button>
          </span>
        </span>
      ) : (
        <span className="absolute inset-x-0 bottom-0 block px-5 pb-[calc(env(safe-area-inset-bottom)+28px)]">
          {feed.description && <span className="line-clamp-6 break-words font-serif text-[19.5px] leading-[1.42] tracking-[-0.01em]">{feed.description}</span>}
          <span className="mt-3.5 block">{preview.topics.map((topic) => (
            <button key={topic.name} type="button" onClick={() => leave(() => openTopic(topic))} className="pointer-events-auto flex min-h-11 w-full items-center gap-2.5 border-b border-white/15 text-left">
              <span className="min-w-0 flex-1 truncate font-serif text-[16.5px]">{topic.hashtag ? "#" : ""}{topic.name}</span>
              <span className="font-mono text-[11px] text-white/70">{postCount(topic.posts)}</span>
              <Icon name="arrow-up-right" size={13}/>
            </button>
          ))}</span>
          <span className={`${LABEL} mt-4 block text-white/70`}><Trans>Tap right to read the posts</Trans></span>
        </span>
      )}
    </span>
  );
}

/** A feed looked into before opening or following it (design: Feed story viewer): what it is about, then its posts, sideways one by one and on into the feeds beside it. */
export default function FeedPreviewViewer({ entries, start, onClose }: { entries: Entry[]; start: number; onClose: () => void }) {
  const slides = useMemo(() => entries.flatMap((entry, place) => {
    const frames = viewerFrames(entry.preview, entry.feed.description);
    return frames.map((shown, index) => ({ entry, place, shown, index, of: frames.length }));
  }), [entries]);
  const [at, setAt] = useState(() => Math.max(0, slides.findIndex(({ place }) => place === start)));
  const { entry: { feed, preview }, shown, index: frame, of } = slides[at]!;

  const next = useCallback(() => (at + 1 < slides.length ? setAt(at + 1) : onClose()), [at, slides.length, onClose]);
  const previous = useCallback(() => setAt(Math.max(0, at - 1)), [at]);
  const { progress, touch, dialog } = useStoryControls({ frame: String(at), frameMs: FRAME_MS, onNext: next, onPrev: previous, onClose });
  const leave: Leave = (open) => { onClose(); open(); };

  return createPortal(
    <div {...dialog} className="app-story-overlay fixed inset-0 z-[6000] bg-black outline-none" aria-label={t`Preview of ${feed.name}`}>
      <div className="app-story-frame relative mx-auto h-full max-w-[480px] overflow-hidden bg-[#100f0d] text-white">
        <div className="absolute inset-0 touch-none select-none" {...touch}/>
        <Slides at={at}>{(index) => slides[index] && <Frame entry={slides[index].entry} shown={slides[index].shown} leave={leave}/>}</Slides>
        <div className="pointer-events-none absolute inset-x-0 top-0 px-4 pt-[calc(env(safe-area-inset-top)+10px)]">
          <div className="flex gap-1">{Array.from({ length: of }, (_, index) => <div key={index} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30"><div className="h-full bg-white" style={{ width: index < frame ? "100%" : index === frame ? `${Math.min(100, progress * 100)}%` : "0%" }}/></div>)}</div>
          <div className="mt-3 flex items-center gap-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate font-serif text-[17px] font-semibold tracking-tight">{feed.name}</p>
              <p className={`${LABEL} truncate text-white/70`}>{shown !== "about" ? why(shown.why) : preview.topics.length ? t`Trending here` : t`About this feed`}</p>
            </div>
            <button type="button" onClick={() => leave(() => go(feedPath(feed.uri)))} className={`${PILL} h-8.5 shrink-0`}><Trans>Open feed</Trans></button>
            <button type="button" aria-label={t`Close preview`} onClick={onClose} className="pointer-events-auto grid h-8.5 w-8.5 shrink-0 place-items-center rounded-full bg-white/20"><Icon name="x" size={16}/></button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
