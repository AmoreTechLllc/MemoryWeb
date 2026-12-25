import { useEffect, useState } from "react";
import { fetchAccountCollections, type ProfileCollectionItem, type ProfileCollectionKind } from "../../lib/api/accounts";
import { fetchAuthorPage, FEEDS_STALE_EVENT } from "../../lib/api/feed";
import { readApiSession } from "../../lib/api/session";
import type { Post } from "../../lib/api/types";

type Session = ReturnType<typeof readApiSession>;
const KEY = (session: Session) => (session ? `${session.user.webId}|${session.user.atprotoDid ?? ""}` : null);

type Rows<T> = { key: string; items: T[]; cursor: string | null; loading: boolean; failed: boolean };

/** The signed-in account's own posts, from both of its networks, newest first. */
export function useOwnPosts(session: Session) {
  const key = KEY(session);
  const uri = session?.user.webId ?? null;
  const did = session?.user.atprotoDid ?? null;
  const [rows, setRows] = useState<Rows<Post> | null>(null);
  const [round, setRound] = useState(0);
  // Posted or deleted meanwhile: read again.
  useEffect(() => {
    const again = () => setRound((now) => now + 1);
    window.addEventListener(FEEDS_STALE_EVENT, again);
    return () => window.removeEventListener(FEEDS_STALE_EVENT, again);
  }, []);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    fetchAuthorPage({ uri, did }, "start", controller.signal)
      .then((page) => setRows({ key, items: page.posts, cursor: page.nextCursor, loading: false, failed: false }))
      .catch(() => { if (!controller.signal.aborted) setRows((now) => (now?.key === key ? now : { key, items: [], cursor: null, loading: false, failed: true })); });
    return () => controller.abort();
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
