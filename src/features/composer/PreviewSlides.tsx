import { useState } from "react";
import SlideTrack from "../../components/SlideTrack";
import type { AttachmentKind } from "./attachments";
import { AttachmentPreview } from "./AttachmentPreview";

type Previewed = { url: string; name: string; alt: string; kind: AttachmentKind };

/** The carousel that several files of a new post make, as it will be swiped through once it is out. */
export default function PreviewSlides({ items, className }: { items: Previewed[]; className: string }) {
  const [shot, setShot] = useState(0);
  const at = Math.min(shot, items.length - 1);
  const { kind, alt } = items[at];
  return <SlideTrack
    count={items.length}
    shot={at}
    onShot={setShot}
    className={className}
    dots={kind === "video" ? "none" : kind === "audio" ? "dark" : "light"}
    slide={(index) => <AttachmentPreview key={items[index].url} item={items[index]} controls={items[index].kind === "video"} className="h-full w-full"/>}
  >
    {alt.trim() && kind !== "audio" && <span className="pointer-events-none absolute left-[11px] top-[10px] rounded-[5px] border border-white/30 bg-black/65 px-1.5 py-[3px] font-mono text-[9px] tracking-[0.05em] text-white">ALT</span>}
  </SlideTrack>;
}
