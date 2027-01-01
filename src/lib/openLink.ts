import { linkedPack } from "./api/starterPacks";

/** The pack that a link opened Paper with. Kept for this tab, because signing in leaves the page and comes back. */
const PACK_KEY = "paper-open-pack";

/**
 * Once at start: Paper always begins at Home, so a link to a pack (the one other networks show for it) is kept
 * here until the app is entered, and the address goes back to Paper's own, so that a reload doesn't open it again.
 */
export function keepOpenedLink() {
  if (window.location.pathname.replace(/\/+$/, "") !== "/starter-packs") return;
  const uri = linkedPack(new URLSearchParams(window.location.search).get("uri"));
  try {
    if (uri) sessionStorage.setItem(PACK_KEY, uri);
  } catch {
    return; // Without storage the address stays, and Paper opens at Home.
  }
  window.history.replaceState(null, "", "/");
}

/** Keeps a taken page for the next start: Paper is about to open again by itself. */
export function keepForReopening(page: string) {
  try {
    const uri = linkedPack(new URL(page, window.location.origin).searchParams.get("uri"));
    if (uri) sessionStorage.setItem(PACK_KEY, uri);
  } catch {
    // Paper opens at Home.
  }
}

/** The page of the link Paper was opened with, once. */
export function takeOpenedLink(): string | null {
  try {
    const uri = linkedPack(sessionStorage.getItem(PACK_KEY));
    sessionStorage.removeItem(PACK_KEY);
    return uri && `/starter-packs/?${new URLSearchParams({ uri })}`;
  } catch {
    return null;
  }
}
