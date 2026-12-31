import { useState } from "react";
import { fetchList, type ListView } from "./api/lists";
import { useKept } from "./useKept";

/** Names and the rest of these lists, in their order. One that can't be read is left out; `value` is null until the first answer. */
export function useListsNamed(uris: string[]) {
  // What is asked for only grows, so unfollowing one doesn't load the rest again.
  const [asked, setAsked] = useState<string[]>(uris);
  if (uris.some((uri) => !asked.includes(uri))) setAsked(uris);
  const { value, error, retry } = useKept({
    key: `lists-named:${asked.join(" ")}`,
    load: async () => {
      if (!asked.length) return [];
      const answers = await Promise.allSettled(asked.map((uri) => fetchList(uri)));
      if (answers.every(({ status }) => status === "rejected")) throw new Error("No list could be read");
      return answers.map((answer) => (answer.status === "fulfilled" ? answer.value : null));
    },
  });
  // The last names known stay while those of a list just followed are read.
  const [known, setKnown] = useState<{ value: typeof value; names: ReadonlyMap<string, ListView> }>({ value: null, names: new Map() });
  if (value && value !== known.value) setKnown({ value, names: new Map(asked.flatMap((uri, index) => (value[index] ? [[uri, value[index]] as const] : []))) });
  return { lists: uris.flatMap((uri) => known.names.get(uri) ?? []), named: known.names, value, error, retry };
}
