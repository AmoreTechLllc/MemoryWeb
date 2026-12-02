import type { CSSProperties } from "react";

type AvatarProps = {
  name: string
  src?: string
  size?: number
  className?: string
  style?: CSSProperties
}

export default function Avatar({ name, src, size = 40, className = "", style }: AvatarProps) {
  const initials = name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        className={`shrink-0 rounded-full object-cover ${className}`}
        style={{ width: size, height: size, ...style }}
      />
    )
  }

  return (
    <div
      className={`grid shrink-0 place-items-center rounded-full bg-chip font-mono font-medium text-ink2 ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.34, ...style }}
      aria-label={name}
    >
      {initials}
    </div>
  )
}
