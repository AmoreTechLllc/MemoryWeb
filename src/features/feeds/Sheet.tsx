import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const SHEET_BUTTON = "min-h-12 w-full shrink-0 rounded-full bg-ink px-4 text-[16px] font-semibold text-bg disabled:opacity-60";

/** A card over the page for one choice about a feed: at the bottom on a phone, in the middle where there is room. `foot` stays in sight while the rest scrolls. */
export default function Sheet({ title, detail, foot, busy = false, onClose, children }: { title: string; detail?: ReactNode; foot: ReactNode; /** Something is being saved, so it can't be closed. */ busy?: boolean; onClose: () => void; children: ReactNode }) {
  const id = useId();
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    card.current?.focus({ preventScroll: true });
    return () => { if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true }); };
  }, []);
  const close = () => { if (!busy) onClose(); };
  return createPortal(
    <div className="fixed inset-0 z-[11000] flex items-end justify-center bg-black/45 p-2.5 pb-[max(10px,env(safe-area-inset-bottom))] pr-[max(10px,env(safe-area-inset-right))] pt-[max(10px,env(safe-area-inset-top))] min-[760px]:items-center" role="presentation" onClick={(event) => { event.stopPropagation(); close(); }}>
      <section ref={card} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => { event.stopPropagation(); if (event.key === "Escape") close(); }} className="flex max-h-full w-full max-w-[420px] flex-col gap-3.5 rounded-[22px] border border-rule bg-surface p-4 text-ink shadow-2xl outline-none">
        <header>
          <h2 id={id} className="break-words text-[23px] font-bold leading-[1.15] tracking-[-0.4px]">{title}</h2>
          {detail && <p className="mt-1.5 text-[14px] leading-[1.45] text-ink2">{detail}</p>}
        </header>
        <div className="min-h-0 overflow-y-auto">{children}</div>
        {foot}
      </section>
    </div>,
    document.body,
  );
}
