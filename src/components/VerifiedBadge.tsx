import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Verifier } from "../lib/api/accounts";
import { formatLocale } from "../lib/i18n/format";
import { getPlatform } from "../lib/platform";
import Icon from "./ui/Icon";

const LEARN_MORE = "https://bsky.social/about/blog/04-21-2025-verification";
const day = (iso: string) => new Date(iso).toLocaleDateString(formatLocale(), { day: "numeric", month: "short", year: "numeric" });

function VerificationSheet({ by, onClose }: { by: Verifier[]; onClose: () => void }) {
  const ios = getPlatform() === "ios";
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-end bg-black/45" onClick={onClose}>
      <section role="dialog" aria-modal="true" aria-label={t`Verification`} onClick={(event) => event.stopPropagation()} className={`mx-auto max-h-[80dvh] w-full max-w-[480px] overflow-y-auto bg-surface pb-[max(20px,env(safe-area-inset-bottom))] pt-4 text-ink ${ios ? "rounded-t-[30px]" : "rounded-t-[28px]"}`}>
        <div className="flex items-center justify-between px-5">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.045em] text-ink2"><Trans>Verification</Trans></h2>
          <button type="button" aria-label={t`Close`} onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-chip"><Icon name="x" size={16} /></button>
        </div>
        <p className="px-5 text-[15px] font-semibold tracking-[-0.01em]"><Trans>Account is verified</Trans></p>
        <p className="px-5 pb-3.5 pt-1.5 text-[12.5px] leading-[1.5] text-ink2">{by.length
          ? <Trans>This account has a check because trusted sources confirmed who runs it.</Trans>
          : <Trans>This account has a check because Bluesky trusts it to verify others.</Trans>}</p>
        {by.length > 0 && <h3 className="border-t border-hair px-5 pb-1 pt-3 font-mono text-[11px] uppercase tracking-[0.045em] text-ink2"><Trans>Verified by</Trans></h3>}
        {by.map((one) => (
          <div key={one.did} className="flex items-center gap-[11px] px-5 py-2.5">
            <span className={`grid h-[30px] w-[30px] flex-none place-items-center rounded-full ${one.trusted ? "border border-rule text-accent-ico" : "bg-accent text-white"}`}><Icon name="seal-check" size={15} filled /></span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="text-[14px] font-semibold [overflow-wrap:anywhere]">{one.name ?? t`An organization`}</span>
                {one.trusted && <span className="rounded-full border border-rule px-1.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.041em] text-ink2"><Trans>Trusted verifier</Trans></span>}
              </span>
              {one.at && <span className="mt-[3px] block font-mono text-[11px] tracking-[0.023em] text-ink2">{day(one.at)}</span>}
            </span>
          </div>
        ))}
        <p className="mt-1 border-t border-hair px-5 pb-1 pt-3"><a href={LEARN_MORE} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center text-[12.5px] font-semibold text-accent-ico no-underline"><Trans>Learn more about verification</Trans></a></p>
      </section>
    </div>,
    document.body,
  );
}

/** The check beside a verified account's name; it opens who verified the account (design: Paper v3). Nothing for an account that isn't. */
export default function VerifiedBadge({ by }: { by: Verifier[] | null | undefined }) {
  const [open, setOpen] = useState(false);
  if (!by) return null;
  return (
    <>
      <button type="button" aria-label={t`Verified account`} aria-haspopup="dialog" onClick={() => setOpen(true)} className="-m-2 inline-grid flex-none place-items-center p-2 align-middle leading-none text-accent-ico"><Icon name="seal-check" size={18} filled /></button>
      {open && <VerificationSheet by={by} onClose={() => setOpen(false)} />}
    </>
  );
}
