import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import Icon from '../../components/ui/Icon'
import Avatar from '../../components/ui/Avatar'
import LinkPreviewImage from '../../components/LinkPreviewImage'
import Picture from '../../components/Picture'
import PostText from '../../components/PostText'
import type { Post } from '../../lib/api/types'
import { useLinkPreview } from '../../lib/api/linkPreview'
import { useEngagement } from '../../lib/engagement'
import { lookData, postLook } from '../../lib/quickLook'
import { wordsOf } from '../../lib/replyContext'
import ReplyTo from '../../components/ReplyTo'
import { useSavedPost } from '../../lib/savedPosts'
import { compact } from "../../lib/i18n/format";

/** Posts up to this long, without a picture, are set in larger text. */
const SHORT = 110


type TodayDeckProps = {
  posts: Post[]
  onOpen: (post: Post) => void
}

export default function TodayDeck({ posts, onOpen }: TodayDeckProps)  {
  return (
    <div>
      <div className="flex items-center justify-between px-5 pb-[9px] pt-[11px]">
        <span className="font-mono text-[11px] uppercase tracking-[0.05em] text-ink2"><Trans>Today</Trans></span>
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
  const own = post.images?.[0]
  const picture = own && own.src !== failed ? own.src : undefined
  const page = picture ? undefined : post.linkCard
  const words = wordsOf(post)
  const large = !picture && !page && words.text.length <= SHORT

  const action = (event: MouseEvent, run: () => void) => {
    event.stopPropagation()
    run()
  }

  return (
    <div
      ref={card}
      onClick={onOpen}
      data-look={lookData(postLook(post))}
      className="flex h-[400px] w-[min(300px,calc(100%-28px))] cursor-pointer flex-none snap-start flex-col gap-[11px] rounded-[26px] border border-rule bg-bg p-4 pb-3"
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
      {post.live?.parentUri && <ReplyTo name={post.live.replyTo?.name} id={post.live.replyTo?.id} missing="another" className="-mt-1" />}
      {/* The clamp sits inside the stretching box: on the box itself, lines past the clamp still paint and get cut. */}
      <div className="min-h-0 flex-1 overflow-hidden">
        <p
          className={`whitespace-pre-line font-serif [overflow-wrap:anywhere] [text-wrap:pretty] ${
            large
              ? "line-clamp-9 text-[21px] leading-[1.32] tracking-[-0.012em]"
              : `text-[16.5px] leading-[1.42] tracking-[-0.005em] ${picture || page ? "line-clamp-3" : "line-clamp-11"}`
          }`}
        >
          <PostText text={words.text} links={words.textLinks}/>
        </p>
      </div>
      {picture && (
        <Picture
          src={picture}
          alt={own?.alt ?? ""}
          onGiveUp={() => setFailed(picture)}
          className="h-48 w-full flex-none rounded-2xl bg-chip object-cover"
        />
      )}
      {page && (
        <a
          href={page.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => event.stopPropagation()}
          data-look={lookData({ kind: 'link', url: page.url, card: page })}
          className="block flex-none overflow-hidden rounded-xl border border-rule bg-chip/50"
        >
          {page.image && <LinkPreviewImage src={page.image} className="h-[116px] w-full object-cover" />}
          <span className="block px-3 pb-2.5 pt-2">
            <span className="block truncate font-mono text-[10px] uppercase tracking-[0.045em] text-ink2">{page.domain}</span>
            <span className="mt-0.5 line-clamp-2 font-serif text-[15px] font-semibold leading-[1.25]">{page.title}</span>
          </span>
        </a>
      )}
      <div className="relative mt-auto flex items-center justify-between border-t border-rule pt-2 text-ink2">
        <button aria-label={t`Comment`} onClick={(e) => action(e, onOpen)} className="flex items-center gap-1">
          <Icon name="chat-teardrop-text" size={17} />
          <span className="font-mono text-[11px] tabular-nums">{post.replies}</span>
        </button>
        <button
          type="button"
          aria-label={reposted ? t`Undo repost` : t`Repost`}
          aria-pressed={reposted}
          onClick={(event) => action(event, toggleRepost)}
          className={reposted ? 'text-accent' : 'text-ink2'}
        >
          <Icon name="repeat" size={17} />
        </button>
        <button aria-label={t`Like`} aria-pressed={liked} onClick={(e) => action(e, toggleLike)} className={`flex items-center gap-1 ${liked ? "text-[#d74355]" : ""}`}>
          <Icon name="hand-heart" size={17} filled={liked} />
          <span className="font-mono text-[11px] tabular-nums">{compact.format(likes)}</span>
        </button>
        <button aria-label={t`Save`} aria-pressed={saved} onClick={(e) => action(e, toggleSaved)} className={saved ? "text-accent" : ""}>
          <Icon name="bookmark-simple" size={17} filled={saved} />
        </button>
        <time className="font-mono text-[10px] tabular-nums">{post.when}</time>
      </div>
    </div>
  )
}
