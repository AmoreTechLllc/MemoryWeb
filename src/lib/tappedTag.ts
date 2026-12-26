import type { KeyboardEvent, MouseEvent } from "react";
import { openTag } from "./nav";
import { tagOf } from "./textLinks";

export type InputEvent = MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>;

/** A tap, or Enter on what has the focus. */
export const pressed = (event: InputEvent) => !("key" in event) || event.key === "Enter";

/** In a post's own HTML: opens a tapped hashtag in Paper rather than on the server it was written on. True when it did. */
export function openTappedTag(event: InputEvent): boolean {
  if (!pressed(event)) return false;
  const target = (event.target as HTMLElement).closest<HTMLElement>("[data-tag], a");
  const tag = target?.dataset.tag ?? (target ? tagOf(target.textContent ?? "") : null);
  if (!tag) return false;
  event.preventDefault();
  event.stopPropagation();
  openTag(tag);
  return true;
}
