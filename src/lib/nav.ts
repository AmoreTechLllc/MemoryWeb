import { f7 } from "framework7-react";

export function go(url: string) {
  f7.views.current.router.navigate(url);
}

// Opens a page in place of the current one, so back skips the current one
export function goInstead(url: string) {
  f7.views.current.router.navigate(url, { reloadCurrent: true });
}

// Returns to the previous page. `fallback` is only for a page with none before it.
export function goBack(fallback = "/") {
  const { router } = f7.views.current;
  if (router.history.length > 1) router.back();
  else router.back(fallback, { force: true });
}
