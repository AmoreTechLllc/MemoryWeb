import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchAlertSettings, fetchStories, markStorySeen, saveAlertSettings } from "../../lib/api/alerts";
import { ACTIVITY_CHANGED_EVENT } from "../../lib/api/activity";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import { notificationFilterOf } from "../../lib/keywordFilters";
import type { Mate } from "../../lib/api/types";

/**
 * Stories for a signed-in account: new posts from the people it turned the bell on for, read again when the Pod
 * says the account's activity changed. With Stories on, the Pod keeps those posts in Stories only; with Stories off,
 * they come as notifications instead. Signed out (accountId null), nothing is read and the samples stay.
 */
export function useLiveStories(accountId: number | null, storiesOn: boolean) {
  // Kept with the account it was read for, so another account never sees the last one's row.
  const [state, setState] = useState<{ account: number | null; mates: Mate[] | null }>({ account: null, mates: null });
  const mates = state.account === accountId ? state.mates : null;
  const setMates = useCallback(
    (update: (current: Mate[] | null) => Mate[] | null) =>
      setState((current) => ({ account: accountId, mates: update(current.account === accountId ? current.mates : null) })),
    [accountId],
  );
  const reading = useRef(0);

  const read = useCallback(() => {
    if (accountId === null || !storiesOn) return;
    const turn = ++reading.current;
    fetchStories()
      .then((next) => { if (turn === reading.current) setMates(() => next); })
      // No Stories from this Pod (or it didn't answer): the row stays as it was.
      .catch(() => undefined);
  }, [accountId, storiesOn, setMates]);

  useEffect(() => {
    read();
    if (accountId === null || !storiesOn) return;
    window.addEventListener(ACTIVITY_CHANGED_EVENT, read);
    return () => window.removeEventListener(ACTIVITY_CHANGED_EVENT, read);
  }, [accountId, storiesOn, read]);

  // Where posts from the bell go follows the Stories switch: Stories only while it is on, notifications while off.
  useEffect(() => {
    if (accountId === null) return;
    let stopped = false;
    const want = storiesOn ? "stories" : "notifications";
    fetchAlertSettings()
      .then((settings) => (stopped || settings.delivery === want ? undefined : saveAlertSettings({ delivery: want })))
      .catch(() => undefined);
    return () => { stopped = true; };
  }, [accountId, storiesOn]);

  /** Marks a person's Stories opened, on every device: up to their newest post. */
  const seen = useCallback((mate: Mate) => {
    const newest = mate.frames.map((frame) => frame.liveId).filter((id): id is string => !!id)
      .reduce<string | null>((a, b) => (a === null || BigInt(b) > BigInt(a) ? b : a), null);
    if (!mate.subject || !newest) return;
    setMates((current) => current?.map((m) => (m.id === mate.id ? { ...m, fresh: false } : m)) ?? current);
    void markStorySeen(mate.subject, newest).catch(() => undefined);
  }, [setMates]);

  // Bell posts follow the filters for Notifications, on the device (Memory only knows shared ones): a hide filter
  // leaves the post out, and a person with none left; any other puts its words behind the filter's name.
  useKeywordFiltersVersion();
  const shown = mates?.map((mate) => ({
    ...mate,
    frames: mate.frames.flatMap((frame) => {
      const filter = notificationFilterOf(frame.text);
      return !filter ? [{ ...frame, text: frame.shown ?? frame.text }] : filter.hide ? [] : [{ ...frame, replyTo: undefined, text: t`Filtered: ${filter.title}` }];
    }),
  })).filter((mate) => mate.frames.length > 0) ?? null;

  return { mates: shown, seen };
}
