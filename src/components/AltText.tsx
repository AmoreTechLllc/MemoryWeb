import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import Icon from "./ui/Icon";
import type { MediaSlide, PostImage, PostVideo } from "../lib/api/types";
import { Translation } from "./PostBody";

// What a picture or video shows, in its author's words (design: Sensitive & Alt.dc.html).

const BADGE = "absolute z-[3] cursor-pointer rounded-[5px] border border-white/[.28] bg-[rgba(12,11,9,.66)] px-[7px] py-[3px] font-mono text-[11px] font-semibold tracking-[0.059em] text-[#fffefb] after:absolute after:-inset-2";

type OverlayProps = {
  alt: string | undefined;
  lang?: string | null;
  open: boolean;
  onToggle: (open: boolean) => void;
  /** Where the badge sits; left out, there is no badge and something else opens the description. */
  badge?: string;
};

/** The ALT badge and the description it opens over the media. Its parent is the media's own frame. */
export function AltOverlay({ alt, lang, open, onToggle, badge }: OverlayProps) {
  if (!alt) return null;
  return <>
    {badge && <button type="button" aria-label={t`Image description`} aria-expanded={open} onClick={(event) => { event.stopPropagation(); onToggle(true); }} className={`${BADGE} ${badge}`}>ALT</button>}
    {open && (
      <div
        onClick={(event) => { event.stopPropagation(); if (!(event.target as HTMLElement).closest("a, button, label")) onToggle(false); }}
        className="dark absolute inset-x-0 bottom-0 z-[6] flex max-h-[58%] w-full cursor-pointer flex-col gap-[7px] overflow-y-auto bg-[linear-gradient(0deg,rgba(12,11,9,.9)_0%,rgba(12,11,9,.78)_74%,rgba(12,11,9,0)_100%)] px-[15px] pb-3 pt-4 text-left backdrop-blur-[3px]"
      >
        <button type="button" aria-label={t`Close image description`} onClick={() => onToggle(false)} className="flex w-full shrink-0 items-center justify-between text-[rgba(255,254,251,.72)]">
          <span className="font-mono text-[11px] uppercase tracking-[0.059em]"><Trans>Image description</Trans></span>
          <Icon name="x" size={14} />
        </button>
        <p className="font-serif text-[14px] leading-[1.45] text-[#fffefb] text-pretty">{alt}</p>
        {lang !== undefined && <Translation text={alt} lang={lang ?? undefined} unsure brief inset="mx-0" className="font-serif text-[14px] leading-[1.45] text-[#fffefb] text-pretty" />}
        <span className="font-mono text-[11px] uppercase tracking-[0.054em] text-[rgba(255,254,251,.5)]"><Trans>tap to close</Trans></span>
      </div>
    )}
  </>;
}

/** The same, keeping by itself whether it is open. */
export function AltBadge({ alt, lang, badge }: { alt: string | undefined; lang?: string | null; badge: string }) {
  const [open, setOpen] = useState(false);
  return <AltOverlay alt={alt} lang={lang} open={open} onToggle={setOpen} badge={badge} />;
}

/** Every description of a post's media, written out under it; numbered when there are several files. */
export function AltList({ lang, images, video, slides, className = "mt-2" }: { lang?: string | null; images?: PostImage[]; video?: PostVideo; slides?: MediaSlide[]; className?: string }) {
  const files = slides ? slides.map((slide) => slide.video ?? slide.image ?? slide.audio) : [...(images ?? []), ...(video ? [video] : [])];
  const described = files.flatMap((file, index) => (file.alt ? [{ alt: file.alt, index }] : []));
  if (described.length === 0) return null;
  return <div className={`flex flex-col gap-1.5 ${className}`}>
    {described.map(({ alt, index }) => (
      <div key={index}><p className="text-[13px] leading-[1.45] text-ink2">
        <span className="mr-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-ink">{files.length > 1 ? t`Alt ${index + 1}` : "Alt"}</span>
        {alt}
      </p>
      {lang !== undefined && <Translation text={alt} lang={lang ?? undefined} unsure brief inset="mx-0" className="text-[13px] leading-[1.45] text-ink2" />}</div>
    ))}
  </div>;
}
