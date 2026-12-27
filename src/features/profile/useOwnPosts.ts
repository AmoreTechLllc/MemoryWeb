import { useEffect, useState } from "react";
import { fetchAccountCollections, type ProfileCollectionItem, type ProfileCollectionKind } from "../../lib/api/accounts";
import { fetchAuthorPage, FEEDS_STALE_EVENT, type FeedPage } from "../../lib/api/feed";
import { loadKept, peekKept } from "../../lib/api/kept";
import { LOOK_AGAIN_MS, LOOKS_AGAIN, profileLoads } from "../../lib/api/profileLoads";
import { readApiSession } from "../../lib/api/session";
import type { Post } from "../../lib/api/types";
import { takeOver } from "../../lib/quietInsert";

type Session = ReturnType<typeof readApiSession>;
const KEY = (session: Session) => (session ? `${session.user.webId}|${session.user.atprotoDid ?? ""}` : null);

type Rows<T> = { key: string; items: T[]; cursor: string | null; loading: boolean; failed: boolean };

/** The signed-in account's own posts, from both of its networks, newest first. */
export function useOwnPosts(session: Session) {
  const key = KEY(session);
  const uri = session?.user.webId ?? null;
  const did = session?.user.atprotoDid ?? null;
  // Opened again soon after, the page has its posts from the start.
  const [rows, setRows] = useState<Rows<Post> | null>(() => {
    const kept = key ? peekKept<FeedPage>(profileLoads.posts({ uri, did }).key)?.value : null;
    return key && kept ? { key, items: kept.posts, cursor: kept.nextCursor, loading: false, failed: false } : null;
  });
  const [round, setRound] = useState(0);
  // Posted or deleted meanwhile: read again.
  useEffect(() => {
    const again = () => setRound((now) => now + 1);
    window.addEventListener(FEEDS_STALE_EVENT, again);
    return () => window.removeEventListener(FEEDS_STALE_EVENT, again);
  }, []);
  useEffect(() => {
    if (!key) return;
    let left = false;
    let timer = 0;
    const { key: kept, load } = profileLoads.posts({ uri, did });
    const read = (looks: number) => {
      loadKept(kept, load)
        .then((page) => {
          if (left) return;
          setRows((now) => (looks && now?.key === key
            ? { ...now, items: takeOver(now.items, page.posts) }
            : { key, items: page.posts, cursor: page.nextCursor, loading: false, failed: false }));
          if (page.arriving && looks < LOOKS_AGAIN) timer = window.setTimeout(() => read(looks + 1), LOOK_AGAIN_MS * (looks + 1));
        })
        .catch(() => { if (!left) setRows((now) => (now?.key === key ? now : { key, items: [], cursor: null, loading: false, failed: true })); });
    };
    read(0);
    return () => { left = true; window.clearTimeout(timer); };
  }, [key, uri, did, round]);
  const shown = rows?.key === key ? rows : null;
  const more = () => {
    if (!shown?.cursor || shown.loading) return;
    setRows({ ...shown, loading: true });
    fetchAuthorPage({ uri, did }, shown.cursor)
      .then((page) => setRows((now) => (now?.key === key ? { ...now, items: [...now.items, ...page.posts.filter((post) => !now.items.some(({ id }) => id === post.id))], cursor: page.nextCursor, loading: false } : now)))
      .catch(() => setRows((now) => (now?.key === key ? { ...now, loading: false } : now)));
  };
  return { posts: shown?.items ?? [], loading: !!key && (!shown || shown.loading), failed: shown?.failed === true, more };
}

/** The signed-in account's own feeds, starter packs or lists; nothing is read until `kind` names one. */
export function useOwnCollection(session: Session, kind: ProfileCollectionKind | null) {
  const id = session?.user.webId ?? null;
  const key = id && kind ? `${KEY(session)}|${kind}` : null;
  const [rows, setRows] = useState<Rows<ProfileCollectionItem> | null>(null);
  useEffect(() => {
    if (!key || !id || !kind) return;
    const controller = new AbortController();
    fetchAccountCollections(id, kind, null, controller.signal)
      .then((page) => setRows({ key, items: page.items, cursor: page.cursor, loading: false, failed: false }))
      .catch(() => { if (!controller.signal.aborted) setRows({ key, items: [], cursor: null, loading: false, failed: true }); });
    return () => controller.abort();
  }, [key, id, kind]);
  const shown = rows?.key === key ? rows : null;
  const more = () => {
    if (!shown?.cursor || shown.loading || !id || !kind) return;
    setRows({ ...shown, loading: true });
    fetchAccountCollections(id, kind, shown.cursor)
      .then((page) => setRows((now) => (now?.key === key ? { ...now, items: [...now.items, ...page.items], cursor: page.cursor, loading: false } : now)))
      .catch(() => setRows((now) => (now?.key === key ? { ...now, loading: false } : now)));
  };
  return { items: shown?.items ?? [], loading: !shown, failed: shown?.failed === true, more };
}
