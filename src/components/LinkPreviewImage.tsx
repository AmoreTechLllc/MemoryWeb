import { useState } from "react";

/**
 * A link preview's picture; one that doesn't load takes no room. In a wide frame, a cover or poster (as tall as it is
 * wide, or taller) is shown whole over a blurred copy of itself instead of being cut to a strip.
 */
export default function LinkPreviewImage({ src, className, wide = false }: { src: string; className: string; wide?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const [upright, setUpright] = useState<string | null>(null);
  if (failed === src) return null;
  const whole = wide && upright === src;
  const picture = (
    <img
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(src)}
      onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => { if (naturalHeight && naturalWidth / naturalHeight < 1.25) setUpright(src); }}
      className={wide ? `relative h-full w-full ${whole ? "object-contain" : "object-cover"}` : className}
    />
  );
  if (!wide) return picture;
  return (
    <span data-preview className={`relative block overflow-hidden bg-chip ${className}`}>
      {whole && <img src={src} alt="" aria-hidden="true" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-xl"/>}
      {picture}
    </span>
  );
}
