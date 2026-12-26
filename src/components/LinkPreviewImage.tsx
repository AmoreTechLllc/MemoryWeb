import { useState } from "react";

/** A link preview's picture; one that doesn't load takes no room. */
export default function LinkPreviewImage({ src, className }: { src: string; className: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) return null;
  return <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(src)} className={className}/>;
}
