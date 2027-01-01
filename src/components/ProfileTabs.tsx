import { t } from "@lingui/core/macro";
import { named } from "../lib/i18n/named";

/** A profile's tabs: the same pills as Home's feeds (design: Paper v3). */
export default function ProfileTabs<Tab extends string>({ tabs, active, onPick }: { tabs: readonly Tab[]; active: Tab; onPick: (tab: Tab) => void }) {
  return (
    <div role="tablist" aria-label={t`Profile`} className="mt-3.5 flex gap-2 overflow-x-auto border-b border-rule pb-3 pl-3.5 pr-5 scrollbar-none">
      {tabs.map((tab) => (
        <button key={tab} role="tab" aria-selected={active === tab} type="button" onClick={() => onPick(tab)}
          className={`flex-none whitespace-nowrap rounded-full border px-3.5 py-2 text-[13px] font-semibold transition-colors ${active === tab ? "border-ink bg-ink text-bg" : "border-rule bg-surface text-ink"}`}>
          {named(tab)}
        </button>
      ))}
    </div>
  );
}
