import { t } from "@lingui/core/macro";
import Icon from "./ui/Icon";
import type { LinkCard } from "../lib/api/types";
import { playInMiniPlayer } from "../lib/miniPlayer";
import { findPeertubeVideo } from "../lib/peertube";
import { playsHere } from "../lib/videoLinks";
import { youtubeVideo } from "../lib/youtube";

/** On a link to a video on YouTube or a PeerTube server: plays it in the mini player instead of leaving Paper. */
export default function LinkPlayButton({ link, by, page, author, className = "" }: { link: LinkCard; by: string; page?: string; /** The account whose post it is in. */ author?: string; /** The size of the link's picture, which it goes over. */ className?: string }) {
  const youtube = youtubeVideo(link.url) !== null;
  if (!playsHere(link)) return null;
  const play = (event: React.MouseEvent) => {
    event.stopPropagation();
    const item = { src: link.url, title: link.title, by, author, image: link.image, page, link: link.url };
    if (youtube) playInMiniPlayer({ kind: "youtube", ...item });
    else playInMiniPlayer({ kind: "video", ...item }, { find: () => findPeertubeVideo(link.url) });
  };
  if (!link.image) return (
    <button type="button" aria-label={t`Play video: ${link.title}`} onClick={play} className="mx-3.5 mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-4 text-[13.5px] font-semibold text-bg active:opacity-80">
      <Icon name="play" size={15} filled/> Play here
    </button>
  );
  return (
    <div className={`pointer-events-none absolute left-0 top-0 z-[1] grid place-items-center ${className}`}>
      <button
        type="button"
        aria-label={t`Play video: ${link.title}`}
        onClick={play}
        className="pointer-events-auto grid h-14 w-14 place-items-center rounded-full border border-white/30 bg-[rgba(12,11,9,.52)] text-[#fffefb] backdrop-blur-[4px] active:opacity-80"
      >
        <Icon name="play" size={22} filled className="ml-0.5"/>
      </button>
    </div>
  );
}
