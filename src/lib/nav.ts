import { f7 } from "framework7-react";
import { entityLoads, shownNews, trendPath, type TrendNews } from "./api/entities";
import { peekKept } from "./api/kept";
import type { Post } from "./api/types";

export function go(url: string) {
  f7.views.current.router.navigate(url);
}

/** Opens a post's thread: a live post by its address, a sample post by its id. */
export function openPost(post: Post) {
  go(post.live ? `/thread/?uri=${encodeURIComponent(post.live.uri)}` : `/post/${post.id}/`);
}

/** Opens a hashtag's timeline; `tag` without its #, `words` as it was searched for when that is written otherwise ("super bowl"). */
export function openTag(tag: string, words?: string) {
  const query = new URLSearchParams({ name: tag });
  if (words && words.toLocaleLowerCase() !== tag.toLocaleLowerCase()) query.set("words", words);
  go(`/tag/?${query}`);
}

/** Opens a trend: as cards when there is news about it, or nobody knows yet; else as its posts, which is all there is. */
export function openTrend(name: string, tag: string) {
  const news = peekKept<TrendNews>(entityLoads.trend(name).key)?.value;
  if (news && !shownNews(news)) openTag(tag);
  else go(trendPath(name.replace(/^[#＃]/, ""), tag));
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
