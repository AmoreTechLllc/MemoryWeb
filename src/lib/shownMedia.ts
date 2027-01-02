import type { MediaSlide, Post, PostImage, Reply } from "./api/types";

type Item = Post | Reply;

/** The pictures of a post, apart from the still image that only stands for its video. */
export function picturesOf(item: Item): { pictures: PostImage[]; videoAlone: boolean } {
  // Shown together, one at a time (MediaSlides).
  if (item.slides) return { pictures: [], videoAlone: false };
  const kind = ("mediaKind" in item ? item.mediaKind : undefined) ?? ("kind" in item ? item.kind : undefined);
  const videoAlone = Boolean(item.video) && (kind === "video" || kind === "gif");
  return { pictures: videoAlone ? [] : item.images ?? [], videoAlone };
}

/** Whether a picture or video is shown, which carries its own "Hide again" button. */
export function hasPictures(item: Item): boolean {
  const { pictures, videoAlone } = picturesOf(item);
  return item.slides !== undefined || pictures.length > 0 || videoAlone;
}

/** A set of sounds needs no more room than its players, where a picture or video has its own shape. */
export const soundsOnly = (slides: MediaSlide[]): boolean => slides.every(({ audio }) => audio !== undefined);
