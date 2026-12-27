import { t } from "@lingui/core/macro";
import { reachTexts, type BlockReach } from "../lib/blockReach";

export function ReachOptions({ value, onChange, texts, disabled }: { value: BlockReach; onChange: (reach: BlockReach) => void; texts: Record<BlockReach, string>; disabled?: boolean }) {
  return <div role="radiogroup" aria-label={t`Where the block applies`} className="mt-4 overflow-hidden rounded-[14px] border border-rule">
    {(["everywhere", "private"] as const).map((reach) => {
      const on = value === reach;
      return <label key={reach} className={`flex cursor-pointer items-start gap-3 border-t border-hair px-3.5 py-3 first:border-t-0 ${on ? "bg-chip" : ""}`}>
        <input type="radio" name="block-reach" value={reach} checked={on} disabled={disabled} onChange={() => onChange(reach)} className="mt-[3px] h-[17px] w-[17px] shrink-0 accent-accent"/>
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-semibold">{reach === "everywhere" ? t`Everywhere` : t`Private`}</span>
          <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-ink2">{texts[reach]}</span>
        </span>
      </label>;
    })}
  </div>;
}

export function BlockReachChoice({ value, onChange, network, disabled }: { value: BlockReach; onChange: (reach: BlockReach) => void; network: string; disabled?: boolean }) {
  return <ReachOptions value={value} onChange={onChange} texts={reachTexts(network)} disabled={disabled}/>;
}
