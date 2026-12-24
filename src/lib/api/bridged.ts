import { fetchAccount } from "./accounts";
import type { ExplorePerson } from "./explore";

/**
 * A Bridgy Fed copy of a fediverse account (…ap.brid.gy) is the fediverse person: Memory reads its profile from
 * the original's own server, so Chat goes to them, encrypted where their server can, and not to the copy, which
 * takes no Bluesky messages. A copy Memory can't tie to its original is left as it is.
 */
export async function withOriginals(people: ExplorePerson[], signal: AbortSignal): Promise<ExplorePerson[]> {
  const copies = people.filter(p => !p.actorUri && !!p.did && /\.ap\.brid\.gy$/i.test((p.handle ?? "").replace(/^@/, ""))).slice(0, 5);
  if (!copies.length) return people;
  const originals = new Map<string, ExplorePerson>();
  await Promise.all(copies.map(async copy => {
    try {
      const profile = await fetchAccount(copy.did!, signal);
      if (profile.uri && profile.protocol !== "atproto") {
        originals.set(copy.id, { ...copy, id: profile.uri, protocol: "ap", actorUri: profile.uri, did: profile.did, handle: profile.handle, name: profile.name || copy.name });
      }
    } catch {
      /* stays the copy */
    }
  }));
  const seen = new Set<string>();
  return people.flatMap(p => {
    const person = originals.get(p.id) ?? p;
    if (seen.has(person.id)) return [];
    seen.add(person.id);
    return [person];
  });
}
