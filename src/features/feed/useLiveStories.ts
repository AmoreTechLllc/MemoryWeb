import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchAlertSettings, fetchStories, markStorySeen, saveAlertSettings } from "../../lib/api/alerts";
import { ACTIVITY_CHANGED_EVENT } from "../../lib/api/activity";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import { matchedKeywordFilter, notificationFilterOf } from "../../lib/keywordFilters";
import { fetchPostedStories, markStoriesSeen, mergeStories, STORIES_CHANGED_EVENT, useStoryPeople } from "../../lib/api/stories";
import type { Mate, StoryFrame } from "../../lib/api/types";

/**
 * Stories for a signed-in account: stories of the people it is close to, or of all it follows if Settings says so, and
 * new posts of those it turned the bell on for. They are read again when the Pod says the account's activity changed, and on coming back to Paper. With Stories on, the Pod keeps
 * those posts in Stories only; with Stories off, they come as notifications instead. Signed out (accountId null), nothing is read and the samples stay.
 */
export function useLiveStories(accountId: number | null, storiesOn: boolean) {
  // Kept with the account it was read for, so another account never sees the last one's row.
  // `own` is null until the account's Pod said that it keeps stories.
  const [state, setState] = useState<{ account: number | null; mates: Mate[] | null; own: StoryFrame[] | null }>({ account: null, mates: null, own: null });
  const mates = state.account === accountId ? state.mates : null;
  const own = state.account === accountId ? state.own : null;
  const setMates = useCallback(
    (update: (current: Mate[] | null) => Mate[] | null) =>
      setState((current) => {
        const same = current.account === accountId;
        return { account: accountId, mates: update(same ? current.mates : null), own: same ? current.own : null };
      }),
    [accountId],
  );
  const reading = useRef(0);
  const whose = useStoryPeople();

  const read = useCallback(() => {
    if (accountId === null || !storiesOn) return;
    const turn = ++reading.current;
    void Promise.allSettled([fetchPostedStories(whose), fetchStories()]).then(([posted, fromBell]) => {
      if (turn !== reading.current) return;
      setState((current) => {
        const before = current.account === accountId ? current : { mates: null, own: null };
        // What didn't answer stays as it was; a Pod can also have only one of the two.
        const kept = (which: "story" | "liveId") => (before.mates ?? []).flatMap((mate) => {
          const frames = mate.frames.filter((frame) => frame[which]);
          return frames.length > 0 ? [{ ...mate, frames }] : [];
        });
        return {
          account: accountId,
          mates: mergeStories(posted.status === "fulfilled" ? posted.value.people : kept("story"), fromBell.status === "fulfilled" ? fromBell.value : kept("liveId")),
          own: posted.status === "fulfilled" ? posted.value.own : before.own,
        };
      });
    });
  }, [accountId, storiesOn, whose]);

  useEffect(() => {
    read();
    if (accountId === null || !storiesOn) return;
    const back = () => { if (document.visibilityState === "visible") read(); };
    window.addEventListener(ACTIVITY_CHANGED_EVENT, read);
    window.addEventListener(STORIES_CHANGED_EVENT, read);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.removeEventListener(ACTIVITY_CHANGED_EVENT, read);
      window.removeEventListener(STORIES_CHANGED_EVENT, read);
      document.removeEventListener("visibilitychange", back);
    };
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
    const lastStory = mate.author && mate.frames.findLast((frame) => frame.story)?.at;
    if (!(mate.subject && newest) && !lastStory) return;
    setMates((current) => current?.map((m) => (m.id === mate.id ? { ...m, fresh: false } : m)) ?? current);
    if (mate.subject && newest) void markStorySeen(mate.subject, newest).catch(() => undefined);
    if (mate.author && lastStory) void markStoriesSeen(mate.author, lastStory).catch(() => undefined);
  }, [setMates]);

  // Stories follow the filters for Home, bell posts those for Notifications, on the device (Memory only knows shared ones): a hide filter
  // leaves the post out, and a person with none left; any other puts its words behind the filter's name.
  useKeywordFiltersVersion();
  const shown = mates?.map((mate) => ({
    ...mate,
    frames: mate.frames.flatMap((frame) => {
      // The words are on the picture itself, so a filtered story leaves nothing to show.
      if (frame.story) return matchedKeywordFilter({ id: frame.story.id, text: `${frame.text}\n${frame.story.alt}` }, "Home feed") ? [] : [frame];
      const filter = notificationFilterOf(frame.text);
      return !filter ? [{ ...frame, text: frame.shown ?? frame.text }] : filter.hide ? [] : [{ ...frame, replyTo: undefined, text: t`Filtered: ${filter.title}` }];
    }),
  })).filter((mate) => mate.frames.length > 0) ?? null;

  return { mates: shown, own, seen, refresh: read };
}
