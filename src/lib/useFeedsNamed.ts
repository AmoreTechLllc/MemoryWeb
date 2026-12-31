import { useState } from "react";
import { feedLoads } from "./api/feeds";
import { useKept } from "./useKept";

/** Names, pictures and the rest of these feeds, in their order; `value` is null until the first answer. */
export function useFeedsNamed(uris: string[]) {
  // What is asked for only grows, so unfollowing one doesn't load the rest again.
  const [asked, setAsked] = useState<string[]>(uris);
  if (uris.some((uri) => !asked.includes(uri))) setAsked(uris);
  const { value, error, retry } = useKept(feedLoads.info(asked));
  // The last names known stay while those of a feed just followed are read.
  const [names, setNames] = useState(value);
  if (value && value !== names) setNames(value);
  const known = new Map(names?.map((feed) => [feed.uri, feed]));
  return { feeds: uris.flatMap((uri) => known.get(uri) ?? []), value, error, retry };
}
