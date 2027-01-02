import { useEffect, useMemo, useState } from "react";
import type { Post } from "../../lib/api/types";
import { clipsSeen, clipTaste, learnMeanings, nextClips } from "../../lib/clipTaste";
import { currentTaste, readTaste } from "../../lib/forYouTaste";

/** How many clips are listed after the one on screen: those made ready, and one more. Later ones can still change places. */
const LISTED_AHEAD = 3;
/** How many more are kept to choose the next from. */
export const READY = 24;
const AGAIN_MS = 15_000;

/**
 * Clips in the order of the reader's taste, from the newest-first list underneath. What is listed stays where it is, so a
 * swipe back finds the same clip; each next one is chosen as the reader comes near it, and so by what they just did.
 * Newer videos wait among those to choose from. Gives the list, and how many are left to choose from.
 */
export function useClipOrder(clips: Post[], on: boolean, feed: string, current: { id: string; index: number } | null): { list: Post[]; left: number } {
  const [shown, setShown] = useState<{ feed: string; ids: string[]; seen: ReadonlySet<string> } | null>(null);
  const ids = on && shown?.feed === feed ? shown.ids : null;
  const { list, pool } = useMemo(() => {
    const byId = new Map(clips.map((clip) => [clip.id, clip]));
    const listed = new Set(ids ?? []);
    return { list: (ids ?? []).flatMap((id) => byId.get(id) ?? []), pool: clips.filter(({ id }) => !listed.has(id)) };
  }, [clips, ids]);

  const found = current ? list.findIndex(({ id }) => id === current.id) : 0;
  // One that was hidden or proved too long leaves the reader at its place, as in LiveClips.
  const index = Math.max(0, found >= 0 ? found : Math.min(current?.index ?? 0, list.length - 1));
  const short = Math.min(pool.length, index + 1 + LISTED_AHEAD - list.length);
  // While rendering, so there is no moment without the next clip.
  if (on && short > 0) {
    // Those of this visit are in the list already.
    const seen = ids ? shown!.seen : clipsSeen();
    const next = nextClips(clips, ids ?? [], short, clipTaste(currentTaste()), seen);
    setShown({ feed, seen, ids: [...(ids ?? []), ...next.map(({ id }) => id)] });
  }

  useEffect(() => { if (on) void readTaste(); }, [on, feed]);
  // What the coming ones are about, where their page came before that was known.
  const waiting = on && pool.length > 0;
  useEffect(() => {
    if (!on || !clips.length) return;
    const timer = window.setTimeout(() => void learnMeanings(clips.slice(-100)), 2000);
    return () => window.clearTimeout(timer);
  }, [on, clips]);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => { if (!document.hidden) void learnMeanings(pool); }, AGAIN_MS);
    return () => window.clearInterval(timer);
  }, [waiting, pool]);

  return on ? { list, left: pool.length } : { list: clips, left: 0 };
}
