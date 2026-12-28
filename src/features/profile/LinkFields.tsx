import { useState } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import Icon from "../../components/ui/Icon";
import { MAX_PROFILE_LINKS } from "../../lib/api/profileLinks";

export type LinkDraft = { key: number; title: string; url: string };

/** The links of your profile while you edit it: their titles, addresses and order. */
export default function LinkFields({ links, onChange, disabled, address }: { links: LinkDraft[]; onChange: (links: LinkDraft[]) => void; disabled: boolean; /** Your profile's own address, for others to link back to. */ address: string | null }) {
  const [copied, setCopied] = useState<"no" | "yes" | "refused">("no");
  const copy = async () => navigator.clipboard.writeText(address!).then(() => setCopied("yes")).catch(() => setCopied("refused"));
  const set = (index: number, change: Partial<LinkDraft>) => onChange(links.map((link, at) => (at === index ? { ...link, ...change } : link)));
  const moveUp = (index: number) => {
    const next = [...links];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    onChange(next);
  };
  const input = "h-10 w-full rounded-xl border border-rule bg-bg px-3 text-sm outline-none";
  return (
    <fieldset disabled={disabled} className="mt-3">
      <legend className="text-xs font-semibold"><Trans>Links</Trans></legend>
      {links.map((link, index) => (
        <div key={link.key} className="mt-2 flex items-center gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <input aria-label={t`Title of link ${index + 1}`} placeholder={t`Title (optional)`} maxLength={255} value={link.title} onChange={(event) => set(index, { title: event.target.value })} className={input} />
            <input aria-label={t`Address of link ${index + 1}`} placeholder="example.com" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={2048} value={link.url} onChange={(event) => set(index, { url: event.target.value })} className={input} />
          </div>
          <div className="flex flex-none flex-col gap-1.5">
            <button type="button" aria-label={t`Move link ${index + 1} up`} disabled={index === 0} onClick={() => moveUp(index)} className="grid h-10 w-10 place-items-center rounded-full bg-chip text-ink disabled:opacity-40"><Icon name="arrow-up" size={15} /></button>
            <button type="button" aria-label={t`Remove link ${index + 1}`} onClick={() => onChange(links.filter((_, at) => at !== index))} className="grid h-10 w-10 place-items-center rounded-full bg-chip text-ink"><Icon name="trash" size={15} /></button>
          </div>
        </div>
      ))}
      {links.length < MAX_PROFILE_LINKS && <button type="button" onClick={() => onChange([...links, { key: Math.max(0, ...links.map(({ key }) => key)) + 1, title: "", url: "" }])} className="mt-2.5 inline-flex h-10 items-center gap-1.5 rounded-full border border-rule px-4 text-[13px] font-semibold text-ink"><Icon name="plus" size={13} /><Trans>Add link</Trans></button>}
      <p className="mt-2 text-[12px] leading-[1.45] text-ink2"><Trans>To get a check on a link, link back to your profile from there. On Mastodon, paste your profile address into your profile. On your own website, add a link to it with rel=&quot;me&quot;.</Trans></p>
      {address && <button type="button" onClick={() => void copy()} className="mt-2 inline-flex h-10 items-center gap-1.5 rounded-full border border-rule px-4 text-[13px] font-semibold text-ink"><Icon name={copied === "yes" ? "check" : "link"} size={13} /><span aria-live="polite">{copied === "yes" ? <Trans>Copied</Trans> : <Trans>Copy profile address</Trans>}</span></button>}
      {address && copied === "refused" && <p className="mt-2 select-all break-all text-[12px] text-ink">{address}</p>}
    </fieldset>
  );
}
