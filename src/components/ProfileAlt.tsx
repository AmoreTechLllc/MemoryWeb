import { t } from "@lingui/core/macro";
import { useState } from "react";
import { Translation } from "./PostBody";

/** The ALT badge on a profile photo or banner, where its owner described it; a tap reads the description. */
export default function ProfileAlt({ of, alt }: { of: "avatar" | "banner"; alt: string | null | undefined }) {
  const [open, setOpen] = useState(false);
  if (!alt) return null;
  const banner = of === "banner";
  return <>
    <button type="button" aria-label={banner ? t`Read banner description` : t`Read profile photo description`} aria-expanded={open} onClick={() => setOpen((shown) => !shown)} className={`absolute z-10 rounded-[5px] bg-black/65 px-1.5 py-[3px] font-mono text-[9px] font-semibold tracking-[0.05em] text-white after:absolute after:-inset-3 ${banner ? "bottom-2 right-3" : "bottom-1 left-0"}`}>ALT</button>
    {open && <div role="status" className={`dark absolute z-20 max-h-[136px] overflow-y-auto rounded-lg bg-black/80 px-3 py-2 text-[12px] leading-[1.4] text-white ${banner ? "bottom-9 right-3 max-w-[230px]" : "bottom-full left-0 mb-2 w-[230px]"}`}>{alt}<Translation text={alt} brief inset="mx-0" className="text-[12px] leading-[1.4] text-white" /></div>}
  </>;
}
