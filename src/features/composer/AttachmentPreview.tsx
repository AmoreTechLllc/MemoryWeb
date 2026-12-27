import { t } from "@lingui/core/macro";
import { useState } from "react";
import Icon from "../../components/ui/Icon";
import { claimPlayback } from "../../lib/videoSource";
import type { AttachmentKind } from "./attachments";

type Previewed = { url: string; name: string; alt: string; kind: AttachmentKind };

/** A chosen file as it will look. A format that this browser can't show gets its name instead; it still uploads. */
export function AttachmentPreview({ item, controls = false, className = "" }: { item: Previewed; controls?: boolean; className?: string }) {
  const [unshown, setUnshown] = useState(false);
  if (item.kind === "audio" || unshown) {
    return <div role="group" aria-label={item.alt || item.name} className={`flex flex-col items-center justify-center gap-2 bg-tint px-3 text-ink2 ${className}`}>
      <Icon name={item.kind === "audio" ? "music-note" : item.kind === "video" ? "play" : "image"} size={22}/>
      <span className="line-clamp-2 max-w-full break-all text-center text-[11px] leading-tight">{item.name}</span>
      {item.kind === "audio" && !unshown && <audio controls onPlay={(event) => claimPlayback(event.currentTarget)} preload="metadata" src={item.url} onError={() => setUnshown(true)} aria-label={t`Play ${item.name}`} className="h-8 w-full"/>}
    </div>;
  }
  if (item.kind === "video") {
    // The fragment has iPhones draw the first frame before playing.
    return <video src={`${item.url}#t=0.001`} controls={controls} onPlay={(event) => claimPlayback(event.currentTarget)} muted={!controls} playsInline preload="metadata" onError={() => setUnshown(true)} aria-label={item.alt || item.name} className={`bg-black object-cover ${className}`}/>;
  }
  return <img src={item.url} alt={item.alt} onError={() => setUnshown(true)} className={`object-cover ${className}`}/>;
}
