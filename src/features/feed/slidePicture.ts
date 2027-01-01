/** Beyond this many screen pixels to one of its own, a picture looks soft; beyond the second, blurred. */
const SOFT = 1.5;
const BLURRED = 2;
/** Room at both sides for the picture to move while the slide is dragged, as HeroCarousel lays it out. */
const OVERSCAN = 30;
/** At least this much of a picture's width or height stays in sight when it is cut to fit. */
const LEAST_SHOWN = 0.4;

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
  // A tall picture on a wide slide would keep only a strip of its middle.
  if (frame.height < least * height * LEAST_SHOWN) return { fit: "small" };
  // A very wide one would lose its sides, so its band is lower.
  const band = Math.min(height * Math.max(least, SOFT / ratio), (least * height) / LEAST_SHOWN);
  return band >= frame.height * 0.9 ? { fit: "fill" } : { fit: "band", height: Math.round(band) };
}

/** The shape a picture shown whole gets: its own, except that a sliver is cut to one that can be made out. */
export const wholeShape = ({ width, height }: Size) => Math.min(2.4, Math.max(9 / 16, width / height));

/** What a slide needs besides its picture and title: the labels, who posted it, the dots and the gaps between. */
const AROUND_TITLE = 135;
const TITLE_LINE = 30.5;
/** Room for a picture shown whole, with the gap under it. */
const PICTURE_ROOM = 126;

/** A line naming the author, with the gap over it. */
export const BYLINE = 32;

/** How many lines a title gets above which something has to stay in sight, on a slide with `height` left below the header. */
export const titleLines = (height: number) => Math.min(4, Math.max(2, Math.floor((height - PICTURE_ROOM - AROUND_TITLE) / TITLE_LINE)));
