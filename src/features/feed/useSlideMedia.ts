import { useCallback } from "react";
import type { HeroSlide } from "../../lib/api/types";
import { isHttpUrl } from "../../lib/sanitizeHtml";
import { playInMiniPlayer, toggleAudio, toggleMiniPlayer, useMiniPlayer, miniPlayer } from "../../lib/miniPlayer";
import { postPage } from "../../lib/nav";
import { findPeertubeVideo, peertubeApi } from "../../lib/peertube";
import { youtubeVideo } from "../../lib/youtube";

/** What a slide plays in the mini player: an episode, a post's own video, or one on YouTube or a PeerTube server. Other sites play theirs on their page. */
export function mediaOf(slide: HeroSlide) {
  const video = slide.kind === "video" ? slide.post?.video : undefined;
  const lookedUp = slide.kind === "video" && !video && slide.link && peertubeApi(slide.link.url) !== null;
  const youtube = slide.kind === "video" && !video && slide.link && youtubeVideo(slide.link.url) !== null;
  const src = slide.kind === "podcast" ? slide.audio : video?.src ?? (lookedUp || youtube ? slide.link!.url : undefined);
  if (!src) return null;
  return {
    kind: slide.kind === "podcast" ? ("audio" as const) : youtube ? ("youtube" as const) : ("video" as const),
    src,
    title: slide.title,
    by: slide.who,
    image: slide.image,
    captions: video?.captions,
    author: slide.post?.author.id,
    page: slide.post ? postPage(slide.post) : slide.postId ? `/post/${slide.postId}/` : undefined,
    link: isHttpUrl(slide.link?.url) ? slide.link!.url : undefined,
    lookedUp: Boolean(lookedUp),
  };
}

/**
 * Plays the carousel's episodes and videos, in the mini player: they go on wherever the reader goes, also once their
 * slide is gone. Nothing is fetched from where they are before the reader taps play.
 */
export function useSlideMedia(slides: HeroSlide[]) {
  const player = useMiniPlayer();
  const open = player.item && slides.find((slide) => mediaOf(slide)?.src === player.item!.src);
  const toggle = useCallback((slide: HeroSlide) => {
    const media = mediaOf(slide);
    if (!media) return;
    const { lookedUp, ...item } = media;
    if (item.kind === "audio") toggleAudio(item);
    else if (miniPlayer().item?.src === item.src) toggleMiniPlayer();
    else playInMiniPlayer(item, lookedUp ? { find: () => findPeertubeVideo(item.src) } : {});
  }, []);
  return { playing: open && player.playing ? open.id : null, toggle };
}
