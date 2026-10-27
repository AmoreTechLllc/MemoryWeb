import Icon from "./Icon";

const compact = new Intl.NumberFormat("en", { notation: "compact" });

type ActionButtonProps = {
  icon: string;
  label: string;
  count?: number;
  active?: boolean;
  activeTone?: "accent" | "love";
  onClick?: () => void;
};

export default function ActionButton({
  icon,
  label,
  count,
  active,
  activeTone = "accent",
  onClick,
}: ActionButtonProps) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={`flex items-center gap-1.5 rounded-full py-1 pr-2 transition-opacity active:opacity-60 ${
        active ? (activeTone === "love" ? "text-[#d74355]" : "text-accent") : "text-ink2"
      }`}
    >
      <Icon name={icon} size={20} filled={active} />
      {count !== undefined && count > 0 && (
        <span className="font-mono text-[11px] tabular-nums">
          {compact.format(count)}
        </span>
      )}
    </button>
  );
}
