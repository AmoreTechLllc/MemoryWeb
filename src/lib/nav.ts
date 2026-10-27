import { f7 } from "framework7-react";

export function go(url: string) {
  f7.views.current.router.navigate(url);
}

export function goBack(fallback = "/") {
  f7.views.current.router.back(fallback, { force: true });
}
