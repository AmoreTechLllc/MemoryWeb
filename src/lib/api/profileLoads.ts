import { fetchAccount } from "./accounts";
import { fetchAuthorPage } from "./feed";

/** What a profile shows first: the key it is kept under (see kept) and how it is loaded. */
export const profileLoads = {
  account: (id: string) => ({ key: `account:${id}`, load: () => fetchAccount(id) }),
  posts: (author: { uri: string | null; did: string | null }) => ({ key: `author:${author.uri ?? ""}|${author.did ?? ""}`, load: () => fetchAuthorPage(author) }),
};

/** The account an id stands for, as far as the id tells: enough to load the posts of one that lives on one network. */
export function authorOfId(id: string): { uri: string | null; did: string | null } | null {
  if (id.startsWith("did:")) return { uri: null, did: id };
  return id.startsWith("https://") ? { uri: id, did: null } : null;
}

/** Posts still on their way to Memory are looked for this many times, waiting longer each time. */
export const LOOKS_AGAIN = 3;
export const LOOK_AGAIN_MS = 1500;
