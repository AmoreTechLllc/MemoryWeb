import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMemo } from "react";
import type { LinkCard } from "../lib/api/types";
import { linkPath } from "../lib/api/linkConversation";
import LinkEmbed from "./LinkEmbed";
import LinkPlayButton from "./LinkPlayButton";
import LinkPreviewImage from "./LinkPreviewImage";
import QuickSheet from "./QuickSheet";
import Icon from "./ui/Icon";

/** `refused`: Memory would not open the page, so nothing vouches for it. */
export default function LinkReaderSheet({ link, refused = false, onClose }: { link: LinkCard; refused?: boolean; onClose: () => void }) {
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

  return (
    <QuickSheet
      label={t`Reader preview`}
      onClose={onClose}
      open={<a href={link.url} target="_blank" rel="noopener noreferrer" onClick={onClose} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-ink text-[13px] font-semibold text-bg"><Trans>Open original</Trans> <Icon name="arrow-up-right" size={14}/></a>}
    >
      <div className="px-5 pb-6 pt-1">
        <div className="relative mt-3 overflow-hidden rounded-xl empty:hidden">
          {!refused && <LinkPlayButton link={link} by={link.domain} page={linkPath(link.url)} className="h-full w-full"/>}
          {!refused && <LinkEmbed link={link} className="h-48 w-full"/>}
          {link.image && <LinkPreviewImage wide src={link.image} className="h-48 w-full peer-data-[open]:hidden"/>}
        </div>
        <p className="mt-4 font-mono text-[10px] uppercase tracking-wider text-ink2">{link.domain}</p>
        <h2 className="mt-1 font-serif text-[24px] font-semibold leading-[1.2] [overflow-wrap:anywhere]">{link.title}</h2>
        {(link.authors || link.authorName) && <p className="mt-2 text-[12px] text-ink2"><Trans>By <span className="font-semibold text-ink">{link.authors?.map((author) => author.name).join(", ") ?? link.authorName}</span></Trans></p>}
        {link.description && <p className="mt-3 text-ink/90" style={bodyStyle}>{link.description}</p>}
        {/* A link's words and a page's title can claim anything; the address can't. */}
        <p className="mt-3 line-clamp-4 break-all font-mono text-[11px] leading-[1.45] text-ink2">{link.url}</p>
        {refused
          ? <p role="alert" className="mt-4 flex gap-2 rounded-xl border border-rule bg-chip px-3 py-2.5 text-[13px] font-semibold leading-[1.45] text-ink"><Icon name="warning" size={16} className="mt-px flex-none" /><Trans>Paper couldn’t check this address. It may be unsafe or not exist, so open it only if you trust it.</Trans></p>
          : <p className="mt-4 rounded-xl bg-chip px-3 py-2.5 text-[12px] leading-[1.45] text-ink2"><Trans>This preview uses the page’s own title and description. Open the original site to read the full article.</Trans></p>}
      </div>
    </QuickSheet>
  );
}
