import { useState } from "react";

/** The labeler's own picture, or its first letter when it has none or it doesn't load. */
export function LabelerFace({ name, src }: { name: string; src?: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  const look = "h-8.5 w-8.5 shrink-0 rounded-[10px] border border-rule bg-chip";
  if (src && src !== failed) return <img src={src} alt="" width={34} height={34} loading="lazy" onError={() => setFailed(src)} className={`${look} object-cover`}/>;
  return <span aria-hidden="true" className={`grid ${look} place-items-center font-serif text-[17px] font-semibold text-ink2`}>{name.replace(/^the\s+/i, "").charAt(0).toUpperCase()}</span>;
}
