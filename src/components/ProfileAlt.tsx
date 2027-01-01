import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Translation } from "./PostBody";
import Icon from "./ui/Icon";

export type AltOf = "avatar" | "banner";

/** The ALT badge on a profile photo or banner, where its owner described it; a tap shows the description below the counts. */
export function ProfileAlt({ of, alt, open, onToggle }: { of: AltOf; alt: string | null | undefined; open: boolean; onToggle: () => void }) {
  if (!alt) return null;
  const banner = of === "banner";
  return <button type="button" aria-label={banner ? t`Read banner description` : t`Read profile photo description`} aria-expanded={open} onClick={onToggle} className={`absolute z-10 rounded-[6px] bg-[rgba(12,11,9,.66)] px-1.5 py-[3px] font-mono text-[11px] font-medium leading-normal tracking-[0.036em] text-[#fffefb] after:absolute after:-inset-2.5 ${banner ? "bottom-3 right-4" : "-left-[5px] bottom-px"}`}>ALT</button>;
}

/** The description of the photo or the banner, once asked for (design: Paper v3). */
export function ProfileAltText({ of, alt, onClose }: { of: AltOf; alt: string | null | undefined; onClose: () => void }) {
  if (!alt) return null;
  return (
    <div role="status" className="mt-3 flex items-start gap-2.5 rounded-2xl bg-chip py-[11px] pl-3.5 pr-3">
      <span className="mt-0.5 flex-none font-mono text-[11px] uppercase tracking-[0.045em] text-ink2">{of === "banner" ? <Trans>Banner</Trans> : <Trans>Avatar</Trans>}</span>
      <div className="min-w-0 flex-1 text-[13px] leading-[1.45] text-ink [overflow-wrap:anywhere]">{alt}<Translation text={alt} brief inset="mx-0" className="text-[13px] leading-[1.45] text-ink" /></div>
      <button type="button" aria-label={t`Close description`} onClick={onClose} className="relative grid h-6 w-6 flex-none place-items-center rounded-full text-ink2 after:absolute after:-inset-2.5"><Icon name="x" size={12} /></button>
    </div>
  );
}
