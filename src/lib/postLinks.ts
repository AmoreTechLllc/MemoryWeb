import type { KeyboardEvent, MouseEvent } from "react";
import { personPath } from "./api/accounts";
import { go, openTag } from "./nav";
import { mentionOf, tagOf } from "./textLinks";

export type InputEvent = MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>;

/** A tap, or Enter on what has the focus. */
export const pressed = (event: InputEvent) => !("key" in event) || event.key === "Enter";

/** In a post's own HTML: opens a tapped hashtag or mention in Paper rather than on the server it was written on. */
export function openTapped(event: InputEvent): void {
  if (!pressed(event)) return;
  const target = (event.target as HTMLElement).closest<HTMLElement>("[data-tag], [data-mention], a");
  if (!target) return;
  const said = target.textContent ?? "";
  const tag = target.dataset.tag ?? tagOf(said);
  const mention = target.dataset.mention ?? mentionOf(said, target.getAttribute("href"));
  if (!tag && !mention) return;
  event.preventDefault();
  event.stopPropagation();
  if (tag) openTag(tag);
  else if (mention) go(personPath(mention));
}
