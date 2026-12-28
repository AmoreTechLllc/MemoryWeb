import { useCallback, useEffect, useState } from "react";

/**
 * The feeds an account chose to be known to. A feed is read without saying who reads; one that picks its posts for
 * each reader needs to know, and then its operator learns which account opens it. That is the reader's to allow, feed
 * by feed, so the choice is kept on this device for the account and nothing is assumed on another.
 */
const keyOf = (accountId: number) => `paper-personal-feeds:${accountId}`;
const MOST = 200;
/** Tells the other places that show the feed, such as Home, of a choice made on one of them. */
const PERSONAL_FEED_EVENT = "paper:personal-feed";
type PersonalFeedChange = { accountId: number; uri: string; known: boolean };

export function readPersonalFeeds(accountId: number): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(keyOf(accountId)) ?? "[]");
    return Array.isArray(value) ? value.filter((uri): uri is string => typeof uri === "string") : [];
  } catch {
    return [];
  }
}

export function writePersonalFeed(accountId: number, uri: string, known: boolean) {
  const others = readPersonalFeeds(accountId).filter((value) => value !== uri);
  try {
    localStorage.setItem(keyOf(accountId), JSON.stringify(known ? [...others, uri].slice(-MOST) : others));
  } catch {
    // Storage is full or off: the choice holds while the feed is open.
  }
}

/** Whether this feed may know who reads it, and how to change that. */
export function usePersonalFeed(accountId: number | null, uri: string): [boolean, (known: boolean) => void] {
  const [known, setKnown] = useState(() => accountId !== null && readPersonalFeeds(accountId).includes(uri));
  const change = useCallback((next: boolean) => {
    if (accountId === null) return;
    writePersonalFeed(accountId, uri, next);
    setKnown(next);
    window.dispatchEvent(new CustomEvent<PersonalFeedChange>(PERSONAL_FEED_EVENT, { detail: { accountId, uri, known: next } }));
  }, [accountId, uri]);
  useEffect(() => {
    const onChanged = (event: Event) => {
      const { detail } = event as CustomEvent<PersonalFeedChange>;
      if (detail.accountId === accountId && detail.uri === uri) setKnown(detail.known);
    };
    window.addEventListener(PERSONAL_FEED_EVENT, onChanged);
    return () => window.removeEventListener(PERSONAL_FEED_EVENT, onChanged);
  }, [accountId, uri]);
  return [known, change];
}
