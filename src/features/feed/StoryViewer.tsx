import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useCallback, useEffect, useRef, useState } from 'react'
import ReplyTo from '../../components/ReplyTo'
import Icon from '../../components/ui/Icon'
import Avatar from '../../components/ui/Avatar'
import type { Mate, StoryFrame } from '../../lib/api/types'
import { deleteStory, warningName } from '../../lib/api/stories'
import { linkSafe, tappableWords } from '../stories/storyWords'
import { toast } from '../../lib/toast'
import { openReport, type ReportTarget } from '../../lib/report'
import { claimPlayback } from '../../lib/videoSource'
import { createPortal } from "react-dom";
import { go, openTag } from '../../lib/nav'
import { useStoryControls } from './useStoryControls'
const FRAME_MS = 5000
const stay = () => undefined

/** A posted story's video. It starts with sound; a browser that only lets a silent one start gets that. */
function StoryVideo({ src, label, paused, onLength, onReady, onWaiting, onFailed }: { src: string; label: string; paused: boolean; onLength: (seconds: number) => void; onReady: () => void; onWaiting: () => void; onFailed: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (paused) return element.pause();
    claimPlayback(element);
    element.play().catch((error: unknown) => {
      if (!(error instanceof DOMException) || error.name !== "NotAllowedError") return;
      element.muted = true;
      setMuted(true);
      void element.play().catch(() => undefined);
    });
  }, [paused, src]);
  return (
    <>
      <video ref={video} src={src} muted={muted} playsInline autoPlay preload="auto" aria-label={label} onDurationChange={(event) => onLength(event.currentTarget.duration)} onPlaying={onReady} onWaiting={onWaiting} onError={onFailed} className="absolute inset-0 h-full w-full object-contain" />
      <button
        type="button"
        onClick={() => {
          setMuted(!muted);
          if (video.current) {
            video.current.muted = !muted;
            claimPlayback(video.current);
          }
        }}
        aria-label={muted ? t`Turn sound on` : t`Turn sound off`}
        className="absolute bottom-[calc(env(safe-area-inset-bottom)+20px)] right-4 z-10 grid h-[38px] w-[38px] place-items-center rounded-full bg-black/50"
      >
        <Icon name={muted ? "speaker-slash" : "speaker-high"} size={18} filled />
      </button>
    </>
  );
}

/** What can be tapped in a story's words, which are drawn on its picture. */
function StoryLinks({ text, onOpen }: { text: string; onOpen: (open: () => void) => void }) {
  const words = tappableWords(text);
  if (words.length === 0) return null;
  const look = "max-w-[70%] truncate rounded-full bg-white/20 px-3.5 py-2 text-[13px] font-semibold backdrop-blur-md";
  return (
    <div className="no-scrollbar absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+20px)] z-10 flex gap-2 overflow-x-auto pl-4 pr-16">
      {words.map((word) => word.startsWith("#")
        ? <button key={word} type="button" onClick={() => onOpen(() => openTag(word.slice(1)))} className={look}>{word}</button>
        : linkSafe(word) && <a key={word} href={word} target="_blank" rel="noopener noreferrer" className={look}>{new URL(word).hostname.replace(/^www\./, "")}</a>)}
    </div>
  );
}

type StoryViewerProps = {
  mates: Mate[]
  startIndex: number
  onSeen: (id: string) => void
  onClose: () => void
  /** The account's own story was deleted. */
  onDeleted?: (id: string) => void
}

