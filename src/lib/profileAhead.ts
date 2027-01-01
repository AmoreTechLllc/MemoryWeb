import { useEffect } from "react";
import { prefetchKept } from "./api/kept";
import { authorOfId, profileLoads } from "./api/profileLoads";
import { readApiSession } from "./api/session";
import { lookAt } from "./quickLook";

/** A finger that stays this long isn't scrolling. */
const STILL_MS = 60;
/** What the page itself needs is asked for first. */
const SETTLED_MS = 600;

/**
 * Starts loading a profile before it is opened, as a first visit waits for the account's own server. Only for a person
 * the reader is about to open: every profile loaded has its posts read from where it lives.
 */
export function loadProfileAhead(id: string): void {
  const me = readApiSession()?.user;
  if (!me || id === me.webId || id === me.atprotoDid) return;
  const author = authorOfId(id);
  // Without an address or a DID it is known only after the account is read.
  prefetchKept([profileLoads.account(id), ...(author ? [profileLoads.posts(author)] : [])]);
}

/** Loads the profile of the person a page is about, once the page was open for a moment. */
export function useProfileAhead(id: string | null | undefined): void {
  useEffect(() => {
    if (!id) return;
    const timer = window.setTimeout(() => loadProfileAhead(id), SETTLED_MS);
    return () => window.clearTimeout(timer);
  }, [id]);
}

/** Loads a profile from the moment its picture or name is pressed, wherever it shows. Returns how to stop. */
export function followPresses(): () => void {
  let timer = 0;
  const onDown = (event: PointerEvent) => {
    window.clearTimeout(timer);
    if (event.button !== 0 || !event.isPrimary) return;
    const look = lookAt(event.target);
    if (look?.kind === "person") timer = window.setTimeout(() => loadProfileAhead(look.id), event.pointerType === "mouse" ? 0 : STILL_MS);
  };
  // The browser takes the finger over to scroll.
  const onCancel = () => window.clearTimeout(timer);
  window.addEventListener("pointerdown", onDown, { capture: true, passive: true });
  window.addEventListener("pointercancel", onCancel, { capture: true, passive: true });
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener("pointerdown", onDown, { capture: true });
    window.removeEventListener("pointercancel", onCancel, { capture: true });
  };
}
