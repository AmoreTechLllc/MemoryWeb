import { f7 } from "framework7-react";
import { trendPath } from "./api/entities";
import type { Post } from "./api/types";

/** Goes to one of Paper's own addresses. URLSearchParams writes a space as "+", which the router would show as a plus. */
export function go(url: string) {
  f7.views.current.router.navigate(url.replace(/\+/g, "%20"));
}

/** Goes there in the place of the page that is open, so that Back doesn't return to it. */
export function goInstead(url: string) {
  f7.views.current.router.navigate(url.replace(/\+/g, "%20"), { reloadCurrent: true });
}

/** The page of a post's thread: a live post by its address, a sample post by its id. */
export const postPage = (post: Post) => (post.live ? `/thread/?uri=${encodeURIComponent(post.live.uri)}` : `/post/${post.id}/`);

/** Opens a post's thread. */
export function openPost(post: Post) {
  go(postPage(post));
}

/** Opens a hashtag's timeline; `tag` without its #, `words` as it was searched for when that is written otherwise ("super bowl"). */
export function openTag(tag: string, words?: string) {
  const query = new URLSearchParams({ name: tag });
  if (words && words.toLocaleLowerCase() !== tag.toLocaleLowerCase()) query.set("words", words);
  go(`/tag/?${query}`);
}

/** Opens a trend as cards. */
export function openTrend(name: string, tag: string) {
  go(trendPath(name, tag));
}

/** Opens everything a search finds, as a list. */
export function openResults(query: string) {
  go(`/search/?${new URLSearchParams({ q: query })}`);
}

export function goBack(fallback = "/") {
  f7.views.current.router.back(fallback, { force: true });
}

/** Goes back to the screen that opened this one, as it was; to `fallback` when there is none (opened by its address). */
export function goBackToOpener(fallback = "/") {
  const { router } = f7.views.current;
  if (router.history.length > 1) router.back();
  else goBack(fallback);
}

/** Goes back to the first page of a tab, whatever is open on top of it. */
export function backToRoot(tab: string) {
  const view = f7.views.get(`#view-${tab}`);
  const root = view?.router?.history[0];
  if (view && root && view.router.history.length > 1) view.router.back(root, { force: true });
}
