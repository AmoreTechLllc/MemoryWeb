import { t } from "@lingui/core/macro";
import { useState } from "react";
import { createPortal } from "react-dom";
import { openReport, type ReportTarget } from "../lib/report";
import Icon from "./ui/Icon";

/** The ⋯ button of a feed, a list or a starter pack that is someone else's, and its menu. */
export default function ReportMenu({ target, label, className = "h-8 w-8 border border-rule" }: { target: ReportTarget; /** What the button is for, where several stand on one page. */ label?: string; className?: string }) {
  const [top, setTop] = useState<number | null>(null);
  const close = () => setTop(null);
  return (
    <>
      <button type="button" aria-label={label ?? t`More`} aria-haspopup="menu" aria-expanded={top !== null} onClick={(event) => {
        const { bottom } = event.currentTarget.getBoundingClientRect();
        // Near the end of the screen the menu opens above the button instead.
        setTop(bottom + 70 > window.innerHeight ? bottom - 110 : bottom + 6);
      }} className={`grid shrink-0 place-items-center rounded-full ${className}`}><Icon name="dots-three" size={16} filled /></button>
      {top !== null && createPortal(
        <div onKeyDown={(event) => { if (event.key === "Escape") close(); }}>
          <div className="fixed inset-0 z-[9998]" onClick={close} />
          <div role="menu" aria-label={label ?? t`More`} className="fixed right-4 z-[9999] w-[238px] overflow-hidden rounded-[22px] bg-surface py-1.5 text-ink shadow-[0_18px_50px_rgba(12,10,8,0.22)]" style={{ top }}>
            <button type="button" role="menuitem" autoFocus onClick={() => { close(); openReport(target); }} className="flex min-h-[46px] w-full items-center gap-3 px-[18px] text-[15px] tracking-[-0.01em] text-red-600">
              <span className="flex-1 text-left">{target.what === "feed" ? t`Report feed` : target.what === "list" ? t`Report list` : target.what === "pack" ? t`Report starter pack` : t`Report`}</span><Icon name="flag" size={18} />
            </button>
          </div>
        </div>, document.body)}
    </>
  );
}
