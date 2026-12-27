import Icon from "./ui/Icon";
import type { LinkCard } from "../lib/api/types";
import { playInMiniPlayer } from "../lib/miniPlayer";
import { findPeertubeVideo, peertubeApi } from "../lib/peertube";

/** Over the picture of a link to a video on a PeerTube server: plays it in the mini player instead of leaving Paper. */
export default function LinkPlayButton({ link, by, page, className }: { link: LinkCard; by: string; page: string; className: string }) {
  if (!link.image || peertubeApi(link.url) === null) return null;
  return (
    <div className={`pointer-events-none absolute inset-x-0 top-0 z-[1] grid place-items-center ${className}`}>
      <button
        type="button"
        aria-label={`Play video: ${link.title}`}
        onClick={(event) => {
          event.stopPropagation();
          playInMiniPlayer({ kind: "video", src: link.url, title: link.title, by, image: link.image, page, link: link.url }, { find: () => findPeertubeVideo(link.url) });
        }}
        className="pointer-events-auto grid h-14 w-14 place-items-center rounded-full border border-white/30 bg-[rgba(12,11,9,.52)] text-[#fffefb] backdrop-blur-[4px] active:opacity-80"
      >
        <Icon name="play" size={22} filled className="ml-0.5"/>
      </button>
    </div>
  );
}
