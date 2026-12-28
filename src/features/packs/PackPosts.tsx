import { t } from "@lingui/core/macro";
import { useState } from "react";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import Note from "../../components/ui/Note";
import { fetchPackPosts, packPostsKey } from "../../lib/api/feed";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import type { Post } from "../../lib/api/types";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import { openPost } from "../../lib/nav";
import { useKept } from "../../lib/useKept";

const CONTEXT = "Subscribed feeds";

/** What the people in a pack posted, newest first, from both networks. */
export default function PackPosts({ uri }: { uri: string }) {
  const first = useKept({ key: packPostsKey(uri), load: () => fetchPackPosts(uri) });
  useKeywordFiltersVersion();
  const [older, setOlder] = useState<{ posts: Post[]; cursor: string | null } | null>(null);
  const [more, setMore] = useState({ busy: false, failed: false });
  const cursor = older ? older.cursor : first.value?.nextCursor ?? null;

  const loadMore = async () => {
    if (!cursor || more.busy) return;
    setMore({ busy: true, failed: false });
    try {
      const next = await fetchPackPosts(uri, cursor);
      setOlder((now) => ({ posts: [...(now?.posts ?? []), ...next.posts], cursor: next.nextCursor }));
      setMore({ busy: false, failed: false });
    } catch {
      setMore({ busy: false, failed: true });
    }
  };

  const seen = new Set<string>();
  const posts = [...(first.value?.posts ?? []), ...(older?.posts ?? [])]
    .filter((post) => !seen.has(post.id) && Boolean(seen.add(post.id)))
    .map((post) => ({ post, filter: matchedKeywordFilter(post, CONTEXT) }))
    .filter(({ filter }) => filter?.action !== "drop");
  return (
    <>
      {posts.length > 0
        ? <PostList>{posts.map(({ post, filter }) => <PostCard key={post.id} post={post} keywordFilter={filter} filterContext={CONTEXT} onOpen={() => openPost(post)} />)}</PostList>
        : <div className="px-1.5">{first.error ? <Note onRetry={first.retry}>{first.error}</Note> : <Note>{first.value ? t`No recent posts from these people have reached Paper.` : t`Finding their posts…`}</Note>}</div>}
      {cursor && <div className="py-4 text-center"><button type="button" disabled={more.busy} onClick={() => void loadMore()} className="text-[13px] font-semibold text-accent disabled:opacity-60">{more.busy ? t`Loading…` : more.failed ? t`Didn’t load. Try again` : t`Show more`}</button></div>}
    </>
  );
}
