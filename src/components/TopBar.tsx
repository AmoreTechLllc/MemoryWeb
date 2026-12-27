import { t } from "@lingui/core/macro";
import { f7 } from "framework7-react";
import Icon from "./ui/Icon";
import { useActivityBadge } from "../lib/api/activity";

type TopBarProps = {
  onMenu: () => void;
};

function RoundButton({
  icon,
  label,
  badge,
  onClick,
}: {
  icon: string;
  label: string;
  badge?: string;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className="relative grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-chip text-ink transition-opacity active:opacity-70"
    >
      <Icon name={icon} size={18} />
      {badge && (
        <span className="absolute -right-[3px] -top-0.5 grid h-4 min-w-4 place-items-center rounded-full border-[1.5px] border-[rgba(12,11,9,.35)] bg-[#c8412a] px-1 font-mono text-[11px] font-semibold text-white">
          {badge}
        </span>
      )}
    </button>
  );
}

export default function TopBar({ onMenu }: TopBarProps) {
  const activityBadge = useActivityBadge();
  return (
    <header className="sticky top-0 z-20 bg-bg/90 px-5 pb-2 pt-[calc(env(safe-area-inset-top)+14px)] backdrop-blur">
      <div className="flex items-center gap-3">
        <RoundButton
          icon="left_panel_open"
          label={t`Open panel`}
          onClick={onMenu}
        />

        <h1 className="flex-1 font-serif text-[28px] font-semibold leading-none tracking-[-0.02em]">
          Paper
        </h1>

        <div className="flex gap-[9px]">
          <RoundButton
            icon="notifications"
            label={t`Notifications`}
            badge={activityBadge}
            onClick={() => f7.views.main.router.navigate("/activity/")}
          />
        </div>
      </div>
    </header>
  );
}
