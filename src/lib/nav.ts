import { f7 } from "framework7-react";
import type { Post } from "./api/types";

export function go(url: string) {
  f7.views.current.router.navigate(url);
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
