import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useCallback, useEffect, useRef, useState } from 'react'
import ReplyTo from '../../components/ReplyTo'
import Icon from '../../components/ui/Icon'
import Avatar from '../../components/ui/Avatar'
import type { Mate } from '../../lib/api/types'
import { createPortal } from "react-dom";
import { go } from '../../lib/nav'
const FRAME_MS = 5000
const TICK_MS = 50

type StoryViewerProps = {
  mates: Mate[]
  startIndex: number
  onSeen: (id: string) => void
  onClose: () => void
}

export default function StoryViewer({ mates, startIndex, onSeen, onClose }: StoryViewerProps) {
  const [m, setM] = useState(startIndex)
  const [f, setF] = useState(0)
  const [progress, setProgress] = useState(0)
  const [paused, setPaused] = useState(false)
  const downAt = useRef(0)

  const mate = mates[m]
  const frame = mate.frames[f]

  const close = useCallback(() => {
    onSeen(mate.id)
    onClose()
  }, [mate.id, onSeen, onClose])

  const goNext = useCallback(() => {
    setProgress(0)
    if (f + 1 < mate.frames.length) {
      setF(f + 1)
      return
    }
    onSeen(mate.id)
    if (m + 1 < mates.length) {
      setM(m + 1)
      setF(0)
      return
    }
    onClose()
  }, [f, m, mate, mates.length, onSeen, onClose])

  const goPrev = useCallback(() => {
    setProgress(0)
    if (f > 0) {
      setF(f - 1)
      return
    }
    if (m > 0) {
      setM(m - 1)
      setF(mates[m - 1].frames.length - 1)
    }
  }, [f, m, mates])

  // Timer: fills the progress bar, pauses while you hold
  useEffect(() => {
    if (paused) return
    const id = setInterval(() => setProgress((p) => p + TICK_MS / FRAME_MS), TICK_MS)
    return () => clearInterval(id)
  }, [paused, m, f])

  // Move on when the bar is full
  useEffect(() => {
    if (progress < 1) return
    const id = window.setTimeout(goNext, 0)
    return () => window.clearTimeout(id)
  }, [progress, goNext])

  // Keyboard and page scroll lock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      if (e.key === 'ArrowRight') goNext()
      if (e.key === 'ArrowLeft') goPrev()
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [close, goNext, goPrev])

  const replyTo = frame.replyTo && <ReplyTo name={frame.replyTo} tone="text-white/80" className="mb-2" />

  return createPortal(
    <div
      className="app-story-overlay fixed inset-0 z-[6000] bg-black"
      role="dialog"
      aria-label={t`${mate.name}'s story`}
    >
      <div className="app-story-frame relative mx-auto h-full max-w-[480px] overflow-hidden bg-[#1c1a22] text-white">
        {/* Background */}
        {frame.image ? (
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
          onPointerDown={(e) => {
            downAt.current = Date.now();
            setPaused(true);
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerUp={(e) => {
            setPaused(false);
            if (Date.now() - downAt.current < 250) {
              const box = e.currentTarget.getBoundingClientRect();
              if (e.clientX - box.left < box.width * 0.3) goPrev();
              else goNext();
            }
          }}
          onPointerCancel={() => setPaused(false)}
        />

        {/* Text-only or caption */}
        {frame.image ? (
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

        {frame.kind === "video" && (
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
            <button
              onClick={close}
              aria-label={t`Close story`}
              className="pointer-events-auto grid h-[34px] w-[34px] place-items-center rounded-full bg-white/20 backdrop-blur-md"
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
