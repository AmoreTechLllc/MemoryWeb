import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import { MemoryApiRequestError } from "./api/client";
import { fetchSavedFeeds, setFeedPinned, type SavedFeed } from "./api/savedFeeds";

const LEGACY_PINNED_FEEDS_KEY = "paper-pinned-feeds";
/** Tells the other screens that are open of a change saved on one of them; detail is the pinned list. */
const PINNED_FEEDS_EVENT = "paper:pinned-feeds";
const pinnedIn = (items: SavedFeed[]) => items.filter((item) => item.pinned).map((item) => item.value);

/**
 * Pinned feeds, saved with the account the way Bluesky saves them, so they show on the Feeds screen and in any
 * Bluesky app signed in to the same Pod. A change shows at once and goes back if the save fails: `error` says so.
 * `unread` is for the screen that lists them: the list couldn't be read, which elsewhere is no news to anyone.
 */
export function usePinnedFeeds() {
  const [pinned, setPinned] = useState<string[]>([]);
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [unread, setUnread] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  // A pin made before the saved list arrives wins over that (older) list.
  const changed = useRef(false);
  useEffect(() => {
    let active = true;
    localStorage.removeItem(LEGACY_PINNED_FEEDS_KEY);
    fetchSavedFeeds()
      .then((items) => {
        if (!active || changed.current) return;
        setPinned(pinnedIn(items));
        setUnread(false);
      })
      .catch(() => {
        if (active && !changed.current) setUnread(true);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    const onChanged = (event: Event) => {
      changed.current = true;
      setUnread(false);
      setPinned((event as CustomEvent<string[]>).detail);
    };
    window.addEventListener(PINNED_FEEDS_EVENT, onChanged);
    return () => {
      active = false;
      window.removeEventListener(PINNED_FEEDS_EVENT, onChanged);
    };
  }, [attempt]);
  // Changes go to the server one after another, and only the answer to the last one replaces the list, so an
  // older answer never undoes a pin made after it.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const queued = useRef(0);
  const toggle = useCallback((uri: string, pin: boolean) => {
    changed.current = true;
    setError(null);
    setPending((current) => [...current, uri]);
    setPinned((current) => (pin ? [...new Set([...current, uri])] : current.filter((value) => value !== uri)));
    queued.current += 1;
    const run = async () => {
      try {
        const items = await setFeedPinned(uri, pin);
        if (queued.current === 1) window.dispatchEvent(new CustomEvent(PINNED_FEEDS_EVENT, { detail: pinnedIn(items) }));
      } catch (failure) {
        setPinned((current) => (pin ? current.filter((value) => value !== uri) : [...new Set([...current, uri])]));
        setError(
          failure instanceof MemoryApiRequestError && failure.status === 409
            ? t`Saving feeds needs the Bluesky side of your account, which isn't set up yet.`
            : pin ? t`That couldn't be added to your feeds. Try again in a moment.` : t`That couldn't be removed from your feeds. Try again in a moment.`,
        );
      } finally {
        queued.current -= 1;
        setPending((current) => current.filter((value) => value !== uri));
      }
    };
    queue.current = queue.current.then(run);
    return queue.current;
  }, []);
  return { pinned, pending, error, unread, reload: () => setAttempt((count) => count + 1), loaded, toggle };
}
