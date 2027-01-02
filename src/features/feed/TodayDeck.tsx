import { isInCommunity } from "../../lib/community"
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import Icon from '../../components/ui/Icon'
import Avatar from '../../components/ui/Avatar'
import LinkPlayButton from '../../components/LinkPlayButton'
import LinkPreviewImage from '../../components/LinkPreviewImage'
import { AudioAttachment } from '../../components/MediaCover'
import Picture from '../../components/Picture'
import InYourLanguage from '../../components/InYourLanguage'
import PostText from '../../components/PostText'
import type { Post } from '../../lib/api/types'
import { useLinkPreview } from '../../lib/api/linkPreview'
import { playInMiniPlayer } from '../../lib/miniPlayer'
import { postPage } from '../../lib/nav'
import { useEngagement } from '../../lib/engagement'
import { lookData, postLook } from '../../lib/quickLook'
import { wordsOf } from '../../lib/replyContext'
import type { TextLink } from '../../lib/textLinks'
import { enoughToTranslate } from '../../lib/translation/languages'
import PostAbove from '../../components/PostAbove'
import ReplyTo from '../../components/ReplyTo'
import { useSavedPost } from '../../lib/savedPosts'
import { compact } from "../../lib/i18n/format";

const NO_LINKS: TextLink[] = []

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
  // A film plays in the mini player: the card is too small for one, and slides away.
  const video = post.video && !post.video.loop ? post.video : undefined
  const page = picture || video ? undefined : post.linkCard
  const audio = picture || video || page ? undefined : post.audio
  const words = wordsOf(post)
  const answered = post.live?.answered
  const large = !picture && !video && !page && !audio && words.text.length <= SHORT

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
      {answered && <PostAbove answered={answered} context="Home feed" place="small" />}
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
      {post.live?.parentUri && !answered && <ReplyTo name={post.live.replyTo?.name} id={post.live.replyTo?.id} missing="another" className="-mt-1" />}
      {/* The clamp sits inside the stretching box: on the box itself, lines past the clamp still paint and get cut. */}
      <div className="min-h-0 flex-1 overflow-hidden">
        <p
          className={`whitespace-pre-line font-serif [overflow-wrap:anywhere] [text-wrap:pretty] ${
            large
              ? `${answered ? "line-clamp-6" : "line-clamp-9"} text-[21px] leading-[1.32] tracking-[-0.012em]`
              : `text-[16.5px] leading-[1.42] tracking-[-0.005em] ${picture || video || page || audio ? (answered ? "line-clamp-2" : "line-clamp-3") : answered ? "line-clamp-8" : "line-clamp-11"}`
          }`}
        >
          {post.live && !post.cw && enoughToTranslate(words.text) ? <InYourLanguage text={words.text} links={words.textLinks ?? NO_LINKS} lang={post.live.language}/> : <PostText text={words.text} links={words.textLinks}/>}
        </p>
      </div>
      {(picture || video) && (
        <div className={`relative w-full flex-none ${answered ? "h-36" : "h-48"} overflow-hidden rounded-2xl bg-chip`}>
          {picture && <Picture src={picture} alt={own?.alt ?? ""} onGiveUp={() => setFailed(picture)} className="h-full w-full object-cover" />}
          {video && (
            <button
              type="button"
              aria-label={t`Play video by ${post.author.name}`}
              onClick={(event) => action(event, () => playInMiniPlayer({ kind: "video", src: video.src, title: t`Video by ${post.author.name}`, by: post.author.handle, author: post.author.id, image: video.poster, captions: video.captions, page: postPage(post) }))}
              className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/30 bg-[rgba(12,11,9,.52)] text-[#fffefb] backdrop-blur-[4px] active:opacity-80"
            >
              <Icon name="play" size={22} filled className="ml-0.5" />
            </button>
          )}
        </div>
      )}
      {audio && <AudioAttachment audio={{ ...audio, captions: undefined }} from={{ name: post.author.name, avatar: post.author.avatar, page: postPage(post), author: post.author.id }} className="flex-none" />}
      {page && (
        <div className="relative flex-none">
          <LinkPlayButton link={page} by={post.author.name} page={postPage(post)} author={post.author.id} className={`w-full ${answered ? "h-[72px]" : "h-[116px]"}`} />
          <a
            href={page.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => event.stopPropagation()}
            data-look={lookData({ kind: "link", url: page.url, card: page })}
            className="block overflow-hidden rounded-xl border border-rule bg-chip/50"
          >
            {page.image && <LinkPreviewImage wide src={page.image} className={`w-full ${answered ? "h-[72px]" : "h-[116px]"}`} />}
            <span className="block px-3 pb-2.5 pt-2">
              <span className="block truncate font-mono text-[10px] uppercase tracking-[0.045em] text-ink2">{page.domain}</span>
              <span className="mt-0.5 line-clamp-2 font-serif text-[15px] font-semibold leading-[1.25]">{page.title}</span>
            </span>
          </a>
        </div>
      )}
      <div className="relative mt-auto flex items-center justify-between border-t border-rule pt-2 text-ink2">
        <button aria-label={t`Comment`} onClick={(e) => action(e, onOpen)} className="flex items-center gap-1">
          <Icon name="chat-teardrop-text" size={17} />
          <span className="font-mono text-[11px] tabular-nums">{post.replies}</span>
        </button>
        {!isInCommunity(post.live?.uri) && <button
          type="button"
          aria-label={reposted ? t`Undo repost` : t`Repost`}
          aria-pressed={reposted}
          onClick={(event) => action(event, toggleRepost)}
          className={reposted ? 'text-accent' : 'text-ink2'}
        >
          <Icon name="repeat" size={17} />
        </button>}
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
