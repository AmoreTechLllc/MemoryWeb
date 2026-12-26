import { useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import Icon from '../../components/ui/Icon'
import Avatar from '../../components/ui/Avatar'
import PostText from '../../components/PostText'
import type { Post } from '../../lib/api/types'
import { useLinkPreview } from '../../lib/api/linkPreview'
import { useEngagement } from '../../lib/engagement'
import { useSavedPost } from '../../lib/savedPosts'

/** Posts up to this long, without a picture, are set in larger text. */
const SHORT = 110

const compact = new Intl.NumberFormat('en', { notation: 'compact' })

type TodayDeckProps = {
  posts: Post[]
  onOpen: (post: Post) => void
}

export default function TodayDeck({ posts, onOpen }: TodayDeckProps)  {
  return (
    <div>
      <div className="flex items-center justify-between px-5 pb-[9px] pt-[11px]">
        <span className="font-mono text-[11px] uppercase tracking-[0.05em] text-ink2">Today</span>
        <Icon name="arrow_forward" size={16} className="text-ink2" />
      </div>
      <div className="no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-5 pt-0.5">
        {posts.map((p) => (
          <TodayCard key={p.id} post={p} onOpen={() => onOpen(p)} />
        ))}
      </div>
    </div>
  )
}

function TodayCard({ post: given, onOpen }: { post: Post; onOpen: () => void }) {
  const card = useRef<HTMLDivElement>(null)
  const post = useLinkPreview(given, card, 'home')
  const { liked, likes, toggleLike, reposted, toggleRepost } = useEngagement(post)
  const { saved, toggleSaved } = useSavedPost(post.id, post)
  const [failed, setFailed] = useState<string | null>(null)
  // The post's own picture, or else that of the page it links to, with the page's site named on it.
  const own = post.images?.[0]
  const page = own ? undefined : post.linkCard
  const src = own?.src ?? page?.image
  const picture = src && src !== failed ? src : undefined
  const large = !picture && post.text.length <= SHORT

  const action = (event: MouseEvent, run: () => void) => {
    event.stopPropagation()
    run()
  }

  return (
    <div
      ref={card}
      onClick={onOpen}
      className="flex h-[322px] w-[min(300px,calc(100%-28px))] cursor-pointer flex-none snap-start flex-col gap-[11px] rounded-[26px] border border-rule bg-bg p-4 pb-3"
    >
      <div className="flex items-center gap-2.5">
        <Avatar name={post.author.name} src={post.author.avatar} size={34} />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-px">
          <span className="max-w-full truncate text-[13px] font-bold tracking-[-0.005em]">
            {post.author.name}
          </span>
          <span className="max-w-full truncate font-mono text-[11px] text-accent-ico">
            {post.author.handle}
          </span>
        </div>
      </div>
      {/* The clamp sits inside the stretching box: on the box itself, lines past the clamp still paint and get cut. */}
      <div className={`min-h-0 flex-1 overflow-hidden ${large ? "flex items-center" : ""}`}>
        <p
          className={`w-full whitespace-pre-line font-serif [overflow-wrap:anywhere] [text-wrap:pretty] ${
            large ? "line-clamp-7 text-[21px] leading-[1.32] tracking-[-0.012em]" : `text-[16.5px] leading-[1.42] tracking-[-0.005em] ${picture ? "line-clamp-3" : "line-clamp-8"}`
          }`}
        >
          <PostText text={post.text} links={post.live?.textLinks}/>
        </p>
      </div>
      {picture && (
        <div className="relative h-32 w-full flex-none overflow-hidden rounded-2xl bg-chip">
          <img
            src={picture}
            alt={own?.alt ?? ""}
            referrerPolicy={page ? "no-referrer" : undefined}
            onError={() => setFailed(picture)}
            className="size-full object-cover"
          />
          {page && (
            <span className="absolute inset-x-0 bottom-0 truncate bg-[linear-gradient(0deg,rgba(0,0,0,.72),rgba(0,0,0,0))] px-2.5 pb-2 pt-6 font-mono text-[11px] uppercase tracking-[0.036em] text-[#fffefb]">
              {page.domain}
            </span>
          )}
        </div>
      )}
      <div className="relative mt-auto flex items-center justify-between border-t border-rule pt-2 text-ink2">
        <button aria-label="Comment" onClick={(e) => action(e, onOpen)} className="flex items-center gap-1">
          <Icon name="chat-teardrop-text" size={17} />
          <span className="font-mono text-[11px] tabular-nums">{post.replies}</span>
        </button>
        <button
          type="button"
          aria-label={reposted ? 'Undo repost' : 'Repost'}
          aria-pressed={reposted}
          onClick={(event) => action(event, toggleRepost)}
          className={reposted ? 'text-accent' : 'text-ink2'}
        >
          <Icon name="repeat" size={17} />
        </button>
        <button aria-label="Like" aria-pressed={liked} onClick={(e) => action(e, toggleLike)} className={`flex items-center gap-1 ${liked ? "text-[#d74355]" : ""}`}>
          <Icon name="hand-heart" size={17} filled={liked} />
          <span className="font-mono text-[11px] tabular-nums">{compact.format(likes)}</span>
        </button>
        <button aria-label="Save" aria-pressed={saved} onClick={(e) => action(e, toggleSaved)} className={saved ? "text-accent" : ""}>
          <Icon name="bookmark-simple" size={17} filled={saved} />
        </button>
        <time className="font-mono text-[10px] tabular-nums">{post.when}</time>
      </div>
    </div>
  )
}
