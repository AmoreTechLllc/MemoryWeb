import { playInMiniPlayer, returnClip, type MediaItem } from "./miniPlayer";

type Clip = { element: HTMLVideoElement; item: MediaItem };
let shown: Clip | null = null;
/** The clip was playing when its tab was left, and nothing took it over. */
let stopped: HTMLVideoElement | null = null;

/** The clip on screen in Clips. */
export function setShownClip(clip: Clip): () => void {
  shown = clip;
  return () => { if (shown === clip) shown = null; };
}

/** Call from the tap that changes the tab: leaving Clips moves the clip that plays into the mini player, or stops it. */
export function prepareClipTabChange(enteringClips: boolean, keepPlaying: boolean) {
  const element = shown?.element;
  if (enteringClips) {
    if (!returnClip() && element && stopped === element) void element.play().catch(() => undefined);
    stopped = null;
    return;
  }
  if (!shown || !element || element.paused) return;
  const { currentTime: at, muted } = element;
  element.pause();
  if (keepPlaying) playInMiniPlayer(shown.item, { at, muted });
  else stopped = element;
}
