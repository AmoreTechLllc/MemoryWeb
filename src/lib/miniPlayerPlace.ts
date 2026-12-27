export type Corner = "tl" | "tr" | "bl" | "br";
type Box = { left: number; top: number; width: number; height: number };

/** Sideways speed, in px per ms, that counts as a flick. */
const FLICK = 0.9;

/** Where the mini player goes when it is let go: the nearest corner, or closed when it was pushed off a side. */
export function settle(box: Box, area: Box, velocity = 0): Corner | "close" {
  const middle = box.left + box.width / 2;
  const seen = Math.min(box.left + box.width, area.left + area.width) - Math.max(box.left, area.left);
  if (seen < box.width * 0.6) return "close";
  // Flicked at the side it is already against, it goes off it.
  if (velocity < -FLICK && box.left < area.left) return "close";
  if (velocity > FLICK && box.left + box.width > area.left + area.width) return "close";
  return `${box.top + box.height / 2 < area.top + area.height / 2 ? "t" : "b"}${middle < area.left + area.width / 2 ? "l" : "r"}`;
}

const WIDE = 16 / 9;
/** Room for its four buttons beside the grip. */
const NARROWEST = 180;
/** YouTube's rules ask for this much, both ways. */
const YOUTUBE_LEAST = 200;
const MARGIN = 28;

/** How wide a player is before anybody resized it. */
export function usualSize(youtube: boolean, screenWidth: number): number {
  if (youtube) return screenWidth >= 760 ? 480 : 320;
  return screenWidth >= 760 ? 288 : 200;
}

/**
 * The picture's box for a size, which is how wide a 16:9 video is at it. A video of another shape gets as much room,
 * in its own shape; what doesn't fit on the screen is made smaller. `extra` is what stands above the picture.
 */
export function boxFor(size: number, ratio: number, area: { width: number; height: number }, youtube = false, extra = 0): { width: number; height: number } {
  const least = youtube ? YOUTUBE_LEAST : NARROWEST;
  const widest = Math.max(least, area.width - MARGIN);
  const tallest = Math.max(youtube ? YOUTUBE_LEAST : 0, area.height * 0.62 - extra);
  const wanted = size * Math.sqrt(Math.min(ratio, WIDE) / WIDE);
  const width = Math.min(widest, Math.max(least, Math.min(wanted, tallest * ratio)));
  const height = Math.min(Math.max(youtube ? YOUTUBE_LEAST : 0, width / ratio), Math.max(tallest, least / WIDE));
  return { width: Math.round(width), height: Math.round(height) };
}

/** The size after its inner corner was dragged by this much: away from the corner it sits in is larger. */
export function resized(size: number, corner: Corner, dx: number, dy: number, ratio: number): number {
  const across = corner.endsWith("r") ? -dx : dx;
  const along = (corner.startsWith("b") ? -dy : dy) * ratio;
  const change = Math.abs(across) > Math.abs(along) ? across : along;
  return clampSize(size + change / Math.sqrt(Math.min(ratio, WIDE) / WIDE));
}

export const clampSize = (size: number) => Math.round(Math.min(960, Math.max(NARROWEST, size)));
