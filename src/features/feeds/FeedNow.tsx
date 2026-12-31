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
import { FEED_ORDERS, type FeedOrder } from "../../lib/feedRules";
import { Note } from "./FeedParts";

/** "Posts right now": what the feed would show, and what each post is there for. */
export default function FeedNow({ now, nameOf, order, onOrder, onLeftOut }: { now: ReturnType<typeof useFeedNow>; /** What a list, starter pack or community is called. */ nameOf: (address: string) => string; order: FeedOrder; onOrder: (order: FeedOrder) => void; /** Opens the posts that stay out. */ onLeftOut: () => void }) {
  const { posts, busy, arriving, error, retry, empty } = now;
  const shown = (posts?.posts ?? []).map((post) => ({ post, filter: matchedKeywordFilter(post, FILTERED_AS) })).filter(({ filter }) => filter?.action !== "drop");
  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-7 items-baseline justify-between gap-2.5">
        <h2 className="text-[19px] font-bold tracking-[-0.3px]"><Trans>Posts right now</Trans></h2>
        {!empty && posts && posts.leftOut > 0 && <button type="button" onClick={onLeftOut} className="-my-2 flex min-h-11 items-center gap-1 text-[14px] font-semibold text-accent">{leftOutCount(posts.leftOut)}<Icon name="caret-right" size={13}/></button>}
      </div>
      {!empty && <Order order={order} onChange={onOrder}/>}
      <p role="status" className="sr-only">{busy ? t`Looking for posts…` : ""}</p>
      {!empty && posts?.unread.map((address) => <p key={address} role="status" className="flex items-start gap-2 text-[14px] leading-[1.4] text-ink2"><Icon name="warning" size={17} className="mt-px shrink-0"/><Trans>{nameOf(address)} can’t be read right now, so its posts are missing here.</Trans></p>)}
      {error ? <div className="-mx-4"><Note onRetry={retry}>{error}</Note></div>
        : shown.length ? <div aria-busy={busy} className={`-mx-[18px] transition-opacity ${busy ? "opacity-55" : ""}`}><PostList>{shown.map(({ post, filter }) => <div key={post.id} data-post-row><PostCard post={post} keywordFilter={filter} filterContext={FILTERED_AS} onOpen={() => openPost(post)}/></div>)}</PostList></div>
        : <p className="text-[15px] leading-[1.45] text-ink2">{busy ? t`Looking for posts…` : arriving ? t`Bringing in posts about it…` : empty ? t`Add a name or a person, and their posts show here.` : posts?.nextCursor ? t`Nothing that fits lately. The feed looks further back.` : t`Nothing matches yet. Add a name or a person.`}</p>}
    </section>
  );
}

function Order({ order, onChange }: { order: FeedOrder; onChange: (order: FeedOrder) => void }) {
  const words: Record<FeedOrder, [string, string]> = {
    newest: [t`Newest`, t`The latest posts first.`],
    popular: [t`Popular`, t`Most likes, reposts and replies first, from both networks together.`],
    mixed: [t`Mixed`, t`New and popular posts together.`],
  };
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label={t`Order`} className="flex rounded-full bg-chip p-[3px]">
        {FEED_ORDERS.map((value) => <button key={value} type="button" aria-pressed={order === value} onClick={() => onChange(value)} className={`min-h-11 min-w-0 flex-1 truncate rounded-full px-2 text-[14px] font-semibold ${order === value ? "bg-ink text-bg" : "text-ink"}`}>{words[value][0]}</button>)}
      </div>
      <p className="text-[14px] leading-[1.4] text-ink2">{words[order][1]}</p>
    </div>
  );
}
