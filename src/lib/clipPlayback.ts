export function prepareClipTabChange(enteringClips: boolean, keepPlaying: boolean) {
  const video = document.querySelector<HTMLVideoElement>(".app-fullscreen-media video");
  if (!video) return;
  const legacyVideo = video as HTMLVideoElement & {
    webkitPresentationMode?: string;
    webkitSetPresentationMode?: (mode: string) => void;
  };

  if (enteringClips) {
    if (document.pictureInPictureElement === video) void document.exitPictureInPicture().catch(() => undefined);
    if (legacyVideo.webkitPresentationMode === "picture-in-picture") legacyVideo.webkitSetPresentationMode?.("inline");
    void video.play().catch(() => undefined);
    return;
  }

  if (video.paused) return;
  if (!keepPlaying) {
    if (document.pictureInPictureElement === video) void document.exitPictureInPicture().catch(() => undefined);
    if (legacyVideo.webkitPresentationMode === "picture-in-picture") legacyVideo.webkitSetPresentationMode?.("inline");
    video.pause();
    return;
  }
  if (document.pictureInPictureElement === video || legacyVideo.webkitPresentationMode === "picture-in-picture") return;
  if (video.requestPictureInPicture) {
    void video.requestPictureInPicture().catch(() => video.pause());
  } else if (legacyVideo.webkitSetPresentationMode) {
    legacyVideo.webkitSetPresentationMode("picture-in-picture");
  } else {
    video.pause();
  }
}
