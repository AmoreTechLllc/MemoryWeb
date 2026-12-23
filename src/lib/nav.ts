import { f7 } from "framework7-react";

export function go(url: string) {
  f7.views.current.router.navigate(url);
}

export function goBack(fallback = "/") {
  f7.views.current.router.back(fallback, { force: true });
}

/** Goes back to the first page of a tab, whatever is open on top of it. */
export function backToRoot(tab: string) {
  const view = f7.views.get(`#view-${tab}`);
  const root = view?.router?.history[0];
  if (view && root && view.router.history.length > 1) view.router.back(root, { force: true });
}
