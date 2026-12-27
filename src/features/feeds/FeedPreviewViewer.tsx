import { useCallback, useState } from "react";
import { createPortal } from "react-dom";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import { feedPath, type CustomFeed } from "../../lib/api/feeds";
import { cssImage } from "../../lib/cssImage";
import { previewSteps, type FeedPreview } from "../../lib/feedPreview";
import { go, openPost, openTag } from "../../lib/nav";
import { useStoryControls } from "../feed/useStoryControls";

const FRAME_MS = 6200;
const LABEL = "font-mono text-[11px] uppercase tracking-wider";
const PILL = "pointer-events-auto rounded-full bg-white/20 px-3 text-[12.5px] font-semibold";

/** A feed looked into before opening or following it (design: Feed story viewer): what it is about, then a few of its posts. */
export default function FeedPreviewViewer({ entries, start, onClose }: { entries: { feed: CustomFeed; preview: FeedPreview }[]; start: number; onClose: () => void }) {
  const [at, setAt] = useState({ entry: start, frame: 0 });
  const { feed, preview } = entries[at.entry]!;
  // Its picture is the tile that was tapped, so the preview starts at what the feed says.
  const frames = previewSteps(preview).slice(1);
  const frame = frames[at.frame]!;
  const post = frame === "tags" || frame === "cover" ? null : frame;

  const next = useCallback(() => {
    if (at.frame + 1 < frames.length) setAt({ ...at, frame: at.frame + 1 });
    else if (at.entry + 1 < entries.length) setAt({ entry: at.entry + 1, frame: 0 });
    else onClose();
  }, [at, frames.length, entries.length, onClose]);
  const previous = useCallback(() => {
    if (at.frame > 0) setAt({ ...at, frame: at.frame - 1 });
    else if (at.entry > 0) setAt({ entry: at.entry - 1, frame: 0 });
  }, [at]);
  const { progress, touch } = useStoryControls({ frame: `${feed.uri} ${at.frame}`, frameMs: FRAME_MS, onNext: next, onPrev: previous, onClose });
  const leave = (open: () => void) => { onClose(); open(); };

  const picture = post?.images?.[0];
  return createPortal(
    <div className="app-story-overlay fixed inset-0 z-[6000] bg-black" role="dialog" aria-modal="true" aria-label={`Preview of ${feed.name}`}>
      <div className="app-story-frame relative mx-auto h-full max-w-[480px] overflow-hidden bg-[#100f0d] text-white">
        <div className="absolute inset-0 scale-105 bg-cover bg-center saturate-[.85]" style={{ backgroundImage: cssImage(picture ? picture.still ?? picture.src : feed.avatarUrl) }}/>
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg,rgba(10,9,8,.82) 0 24%,rgba(10,9,8,.5) 52%,rgba(10,9,8,.92))" }}/>
        <div className="absolute inset-0 touch-none select-none" {...touch}/>

        <div className="pointer-events-none absolute inset-x-0 top-0 px-4 pt-[calc(env(safe-area-inset-top)+10px)]">
          <div className="flex gap-1">{frames.map((_, index) => <div key={index} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30"><div className="h-full bg-white" style={{ width: index < at.frame ? "100%" : index === at.frame ? `${Math.min(100, progress * 100)}%` : "0%" }}/></div>)}</div>
          <div className="mt-3 flex items-center gap-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate font-serif text-[17px] font-semibold tracking-tight">{feed.name}</p>
              <p className={`${LABEL} truncate text-white/70`}>{post ? "From this feed" : "Trending in this feed"}</p>
            </div>
            <button type="button" onClick={() => leave(() => go(feedPath(feed.uri)))} className={`${PILL} h-8.5 shrink-0`}>Open feed</button>
            <button type="button" aria-label="Close preview" onClick={onClose} className="pointer-events-auto grid h-8.5 w-8.5 shrink-0 place-items-center rounded-full bg-white/20"><Icon name="x" size={16}/></button>
          </div>
        </div>

        {post ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-3.5 px-5 pb-[calc(env(safe-area-inset-bottom)+28px)]">
            <p className={`whitespace-pre-line break-words font-serif leading-[1.3] tracking-[-0.01em] ${post.text.length > 220 ? "line-clamp-[12] text-[19px]" : "text-[23px]"}`}>{post.text}</p>
            <div className="flex items-center gap-2.5 border-t border-white/20 pt-3">
              <Avatar name={post.author.name} src={post.author.avatar} size={32}/>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold">{post.author.name}</p>
                <p className="truncate font-mono text-[11px] text-white/70">{post.author.handle} · {post.when}</p>
              </div>
              <button type="button" onClick={() => leave(() => openPost(post))} className={`${PILL} flex h-9 shrink-0 items-center gap-1.5`}>Open post<Icon name="arrow-up-right" size={13}/></button>
            </div>
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 px-5 pb-[calc(env(safe-area-inset-bottom)+28px)]">
            {feed.description && <p className="line-clamp-6 break-words font-serif text-[19.5px] leading-[1.42] tracking-[-0.01em]">{feed.description}</p>}
            <div className="mt-3.5">{preview.tags.map(({ tag, posts }) => (
              <button key={tag.toLowerCase()} type="button" onClick={() => leave(() => openTag(tag))} className="pointer-events-auto flex min-h-11 w-full items-center gap-2.5 border-b border-white/15 text-left">
                <span className="min-w-0 flex-1 truncate font-serif text-[16.5px]">#{tag}</span>
                <span className="font-mono text-[11px] text-white/70">{posts} posts</span>
                <Icon name="arrow-up-right" size={13}/>
              </button>
            ))}</div>
            <p className={`${LABEL} mt-4 text-white/70`}>Tap right to read the posts</p>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
