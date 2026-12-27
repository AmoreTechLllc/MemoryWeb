import { t } from "@lingui/core/macro";
import type { ReactNode } from "react";
import Icon from "../../components/ui/Icon";

const ROUND = "grid h-10 w-10 flex-none place-items-center rounded-full bg-chip";

/** The top of Explore, of a story and of the results: back, the search field, and what else the screen offers. */
export function SearchTop({ onBack, children, end }: { onBack?: () => void; children: ReactNode; end?: ReactNode }) {
  return (
    <header className="flex flex-none items-center gap-2 px-3.5 pb-2.5 pt-[calc(env(safe-area-inset-top)+8px)]">
      {onBack && <button type="button" aria-label={t`Back`} onClick={onBack} className={ROUND}><Icon name="arrow-left" size={16}/></button>}
      <div className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-chip pl-3.5 pr-1.5 text-ink2">
        <Icon name="magnifying-glass" size={15} className="flex-none"/>
        {children}
      </div>
      {end}
    </header>
  );
}

export function RoundButton({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return <button type="button" aria-label={label} onClick={onPress} className={ROUND}><Icon name={icon} size={16}/></button>;
}

export function ClearButton({ onPress }: { onPress: () => void }) {
  return <button type="button" aria-label={t`Clear search`} onClick={onPress} className="grid h-7.5 w-7.5 flex-none place-items-center rounded-full bg-ink/10 text-ink"><Icon name="x" size={12}/></button>;
}

/** The heading of a part of Explore, with a few words at its side. */
export function PartHeading({ children, aside }: { children: string; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-5 pb-2.5">
      <h2 className="flex-none font-serif text-[22px] font-semibold tracking-[-0.02em]">{children}</h2>
      {typeof aside === "string" ? <span className="truncate font-mono text-[10.5px] uppercase tracking-[0.05em] text-ink2">{aside}</span> : aside}
    </div>
  );
}
