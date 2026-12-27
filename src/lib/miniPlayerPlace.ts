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
