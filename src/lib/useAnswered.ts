import { useEffect, useState } from "react";
import { fetchThreadPage, rememberedPost } from "./api/feed";
import type { AnsweredPostRef, Post } from "./api/types";

/** The post an opened reply answers. What came with the reply is used first; one Paper didn't have yet is read by itself. */
export function useAnswered(live: Post["live"]): AnsweredPostRef | undefined {
  const uri = live?.parentUri;
  const given = live?.answered;
  const wanted = Boolean(uri) && !given?.post && (!given?.hidden || given.hidden.reason === "unavailable");
  const [read, setRead] = useState<{ uri: string; post: Post } | null>(null);
  const remembered = uri && wanted ? rememberedPost(uri) : undefined;
  // One the server holds back now, though a list had it before, stays away: a block may have come between.
  const known = !wanted ? undefined : read?.uri === uri ? read?.post : given ? undefined : remembered;
  const ask = wanted && !known && !remembered;
  useEffect(() => {
    if (!uri || !ask) return;
    const stop = new AbortController();
    // Without it the reply still says whom it answers, or that the post isn't available.
    fetchThreadPage(uri, undefined, stop.signal).then(({ root }) => { if (!stop.signal.aborted && root) setRead({ uri, post: root }); }, () => undefined);
    return () => stop.abort();
  }, [uri, ask]);
  return uri && known ? { uri, post: known } : given;
}
