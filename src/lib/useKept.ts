import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useState } from "react";
import { MemoryApiRequestError } from "./api/client";
import { FEEDS_GATHERING } from "./api/feeds";
import { dropKept, loadKept, peekKept } from "./api/kept";

function errorText(error: unknown) {
  if (error instanceof MemoryApiRequestError && error.status === 429) return t`Too many searches in a short time. Try again in a minute.`;
  if (error instanceof MemoryApiRequestError && error.code === FEEDS_GATHERING) return error.message;
  return t`This didn’t load. Try again in a moment.`;
}

type Loaded<T> = { key: string; value: T | null; error: string | null };

/** Loads for a key and keeps the answer with it, so a late answer never shows for another search. */
export function useLoaded<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>) {
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const askedKey = key === null ? null : `${key}|${attempt}`;
  useEffect(() => {
    if (askedKey === null) return;
    const controller = new AbortController();
    load(controller.signal)
      .then((value) => { if (!controller.signal.aborted) setLoaded({ key: askedKey, value, error: null }); })
      .catch((error: unknown) => { if (!controller.signal.aborted) setLoaded({ key: askedKey, value: null, error: errorText(error) }); });
    return () => controller.abort();
    // What load reads is all in the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askedKey]);
  const current = loaded && loaded.key === askedKey ? loaded : null;
  return { value: current?.value ?? null, error: current?.error ?? null, retry: () => setAttempt((count) => count + 1) };
}

/**
 * As useLoaded, for what is kept (api/kept): shown at once when it was loaded before. When that is a while ago it is asked
 * for again without changing what is on screen: the answer is in `newer`, and is what the next visit shows.
 * `standIn` gives something close to it that is there already, shown in the same way until it is loaded.
 */
export function useKept<T>({ key, load, standIn }: { key: string; load: () => Promise<T>; standIn?: () => T | null }) {
  const [attempt, setAttempt] = useState(0);
  const askedKey = `${key}|${attempt}`;
  const [state, setState] = useState<Loaded<T> & { newer: T | null; stoodIn?: boolean } | null>(null);
  let current = state?.key === askedKey ? state : null;
  if (!current) {
    const kept = peekKept<T>(key);
    const before = kept ? kept.value : standIn?.() ?? null;
    if (before !== null) {
      current = { key: askedKey, value: before, error: null, newer: null, stoodIn: !kept };
      setState(current);
    }
  }
  useEffect(() => {
    if (peekKept(key)?.fresh) return;
    let left = false;
    loadKept(key, load)
      .then((value) => {
        if (!left) setState((shown) => (shown?.key === askedKey && shown.value !== null ? { ...shown, newer: value } : { key: askedKey, value, error: null, newer: null }));
      })
      .catch((error: unknown) => {
        // What is shown stays when only the newer answer failed.
        if (!left) setState((shown) => (shown?.key === askedKey && shown.value !== null ? shown : { key: askedKey, value: null, error: errorText(error), newer: null }));
      });
    return () => { left = true; };
    // What load reads is all in the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askedKey]);
  // An answer can say that something didn't work, so the one that is kept isn't shown again.
  const retry = useCallback(() => {
    dropKept(key);
    setAttempt((count) => count + 1);
  }, [key]);
  return {
    value: current?.value ?? null,
    error: current?.error ?? null,
    newer: current?.newer ?? null,
    /** The value is what stood in for it. */
    stoodIn: current?.stoodIn === true,
    retry,
  };
}