export default function StoryViewer({ mates, startIndex, startFrame = 0, onSeen, onClose, onDeleted }: StoryViewerProps & { startFrame?: number }) {
  const [m, setM] = useState(startIndex)
  const [f, setF] = useState(startFrame)
  // By story, so that going back to one doesn't ask or load again. A video that stops to load waits, and its bar too.
  const [loaded, setLoaded] = useState<Record<string, "ready" | "waiting" | "failed">>({})
  // How long each video is, by its file: a story from another app doesn't always say.
  const [lengths, setLengths] = useState<Record<string, number>>({})
  const [revealed, setRevealed] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const mate = mates[m]
  const frame = mate.frames[f]

  const close = useCallback(() => {
    onSeen(mate.id)
    onClose()
  }, [mate.id, onSeen, onClose])

  const goNext = useCallback(() => {
    if (f + 1 < mate.frames.length) {
      setF(f + 1)
      return
    }
    onSeen(mate.id)
    if (!mate.own && m + 1 < mates.length) {
      setM(m + 1)
      setF(0)
      return
    }
    onClose()
  }, [f, m, mate, mates.length, onSeen, onClose])

  const goPrev = useCallback(() => {
    if (f > 0) {
      setF(f - 1)
      return
    }
    if (m > 0) {
      setM(m - 1)
      setF(mates[m - 1].frames.length - 1)
    }
  }, [f, m, mates])

  const { story } = frame
  const covered = Boolean(story?.warning) && !story?.own && revealed !== story?.id
  const state = story ? loaded[story.id] : "ready"
  const { progress, paused, touch, dialog } = useStoryControls({
    frame: `${m}:${f}`,
    frameMs: story && frame.video ? (lengths[story.id] ?? story.seconds) * 1000 : FRAME_MS,
    waiting: asking || covered || !state || state === "waiting",
    // The story asked about stays the one on screen until there is an answer.
    onNext: asking ? stay : goNext,
    onPrev: asking ? stay : goPrev,
    onClose: asking ? () => setAsking(false) : close,
  })
  const settle = (one: NonNullable<StoryFrame["story"]>, how: "ready" | "waiting" | "failed") => setLoaded((now) => (now[one.id] === how ? now : { ...now, [one.id]: how }))
  const leaveFor = (open: () => void) => {
    onSeen(mate.id)
    onClose()
    open()
  }
  const remove = async () => {
    if (!story || deleting) return
    setDeleting(true)
    try {
      await deleteStory(story.id)
      toast(t`Story deleted`)
      onDeleted?.(story.id)
      onClose()
    } catch (error) {
      toast(error instanceof Error && error.message ? error.message : t`Couldn’t delete the story. Try again.`)
      setDeleting(false)
      setAsking(false)
    }
  }

  const person = mate.author ?? mate.subject
  const by = { name: mate.name, handle: mate.handle, ids: person ? [person] : [] }
  // Only the Pod knows a story by its id, so its author is reported, with the story named for the moderators.
  const reportable: ReportTarget | null = story && !story.own && person
    ? { what: "story", hides: story.id, people: [by], about: `Story ${story.id}, posted ${frame.at ?? "in the last 24 hours"}` }
    : !story && frame.uri ? { what: "post", uri: frame.uri, hides: frame.uri, people: [by] } : null

  const replyTo = frame.replyTo && <ReplyTo name={frame.replyTo} tone="text-white/80" className="mb-2" />

  return createPortal(
    <div
      {...dialog}
      className="app-story-overlay fixed inset-0 z-[6000] bg-black outline-none"
      aria-label={t`${mate.name}'s story`}
    >
      <div className="app-story-frame relative mx-auto h-full max-w-[480px] overflow-hidden bg-[#1c1a22] text-white">
        {/* Background */}
        {story ? (
          <div className="absolute inset-0 bg-black">
            {!covered && (frame.video
              ? <StoryVideo key={story.id} src={frame.video} label={story.alt} paused={paused || asking} onLength={(seconds) => { if (Number.isFinite(seconds) && seconds > 0) setLengths((now) => ({ ...now, [story.id]: seconds })) }} onReady={() => settle(story, "ready")} onWaiting={() => settle(story, "waiting")} onFailed={() => settle(story, "failed")} />
              : <img key={story.id} src={frame.image} alt={story.alt} onLoad={() => settle(story, "ready")} onError={() => settle(story, "failed")} className="absolute inset-0 h-full w-full object-contain" />)}
          </div>
        ) : frame.image ? (
          <img
            src={frame.image}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#4a3a33] to-[#1c1a22]" />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, rgba(0,0,0,.5) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 55%, rgba(0,0,0,.75) 100%)",
          }}
        />

        {/* Tap left = back, tap right = next, hold = pause */}
        <div
          className="absolute inset-0 touch-none select-none"
          {...touch}
        />

        {story && state === "failed" && !covered && (
          <p className="pointer-events-none absolute inset-0 grid place-items-center px-10 text-center text-[14px] text-white/80"><Trans>This story can’t be shown right now.</Trans></p>
        )}
        {story?.warning && covered && (
          // Only its button takes a tap: the rest still goes back and on.
          <div className="pointer-events-none absolute inset-0 grid place-items-center px-10 text-center">
            <div className="flex flex-col items-center">
              <Icon name="eye-slash" size={28} />
              <p className="mt-3 font-serif text-[21px] font-semibold">{warningName(story.warning)}</p>
              <button type="button" onClick={() => setRevealed(story.id)} className="pointer-events-auto mt-4 rounded-full bg-white/20 px-5 py-2 text-[13px] font-semibold"><Trans>Show story</Trans></button>
            </div>
          </div>
        )}
        {story && !covered && <StoryLinks text={frame.text} onOpen={leaveFor} />}

        {/* Text-only or caption */}
        {story ? null : frame.image ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 px-6 pb-[calc(env(safe-area-inset-bottom)+36px)] [text-shadow:0_1px_12px_rgba(0,0,0,.5)]">
            {replyTo}
            <p className="font-serif text-[21px] leading-[1.3]">{frame.text}</p>
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-0 grid place-items-center px-8">
            <div className="min-w-0 max-w-full">
              {replyTo}
              <p className={`font-serif leading-[1.3] tracking-[-0.01em] line-clamp-[10] ${frame.text.length > 160 ? "text-[20px]" : "text-[27px]"}`}>
                {frame.text}
              </p>
            </div>
          </div>
        )}

        {frame.kind === "video" && !story && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-black/55">
              <Icon name="play_arrow" size={36} filled />
            </span>
          </div>
        )}
        {/* A live post opens where it was posted: the post itself, not a copy. */}
        {frame.uri && (
          <button
            type="button"
            onClick={() => {
              onSeen(mate.id)
              onClose()
              go(`/thread/?uri=${encodeURIComponent(frame.uri!)}`)
            }}
            className="absolute bottom-[calc(env(safe-area-inset-bottom)+20px)] left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-white/20 px-4 py-2 text-[13px] font-semibold backdrop-blur-md"
          >
            <Trans>Open post</Trans>
            <Icon name="arrow-up-right" size={14} />
          </button>
        )}
        {frame.kind === "gif" && (
          <span className="pointer-events-none absolute right-4 top-24 rounded-md bg-black/60 px-1.5 py-0.5 font-mono text-[10px] font-medium">
            GIF
          </span>
        )}
        {frame.kind === "video" && frame.duration && (
          <span className="pointer-events-none absolute right-4 top-24 rounded-md bg-black/60 px-1.5 py-0.5 font-mono text-[10px] font-medium">
            {frame.duration}
          </span>
        )}

        {/* Progress bars and header */}
        <div className="pointer-events-none absolute inset-x-0 top-0 px-3 pt-[calc(env(safe-area-inset-top)+10px)]">
          <div className="flex gap-1">
            {mate.frames.map((_, i) => (
              <div
                key={i}
                className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30"
              >
                <div
                  className="h-full bg-white"
                  style={{
                    width:
                      i < f
                        ? "100%"
                        : i === f
                          ? `${Math.min(100, progress * 100)}%`
                          : "0%",
                  }}
                />
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2.5">
            <Avatar name={mate.name} src={mate.avatar} size={34} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-semibold">
                {mate.name}
              </div>
              <div className="font-mono text-[11px] text-white/70">
                {frame.when} · {mate.handle}
              </div>
            </div>
            {story?.own && (
              <button
                type="button"
                onClick={() => setAsking(true)}
                aria-label={t`Delete story`}
                className="pointer-events-auto grid h-[34px] w-[34px] place-items-center rounded-full bg-white/20 backdrop-blur-md"
              >
                <Icon name="trash" size={17} />
              </button>
            )}
            {!mate.own && reportable && (
              <button
                type="button"
                onClick={() => leaveFor(() => openReport(reportable))}
                aria-label={story ? t`Report story` : t`Report post`}
                className="pointer-events-auto grid h-[34px] w-[34px] place-items-center rounded-full bg-white/20 backdrop-blur-md"
              >
                <Icon name="flag" size={17} />
              </button>
            )}
            <button
              onClick={close}
              aria-label={t`Close story`}
              className="pointer-events-auto grid h-[34px] w-[34px] place-items-center rounded-full bg-white/20 backdrop-blur-md"
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        </div>

        {asking && (
          <div className="absolute inset-0 z-20 grid place-items-center bg-black/60 px-[34px]" onClick={() => setAsking(false)}>
            <section role="alertdialog" aria-modal="true" aria-label={t`Delete this story?`} onClick={(event) => event.stopPropagation()} className="w-full max-w-[300px] rounded-[24px] border border-rule bg-surface p-3 text-ink shadow-2xl">
              <div className="px-2 py-2 text-center">
                <h2 className="font-serif text-[19px] font-semibold"><Trans>Delete this story?</Trans></h2>
                <p className="mt-1 text-[11.5px] leading-relaxed text-ink2"><Trans>It comes down everywhere, and your own copy is deleted for good.</Trans></p>
              </div>
              <div className="flex flex-col items-center gap-1.5 rounded-[18px] bg-tint p-2">
                <button type="button" onClick={() => void remove()} disabled={deleting} aria-busy={deleting} className="h-[38px] w-full max-w-[190px] rounded-full bg-[#c8412a] text-[13px] font-bold text-white disabled:opacity-60"><Trans>Delete story</Trans></button>
                <button type="button" autoFocus onClick={() => setAsking(false)} className="h-[38px] w-full max-w-[190px] rounded-full border border-rule bg-surface text-[13px] font-semibold"><Trans>Keep it</Trans></button>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
