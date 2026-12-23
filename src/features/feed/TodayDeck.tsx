import { useState } from 'react'
import type { MouseEvent } from 'react'
import Icon from '../../components/ui/Icon'
import Avatar from '../../components/ui/Avatar'
import type { Post } from '../../lib/api/types'
import { useSavedPost } from '../../lib/savedPosts'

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

function TodayCard({ post, onOpen }: { post: Post; onOpen: () => void }) {
  // A live post's count already includes the viewer's own like.
  const likedByYou = post.live?.likedByYou === true
  const [liked, setLiked] = useState(likedByYou)
  const [reposted, setReposted] = useState(post.live?.repostedByYou === true)
  const { saved, toggleSaved } = useSavedPost(post.id, post)
  const [imageFailed, setImageFailed] = useState(false)
  const img = imageFailed ? undefined : post.images?.[0]
  const reactions = post.reactions.reduce((n, [, count]) => n + count, 0) - (likedByYou ? 1 : 0)

  const action = (event: MouseEvent, run: () => void) => {
    event.stopPropagation()
    run()
  }

  return (
    <div
      onClick={onOpen}
      className="flex h-[250px] w-[228px] cursor-pointer flex-none snap-start flex-col gap-2.5 rounded-[22px] border border-rule bg-bg p-[15px]"
    >
      <div className="flex items-center gap-[9px]">
        <Avatar name={post.author.name} src={post.author.avatar} size={30} />
        <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
          <span className="max-w-full flex-none truncate text-[11.5px] font-bold tracking-[-0.005em]">
            {post.author.name}
          </span>
          <span className="min-w-0 flex-[0_2_auto] truncate font-mono text-[11px] text-accent-ico">
            {post.author.handle}
          </span>
        </div>
      </div>
      {/* The clamp sits inside the stretching box: on the box itself, lines past the clamp still paint and get cut. */}
      <div className={`min-h-0 flex-1 overflow-hidden ${img ? "" : "flex items-center"}`}>
        <p
          className={`w-full whitespace-pre-line font-serif [overflow-wrap:anywhere] [text-wrap:pretty] ${
            img ? "line-clamp-2 text-[16.5px] leading-[1.36] tracking-[-0.005em]" : "line-clamp-5 text-[21px] leading-[1.32] tracking-[-0.012em]"
          }`}
        >
          {post.text}
        </p>
      </div>
      {img && (
        <img
          src={img.src}
          alt={img.alt ?? ""}
          onError={() => setImageFailed(true)}
          className="h-[88px] w-full flex-none rounded-xl bg-chip object-cover"
        />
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
          onClick={(event) => action(event, () => setReposted((value) => !value))}
          className={reposted ? 'text-accent' : 'text-ink2'}
        >
          <Icon name="repeat" size={17} />
        </button>
        <button aria-label="Like" aria-pressed={liked} onClick={(e) => action(e, () => setLiked(!liked))} className={`flex items-center gap-1 ${liked ? "text-[#d74355]" : ""}`}>
          <Icon name="hand-heart" size={17} filled={liked} />
          <span className="font-mono text-[11px] tabular-nums">{compact.format(reactions + (liked ? 1 : 0))}</span>
        </button>
        <button aria-label="Save" aria-pressed={saved} onClick={(e) => action(e, toggleSaved)} className={saved ? "text-accent" : ""}>
          <Icon name="bookmark-simple" size={17} filled={saved} />
        </button>
        <time className="font-mono text-[10px] tabular-nums">{post.when}</time>
      </div>
    </div>
  )
}
