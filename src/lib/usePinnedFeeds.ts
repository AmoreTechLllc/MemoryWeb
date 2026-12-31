import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import { MemoryApiRequestError } from "./api/client";
import { fetchSavedFeeds, setFeedPlace, type SavedFeed } from "./api/savedFeeds";
import { readApiSession, useSignedInUserId } from "./api/session";
import { placeOf, withPlace, type FeedPlace } from "./savedFeedList";

const LEGACY_PINNED_FEEDS_KEY = "paper-pinned-feeds";
/** Tells the other screens that are open of a change saved on one of them. */
const SAVED_FEEDS_EVENT = "paper:saved-feeds";
type SavedFeedsChange = { accountId: number; items: SavedFeed[] };
const NONE: SavedFeed[] = [];

/**
 * The feeds an account follows, and which of them are on Home, saved with the account the way Bluesky saves them
 * (saved and pinned), so any Bluesky app signed in to the same Pod shows the same. A change shows at once and goes
 * back if the save fails: `error` says so. `unread` is for the screen that lists them: the list couldn't be read,
 * which elsewhere is no news to anyone.
 */
export function usePinnedFeeds() {
  const accountId = useSignedInUserId();
  // Kept with the account it belongs to, so one never sees the feeds of the account before it.
  const [saved, setSaved] = useState<{ accountId: number | null; items: SavedFeed[]; loaded: boolean; unread: boolean }>({ accountId, items: NONE, loaded: false, unread: false });
  const mine = saved.accountId === accountId;
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState<{ accountId: number; text: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const change = useCallback((items: (now: SavedFeed[]) => SavedFeed[]) => {
    setSaved((now) => (now.accountId === accountId ? { ...now, items: items(now.items) } : { accountId, items: items(NONE), loaded: false, unread: false }));
  }, [accountId]);
  // A change made before the saved list arrives wins over that (older) list.
  const changed = useRef(false);
  useEffect(() => {
    localStorage.removeItem(LEGACY_PINNED_FEEDS_KEY);
    changed.current = false;
    if (accountId === null) return;
    let active = true;
    fetchSavedFeeds()
      .then((items) => {
        if (active) setSaved((now) => ({ accountId, items: changed.current && now.accountId === accountId ? now.items : items, loaded: true, unread: false }));
      })
      .catch(() => {
        if (active) setSaved((now) => ({ accountId, items: now.accountId === accountId ? now.items : NONE, loaded: true, unread: !changed.current }));
      });
    const onChanged = (event: Event) => {
      const { detail } = event as CustomEvent<SavedFeedsChange>;
      if (detail.accountId !== accountId) return;
      changed.current = true;
      setSaved({ accountId, items: detail.items, loaded: true, unread: false });
    };
    window.addEventListener(SAVED_FEEDS_EVENT, onChanged);
    return () => {
      active = false;
      window.removeEventListener(SAVED_FEEDS_EVENT, onChanged);
    };
  }, [accountId, attempt]);
  // Changes go to the server one after another, and only the answer to the last one replaces the list, so an
  // older answer never undoes a change made after it.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const queued = useRef(0);
  const items = mine ? saved.items : NONE;
  const move = useCallback((uri: string, place: FeedPlace) => {
    if (accountId === null) return Promise.resolve();
    const before = placeOf(items, uri);
    changed.current = true;
    setError(null);
    setPending((current) => [...current, uri]);
    change((now) => withPlace(now, uri, place));
    queued.current += 1;
    const run = async () => {
      // Another account may have signed in meanwhile: this one's change is not theirs to make.
      const stillSignedIn = () => readApiSession()?.user.id === accountId;
      try {
        if (!stillSignedIn()) return;
        const answer = await setFeedPlace(uri, place);
        if (queued.current === 1) window.dispatchEvent(new CustomEvent<SavedFeedsChange>(SAVED_FEEDS_EVENT, { detail: { accountId, items: answer } }));
      } catch (failure) {
        setSaved((now) => (now.accountId === accountId ? { ...now, items: withPlace(now.items, uri, before) } : now));
        const text =
          failure instanceof MemoryApiRequestError && failure.status === 409
            ? t`Saving feeds needs the Bluesky side of your account, which isn't set up yet.`
            : before === "none" ? t`That couldn't be added to your feeds. Try again in a moment.`
            : place === "none" ? t`That couldn't be removed from your feeds. Try again in a moment.`
            : t`That couldn't be saved. Try again in a moment.`;
        setError({ accountId, text });
      } finally {
        queued.current -= 1;
        setPending((current) => current.filter((value) => value !== uri));
      }
    };
    queue.current = queue.current.then(run);
    return queue.current;
  }, [accountId, items, change]);
  /** Following a feed also puts it on Home, where it can be taken off again on its own page. */
  const follow = useCallback((uri: string, on: boolean) => move(uri, on ? "home" : "none"), [move]);
  const pin = useCallback((uri: string, on: boolean) => move(uri, on ? "home" : "saved"), [move]);
  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  return {
    followed: items.filter(({ type }) => type !== "timeline").map(({ value }) => value),
    pinned: items.filter((item) => item.pinned).map(({ value }) => value),
    pending,
    error: error?.accountId === accountId ? error.text : null,
    unread: mine && saved.unread,
    reload,
    loaded: mine && saved.loaded,
    follow,
    pin,
  };
}
