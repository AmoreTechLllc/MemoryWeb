import { ICON_MAP } from "../../lib/iconMap";
import { getPlatform } from "../../lib/platform";

type IconProps = {
  name: string;
  size?: number;
  filled?: boolean;
  phosphor?: boolean;
  className?: string;
};

// iPhone gets Apple-style icons (Framework7 Icons), Android gets Material Symbols.
export default function Icon({
  name,
  size = 20,
  filled = false,
  phosphor = false,
  className = "",
}: IconProps) {
  if (phosphor) {
    return (
      <i
        className={`${filled ? "ph-fill" : "ph"} ph-${name} select-none ${className}`}
        style={{ fontSize: size, lineHeight: 1 }}
        aria-hidden="true"
      />
    );
  }

  const entry = ICON_MAP[name];

  if (entry && getPlatform() === "ios") {
    const glyph = filled && entry[1] ? entry[1] : entry[0];
    return (
      <i
        className={`f7-icons select-none ${className}`}
        style={{ fontSize: size, lineHeight: 1 }}
        aria-hidden="true"
      >
        {glyph}
      </i>
    );
  }

  return (
    <span
      className={`material-symbols-rounded select-none leading-none ${className}`}
      style={{
        fontSize: size,
        fontVariationSettings: `'FILL' ${filled ? 1 : 0}`,
      }}
      aria-hidden="true"
    >
      {entry ? entry[2] : name}
    </span>
  );
}
