import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import Icon from "../../components/ui/Icon";
import { leftOutCount } from "../../lib/i18n/counts";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import { openPost } from "../../lib/nav";
import { FILTERED_AS } from "../../lib/useFeedPreview";
import type { useFeedNow } from "../../lib/useFeedNow";
import { Note } from "./FeedParts";

/** "Posts right now": what the feed would show, and what each post is there for. */
export default function FeedNow({ now, nameOf }: { now: ReturnType<typeof useFeedNow>; /** What a list, starter pack or community is called. */ nameOf: (address: string) => string }) {
  const { posts, busy, arriving, error, retry, empty } = now;
  const shown = (posts?.posts ?? []).map((post) => ({ post, filter: matchedKeywordFilter(post, FILTERED_AS) })).filter(({ filter }) => filter?.action !== "drop");
  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-7 items-baseline justify-between gap-2.5">
        <h2 className="text-[19px] font-bold tracking-[-0.3px]"><Trans>Posts right now</Trans></h2>
        {posts && <span className="text-[14px] font-semibold text-ink2">{leftOutCount(posts.leftOut)}</span>}
      </div>
      <p role="status" className="sr-only">{busy ? t`Looking for posts…` : ""}</p>
      {!empty && posts?.unread.map((address) => <p key={address} role="status" className="flex items-start gap-2 text-[14px] leading-[1.4] text-ink2"><Icon name="warning" size={17} className="mt-px shrink-0"/><Trans>{nameOf(address)} can’t be read right now, so its posts are missing here.</Trans></p>)}
      {error ? <div className="-mx-4"><Note onRetry={retry}>{error}</Note></div>
        : shown.length ? <div aria-busy={busy} className={`-mx-[18px] transition-opacity ${busy ? "opacity-55" : ""}`}><PostList>{shown.map(({ post, filter }) => <div key={post.id} data-post-row><PostCard post={post} keywordFilter={filter} filterContext={FILTERED_AS} onOpen={() => openPost(post)}/></div>)}</PostList></div>
        : <p className="text-[15px] leading-[1.45] text-ink2">{busy ? t`Looking for posts…` : arriving ? t`Bringing in posts about it…` : empty ? t`Add a name or a person, and their posts show here.` : posts?.nextCursor ? t`Nothing that fits lately. The feed looks further back.` : t`Nothing matches yet. Add a name or a person.`}</p>}
    </section>
  );
}
