import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMemo } from "react";
import { createPortal } from "react-dom";
import type { LinkCard } from "../lib/api/types";
import Icon from "./ui/Icon";

export default function LinkReaderSheet({ link, onClose }: { link: LinkCard; onClose: () => void }) {
  const bodyStyle = useMemo(() => {
    const sizes = [15, 16.5, 17.5, 19, 21];
    let sizeIndex = 2;
    let face = "serif";
    let spacing = "normal";
    try {
      const savedSize = Number(localStorage.getItem("paper-reader-size"));
      if (Number.isInteger(savedSize) && savedSize >= 0 && savedSize < sizes.length) sizeIndex = savedSize;
      face = localStorage.getItem("paper-reader-face") ?? face;
      spacing = localStorage.getItem("paper-reader-spacing") ?? spacing;
    } catch { /* Use the Reader defaults when storage is unavailable. */ }
    return {
      fontFamily: face === "serif" ? "Newsreader, Georgia, serif" : "var(--font-interface, system-ui, sans-serif)",
      fontSize: `${sizes[sizeIndex]}px`,
      lineHeight: spacing === "tight" ? 1.5 : spacing === "loose" ? 1.85 : 1.66,
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-end bg-black/45" onClick={onClose}>
      <section role="dialog" aria-modal="true" aria-label={t`Reader preview`} onClick={(event) => event.stopPropagation()} className="max-h-[82dvh] w-full overflow-y-auto rounded-t-[22px] bg-surface px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-4 text-ink">
        <div className="mx-auto mb-4 h-[5px] w-9 rounded-full bg-rule" />
        <div className="flex items-center justify-between"><span className="font-mono text-[10px] uppercase tracking-wider text-ink2"><Trans>Reader preview</Trans></span><button type="button" aria-label={t`Close reader`} onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-chip"><Icon name="x" size={16}/></button></div>
        {link.image && <img src={link.image} alt="" className="mt-3 max-h-48 w-full rounded-xl object-cover"/>}
        <p className="mt-4 font-mono text-[10px] uppercase tracking-wider text-ink2">{link.domain}</p>
        <h2 className="mt-1 font-serif text-[24px] font-semibold leading-[1.2]">{link.title}</h2>
        {(link.authors || link.authorName) && <p className="mt-2 text-[12px] text-ink2"><Trans>By <span className="font-semibold text-ink">{link.authors?.map((author) => author.name).join(", ") ?? link.authorName}</span></Trans></p>}
        {link.description && <p className="mt-3 text-ink/90" style={bodyStyle}>{link.description}</p>}
        <p className="mt-4 rounded-xl bg-chip px-3 py-2.5 text-[12px] leading-[1.45] text-ink2"><Trans>This preview uses the link details attached to the post. Open the original site to read the full article.</Trans></p>
        <div className="mt-4 flex gap-2"><button type="button" onClick={onClose} className="min-h-11 flex-1 rounded-full border border-rule text-[13px] font-semibold"><Trans>Close</Trans></button><a href={link.url} target="_blank" rel="noopener noreferrer" onClick={onClose} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-ink text-[13px] font-semibold text-bg"><Trans>Open original</Trans> <Icon name="arrow-up-right" size={14}/></a></div>
      </section>
    </div>,
    document.body,
  );
}
