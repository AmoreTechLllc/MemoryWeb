import { t } from "@lingui/core/macro";
import { useState, type ReactNode } from "react";
import type { MediaSlide } from "../lib/api/types";
import { awaitedVideo } from "../lib/miniPlayer";
import { AltOverlay } from "./AltText";
import { AudioAttachment } from "./MediaCover";
import Picture from "./Picture";
import SlideTrack from "./SlideTrack";
import VideoPlayer, { AnimatedImage } from "./VideoPlayer";

/**
 * Several files of a post that aren't all pictures, in their author's order: swiped through one at a time, as a set of
 * pictures is. Opened from the mini player, it starts at the video that plays there. `children` go on top (its "Hide
 * again" button, which `corner` leaves room for).
 */
export default function MediaSlides({ slides, from, lang, className, contain = false, showAlt = true, corner = false, children }: {
  slides: MediaSlide[];
  /** Whose post it is and where, for the mini player. */
  from: { name: string; handle?: string; avatar?: string; page?: string; author?: string };
  /** The language of the post, for its descriptions. */
  lang?: string | null;
  className: string;
  contain?: boolean;
  /** Off where every description is written out already. */
  showAlt?: boolean;
  corner?: boolean;
  children?: ReactNode;
}) {
  const [shot, setShot] = useState(() => {
    const awaited = awaitedVideo();
    return awaited === null ? 0 : Math.max(0, slides.findIndex(({ video }) => video?.src === awaited));
  });
  const [altOpen, setAltOpen] = useState(false);
  const current = slides[Math.min(shot, slides.length - 1)];
  const fit = contain ? "object-contain" : "object-cover";
  const { name, handle, avatar, page, author } = from;
  return (
    <SlideTrack
      count={slides.length}
      shot={shot}
      onShot={(next) => {
        setShot(next);
        setAltOpen(false);
      }}
      className={className}
      pill={corner ? "right-[52px] top-[15px]" : undefined}
      dots={current.video ? "none" : current.audio ? "dark" : "light"}
      slide={(index) => {
        const { video, audio, image } = slides[index];
        if (video) return <VideoPlayer key={video.src} video={video} contain={contain} from={{ title: t`Video by ${name}`, by: handle, page, author }} />;
        // Its description is its title there.
        if (audio) return <div className="flex h-full min-h-[150px] overflow-y-auto px-4 pb-8 pt-12"><AudioAttachment audio={audio} from={{ name, avatar, page, author }} className="m-auto w-full min-w-0" /></div>;
        return image.gif
          ? <AnimatedImage src={image.src} still={image.still} alt={image.alt ?? ""} className={`h-full w-full ${fit}`} />
          : <Picture src={image.src} alt={image.alt ?? ""} loading="lazy" className={`h-full w-full ${fit}`} />;
      }}
    >
      <AltOverlay lang={lang} alt={(current.video ?? current.image)?.alt} open={altOpen} onToggle={setAltOpen} badge={showAlt ? "left-[11px] top-[10px]" : undefined} />
      {children}
    </SlideTrack>
  );
}
