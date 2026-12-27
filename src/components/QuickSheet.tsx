import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { f7 } from "framework7-react";
import { getPlatform } from "../lib/platform";
import Icon from "./ui/Icon";

/** Dragged less than this, the handle was tapped. */
const TAP_PX = 6;
const PULL_PX = 60;
/** From this width it is a panel at the side, which isn't dragged (index.css). */
const PANEL = "(min-width: 760px), (horizontal-viewport-segments: 2)";

type Props = {
  label: string;
  /** What opens the whole of it. */
  open: ReactNode;
  onClose: () => void;
  children: ReactNode;
};

/**
 * Something looked at over the page: a sheet that leaves the pressed post in view, is pulled up to the whole screen and
 * down to close; on wide screens a panel at the side (design: Link Peek.dc.html 4a to 4d).
 */
export default function QuickSheet({ label, open, onClose, children }: Props) {
  const [full, setFull] = useState(false);
  const [pulled, setPulled] = useState<number | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const pull = useRef<{ id: number; y: number } | null>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    const before = document.activeElement;
    sheet.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || [...document.querySelectorAll("[data-quick-look]")].at(-1) !== layer.current) return;
      close.current();
    };
    // What is tapped in it can open a page, which would be under it.
    const onRoute = () => close.current();
    window.addEventListener("keydown", onKey);
    f7.on("routeChange", onRoute);
    return () => {
      window.removeEventListener("keydown", onKey);
      f7.off("routeChange", onRoute);
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || matchMedia(PANEL).matches || (event.target as Element).closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pull.current = { id: event.pointerId, y: event.clientY };
    setPulled(0);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (pull.current?.id === event.pointerId) setPulled(Math.max(event.clientY - pull.current.y, full ? 0 : -80));
  };
  const letGo = (event: PointerEvent, cancelled = false) => {
    if (pull.current?.id !== event.pointerId) return;
    const by = event.clientY - pull.current.y;
    pull.current = null;
    setPulled(null);
    if (cancelled) return;
    if (Math.abs(by) < TAP_PX) setFull(!full);
    else if (by < -PULL_PX / 2) setFull(true);
    else if (by > PULL_PX && full) setFull(false);
    else if (by > PULL_PX) onClose();
  };

  return createPortal(
    <div
      ref={layer}
      data-quick-look
      className="quick-look fixed inset-0 z-[10000]"
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        data-full={full || undefined}
        className={`quick-look-sheet flex flex-col overflow-hidden bg-surface text-ink outline-none ${getPlatform() === "ios" ? "rounded-t-[22px]" : "rounded-t-[28px]"}`}
        style={pulled === null ? undefined : { transform: `translateY(${pulled}px)`, transition: "none" }}
      >
        <header onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={letGo} onPointerCancel={(event) => letGo(event, true)} className="quick-look-head flex-none select-none px-5 pb-2.5">
          <div aria-hidden="true" className="quick-look-grab grid h-[22px] place-items-center"><span className="h-[5px] w-9 rounded-full bg-ink2 opacity-45" /></div>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-[0.05em] text-ink2">{label}</span>
            <button type="button" aria-label={t`Close`} onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-chip"><Icon name="x" size={15} /></button>
          </div>
        </header>
        {/* page-content: lists in it look for the element that scrolls them by that name. */}
        <div className="page-content quick-look-body min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-hair">{children}</div>
        <footer className="flex flex-none gap-2 border-t border-hair px-5 pb-[max(14px,env(safe-area-inset-bottom))] pt-3">
          <button type="button" onClick={onClose} className="min-h-11 flex-1 rounded-full border border-rule text-[13px] font-semibold"><Trans>Close</Trans></button>
          {open}
        </footer>
      </section>
    </div>,
    document.body,
  );
}
