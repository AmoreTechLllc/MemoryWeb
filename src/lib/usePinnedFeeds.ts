import { useCallback, useEffect, useRef, useState } from "react";
import { MemoryApiRequestError } from "./api/client";
import { fetchSavedFeeds, setFeedPinned } from "./api/savedFeeds";

const LEGACY_PINNED_FEEDS_KEY = "paper-pinned-feeds";

/**
 * Pinned feeds, saved with the account the way Bluesky saves them, so they show on the Feeds screen and in any
 * Bluesky app signed in to the same Pod. A change shows at once and goes back if the save fails.
 */
export function usePinnedFeeds() {
  const [pinned, setPinned] = useState<string[]>([]);
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  // A pin made before the saved list arrives wins over that (older) list.
  const changed = useRef(false);
  useEffect(() => {
    let active = true;
    localStorage.removeItem(LEGACY_PINNED_FEEDS_KEY);
    fetchSavedFeeds()
      .then((items) => {
        if (active && !changed.current) setPinned(items.filter((item) => item.pinned).map((item) => item.value));
      })
      .catch(() => {
        if (active && !changed.current) setError("Your pinned feeds couldn't be loaded.");
      });
    return () => {
      active = false;
    };
  }, []);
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
        if (queued.current === 1) setPinned(items.filter((item) => item.pinned).map((item) => item.value));
      } catch (failure) {
        setPinned((current) => (pin ? current.filter((value) => value !== uri) : [...new Set([...current, uri])]));
        setError(
          failure instanceof MemoryApiRequestError && failure.status === 409
            ? "Pinned feeds need the Bluesky side of your account, which isn't set up yet."
            : `That feed couldn't be ${pin ? "pinned" : "unpinned"}. Try again in a moment.`,
        );
      } finally {
        queued.current -= 1;
        setPending((current) => current.filter((value) => value !== uri));
      }
    };
    queue.current = queue.current.then(run);
    return queue.current;
  }, []);
  return { pinned, pending, error, toggle };
}
