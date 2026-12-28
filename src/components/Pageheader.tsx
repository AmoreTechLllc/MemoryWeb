import { t } from "@lingui/core/macro";
import Icon from "./ui/Icon";
import { goBackToOpener } from "../lib/nav";

// The header for pages you open on top of a tab: a back arrow and a title
export default function PageHeader({ title, onBack = () => goBackToOpener() }: { title: string; onBack?: () => void }) {
  return (
    <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-hair bg-bg/90 px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur">
      <button
        onClick={onBack}
        aria-label={t`Back`}
        className="grid h-8.5 w-8.5 place-items-center rounded-full bg-chip transition-opacity active:opacity-70"
      >
        <Icon name="arrow-left" size={18} />
      </button>
      <span className="font-mono text-[11px] uppercase tracking-wider text-ink2">
        {title}
      </span>
    </header>
  );
}