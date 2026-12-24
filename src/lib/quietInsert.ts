/**
 * Puts newer posts into a list someone is reading, only where that moves nothing they see: above what is on screen,
 * below it, or nowhere yet. The caller keeps the scroll position for what goes in above.
 */

/** What the reader has on screen: the first and last post showing any part, and whether the start of the list is in view. */
export type OnScreen = { first: number; last: number; startInView: boolean; endInView: boolean };
/** Every place is off screen. */
const ANYWHERE: OnScreen = { first: Infinity, last: Infinity, startInView: false, endInView: false };

/**
 * The list with the newer posts that can go in now. `newer` is a fresh first page, newest first: a post in it that
 * isn't listed goes right before the next one that is, so the order stays the page's. One whose place is on screen is
 * left out for now. A listed post the page has out of the list's order (one that was reposted, say) says nothing about
 * where its neighbours go. When the whole list is on screen nothing can be scrolled to make room, so they go below it.
 */
export function insertQuietly<T extends { id: string }>(shown: T[], newer: T[], onScreen: OnScreen): T[] {
  const place = new Map(shown.map((post, index) => [post.id, index]));
  const before = new Map<number, T[]>();
  const added = new Set<string>();
  // From the end, so the next listed post is known; those after the last listed one go right behind it.
  const listed = newer.filter((post) => place.has(post.id));
  const lastListed = listed.at(-1);
  let next = lastListed ? place.get(lastListed.id)! + 1 : 0;
  for (const post of [...newer].reverse()) {
    const at = place.get(post.id);
    if (at !== undefined) {
      next = Math.min(next, at);
      continue;
    }
    if (added.has(post.id)) continue;
    const above = next < onScreen.first || (next === onScreen.first && !onScreen.startInView);
    const below = next > onScreen.last;
    const wholeListInView = onScreen.startInView && onScreen.endInView;
    const target = above || below ? next : wholeListInView ? shown.length : null;
    if (target === null) continue;
    added.add(post.id);
    before.set(target, [post, ...(before.get(target) ?? [])]);
  }
  if (!added.size) return shown;
  return [...shown.flatMap((post, index) => [...(before.get(index) ?? []), post]), ...(before.get(shown.length) ?? [])];
}

/** The whole list with the posts that `grown`, a part of it with newer ones put in, has more. */
export const takeOver = <T extends { id: string }>(whole: T[], grown: T[]): T[] => insertQuietly(whole, grown, ANYWHERE);
