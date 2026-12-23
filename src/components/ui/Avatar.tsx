import { useState } from "react";
import type { CSSProperties } from "react";
import { initialsOf } from "../../lib/initials";

type AvatarProps = {
  name: string
  src?: string
  size?: number
  className?: string
  style?: CSSProperties
}

export default function Avatar({ name, src, size = 40, className = "", style }: AvatarProps) {
  // The address that failed, not a flag, so a new picture for the same avatar is tried again.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  if (src && src !== failedSrc) {
    return (
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        onError={() => setFailedSrc(src)}
        // The circle shows while a slow picture loads; its alt text would otherwise spill over it.
        className={`shrink-0 rounded-full bg-chip object-cover text-transparent ${className}`}
        style={{ width: size, height: size, ...style }}
      />
    )
  }

  return (
    <div
      role="img"
      className={`grid shrink-0 place-items-center rounded-full bg-chip font-mono font-medium text-ink2 ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.34, ...style }}
      aria-label={name}
    >
      {initialsOf(name)}
    </div>
  )
}
