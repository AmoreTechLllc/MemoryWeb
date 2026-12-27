/** Beyond this many screen pixels to one of its own, a picture looks soft; beyond the second, blurred. */
const SOFT = 1.5;
const BLURRED = 2;
/** Room at both sides for the picture to move while the slide is dragged, as HeroCarousel lays it out. */
const OVERSCAN = 30;

/** YouTube's smaller stills are 4:3 with black bars above and below the picture, which are cut off. */
export const hasBars = (src: string) => /^https:\/\/i\d?\.ytimg\.com\/.*\/(?:hq|sd)?default\.jpg/.test(src);

type Size = { width: number; height: number };

/**
 * How a slide shows its picture without blowing it up until it blurs: `fill` covers the slide; `band` covers its top,
 * `height` high, and fades out under the words; `small` is shown whole in the middle, at about its own size.
 */
export function pictureFit(picture: Size, frame: Size, pixelRatio: number): { fit: "fill" | "small" } | { fit: "band"; height: number } {
  const { width, height } = picture;
  // More than three to a point can't be told apart.
  const ratio = Math.min(3, Math.max(1, pixelRatio));
  const least = (frame.width + 2 * OVERSCAN) / width;
  if (least * ratio > BLURRED || (Math.min(width, height) < 320 && width < 600)) return { fit: "small" };
  const band = height * Math.max(least, SOFT / ratio);
  return band >= frame.height * 0.9 ? { fit: "fill" } : { fit: "band", height: Math.round(band) };
}
