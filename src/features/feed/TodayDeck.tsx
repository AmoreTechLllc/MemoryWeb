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
  const [liked, setLiked] = useState(false)
  const [reposted, setReposted] = useState(false)
  const { saved, toggleSaved } = useSavedPost(post.id)
  const img = post.images?.[0]
  const reactions = post.reactions.reduce((n, [, count]) => n + count, 0)

  const action = (event: MouseEvent, run: () => void) => {
    event.stopPropagation()
    run()
  }

  return (
    <div
      onClick={onOpen}
      className="flex h-[250px] w-[228px] cursor-pointer flex-none snap-start flex-col gap-2.5 rounded-[22px] border border-rule bg-chip p-[15px]"
    >
      <div className="flex items-center gap-[9px]">
        <Avatar name={post.author.name} src={post.author.avatar} size={26} />
        <span className="text-[11.5px] font-bold tracking-[-0.005em]">
          {post.author.name}
        </span>
      </div>
      <p
        className={`min-h-0 flex-1 overflow-hidden font-serif tracking-[-0.005em] [text-wrap:pretty] ${
          img ? "line-clamp-3 text-[16.5px] leading-[1.36]" : "line-clamp-6 text-[21px] leading-[1.32]"
        }`}
      >
        {post.text}
      </p>
      {img && (
        <div
          className="h-[88px] flex-none overflow-hidden rounded-xl bg-surface bg-cover bg-center"
          style={{ backgroundImage: `url(${img.src})` }}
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
