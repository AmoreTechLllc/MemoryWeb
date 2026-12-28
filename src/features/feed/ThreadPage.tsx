import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Router } from "framework7/types";
import ActionButton from "../../components/ui/ActionButton";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import RepostButton from "../../components/ui/RepostButton";
import PostMenu from "../../components/PostMenu";
import { useEngagement } from "../../lib/engagement";
import LinkAuthors, { AuthorTag, TalkRow } from "../../components/LinkAuthors";
import { wrotePage } from "../../lib/api/pageAuthors";
import LinkReaderSheet from "../../components/LinkReaderSheet";
import Screen from "../../components/Screen";
import { posts } from "../../mocks/posts";
import type { Post, Reply } from "../../lib/api/types";
import { personPath } from "../../lib/api/accounts";
import { MemoryApiRequestError } from "../../lib/api/client";
import { FEEDS_STALE_EVENT, fetchThreadPage, rememberedPost, type ThreadPage as ThreadPageData } from "../../lib/api/feed";
import { useSignedInUserId } from "../../lib/api/session";
import { takeOver } from "../../lib/quietInsert";
import { placeReplies, threadRows, type ThreadRow } from "../../lib/threadOrder";
import { keepPlace, useQuietTimeline } from "../../lib/useQuietTimeline";
import { feedErrorText } from "./useLiveFeed";
import { go, goBack, postPage } from "../../lib/nav";
import { lookData } from "../../lib/quickLook";
import { useSavedPost } from "../../lib/savedPosts";
import { useSettingEnabled, useStoredSetting } from "../../lib/settings";
import { HideAgain, LabelChip, LabelCover, LabelWhySheet } from "../../components/ContentLabels";
import LinkEmbed from "../../components/LinkEmbed";
import LinkPlayButton from "../../components/LinkPlayButton";
import PostBody from "../../components/PostBody";
import VideoPlayer, { AnimatedImage } from "../../components/VideoPlayer";
import { AltBadge, AltList } from "../../components/AltText";
import { mediaLanguage } from "../../lib/translation/mediaLanguage";
import CompactMedia from "../../components/CompactMedia";
import { wordsOf } from "../../lib/replyContext";
import ReplyTo from "../../components/ReplyTo";
import { hasPictures } from "../../lib/shownMedia";
import QuotedPost from "../../components/QuotedPost";
import SharedFeed from "../../components/SharedFeed";
import MediaSlides from "../../components/MediaSlides";
import MediaCover, { AudioAttachment, CoverAgain, CoveredText } from "../../components/MediaCover";
import { usePostWarnings } from "../../lib/usePostWarnings";
import LinkPreviewImage from "../../components/LinkPreviewImage";
import Picture from "../../components/Picture";
import { useLinkPreview } from "../../lib/api/linkPreview";
import { blursAuthor } from "../../lib/moderationView";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import { dropsPost, matchedKeywordFilter } from "../../lib/keywordFilters";
import { coversPost, useKeywordFilter } from "../../lib/useKeywordFilter";
import { KeywordFilterCover, KeywordFilterTag } from "../../components/KeywordFilterCover";

const REPLY_RELATIONSHIPS: Record<string, "mutual" | "following"> = {
  "Priya Raman": "mutual", "Leticia Gonzales": "mutual", "Wayne Tsai": "following", "Sam Idris": "following", "Kenji Alvarez": "following", "Theo Ruiz": "following",
};

type MoreReplies = {
  hasMore: boolean;
  loading: boolean;
  error?: string;
  onLoadMore: () => void;
  /** Goes around the replies, for keeping the reader's place when new ones join. */
  list: RefObject<HTMLDivElement | null>;
};

/** Where a keyword filter must apply for a thread. */
const THREAD_CONTEXT = "Replies and threads";

/** `onDeleted`: what happens once the person deletes the post; without it, the page goes back. */
function ThreadBody({ post: given, moreReplies, onDeleted = () => goBack("/") }: { post: Post; moreReplies?: MoreReplies; onDeleted?: () => void }) {
  const article = useRef<HTMLElement>(null);
  const post = useLinkPreview(given, article, THREAD_CONTEXT);
  // Opened directly, what would hide the post in a list covers it instead (Memory decides it for the thread).
  const filter = useKeywordFilter(post, THREAD_CONTEXT);
  const warnings = usePostWarnings(post, filter?.action === "blur");
  const { view: labelView, covered, labelOpen, cwHidden, coverOn } = warnings;
  const words = wordsOf(post);
  const [filterOpened, setFilterOpened] = useState(false);
  const filterCovers = coversPost(filter) && (!filterOpened || labelView.locked);
  // With media, the author's warning is on the media's cover; without, it is a line with Show more.
  const cwOnCover = Boolean(post.cw) && warnings.kind !== null;
  const [whyOpen, setWhyOpen] = useState(false);
  // Memory's noOverride without mediaLocked: nothing on the post opens (with mediaLocked only the media stays shut).
  const allLocked = labelView.locked;
  // The only media, so its still image isn't shown as a picture beside it.
  const videoAlone = Boolean(post.video) && (post.kind === "video" || post.kind === "gif");
  const altAlways = useSettingEnabled("alt-always", false);
  const summariesEnabled = useSettingEnabled("thread-summaries", true);
  const relationshipHighlight = useStoredSetting("paper-relationship-highlight", "border");
  const readerLinks = useSettingEnabled("reader-links");
  const [readerOpen, setReaderOpen] = useState(false);
  const { saved, toggleSaved } = useSavedPost(post.id, post);
  const { liked, likes, toggleLike, reposted, reposts, toggleRepost } = useEngagement(post);
  const rows = useMemo(() => threadRows(given.thread, given), [given]);
  const [mine, setMine] = useState<string | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [replyRelationships, setReplyRelationships] = useState<Record<string, "mutual" | "following" | "none">>(() => Object.fromEntries(Object.entries(REPLY_RELATIONSHIPS)));

  const totalReactions = likes + (mine ? 1 : 0);

  return (
    <>
      <article ref={article} className="bg-surface px-5 pb-4 pt-4">
        {/* Author */}
        <div className="flex items-center gap-2.5">
          <span className={`shrink-0 overflow-hidden rounded-full ${blursAuthor(post) ? "[&>img]:blur-[6px]" : ""}`}>
            <Avatar name={post.author.name} src={post.author.avatar} size={40} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <span className="truncate text-[13px] font-bold">
                {post.author.name}
              </span>
              {post.author.verified && (
                <Icon
                  name="seal-check"
                  size={15}
                  filled
                  className="text-accent"
                />
              )}
            </div>
            <div className="truncate font-mono text-[11px] font-medium text-accent">
              {post.author.handle}
            </div>
          </div>
          <span className="font-mono text-[11px] text-ink2">{post.when}</span>
        </div>
        {!covered && post.live?.parentUri && <ReplyTo name={post.live.replyTo?.name} id={post.live.replyTo?.id} missing="another" className="mt-2" />}

        {covered && labelView.cover && <LabelCover view={labelView.cover} labels={post.labels} inset="mx-0" onShow={warnings.openLabel} onWhy={() => setWhyOpen(true)} />}
        {!covered && (labelView.cover ? [labelView.cover.reason, ...labelView.chips] : labelView.chips).map((reason) => (
          <LabelChip key={`${reason.kind}:${reason.labeler ?? ""}:${reason.label ?? ""}`} reason={reason} labels={post.labels} inset="mx-0" onClick={() => setWhyOpen(true)} />
        ))}

        {/* Content warning */}
        {!covered && !filterCovers && post.cw && (!cwOnCover || (warnings.cwByDefault && !cwHidden)) && (
          <div className="mt-4">
            <div className="min-w-0">
              <div className="mb-1 inline-flex items-center gap-1 rounded-full border border-[#d7a77e] bg-[#fbf2e9] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[#a65a2b] dark:border-[#795334] dark:bg-[#30241b] dark:text-[#e4ae7e]">
                <Icon name="warning" size={11} />
                {post.cwKind === "spoiler" ? t`Spoiler` : t`Content warning`}
                {post.cwSubject ? ` · ${post.cwSubject}` : ""}
              </div>
              <p className="text-sm font-medium">{post.cw}</p>
            </div>
            {!allLocked && !cwOnCover && <button
              onClick={warnings.toggleCw}
              className="mt-2 inline-flex rounded-lg border border-rule bg-surface px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink"
            >
              {cwHidden ? t`Show more` : t`Show less`}
            </button>}
          </div>
        )}

        {!covered && filter?.action === "tag" && <KeywordFilterTag filter={filter} className="mt-3" />}
        {!covered && filter && filterCovers && <KeywordFilterCover filter={filter} locked={allLocked} className="mt-4 w-full" onShow={() => setFilterOpened(true)} />}

        {!covered && !filterCovers && (!cwHidden || cwOnCover) && (
          <>
            {cwHidden ? (
              <CoveredText text={words.text} onReveal={warnings.reveal} className="mt-4 font-serif text-[20px] leading-[1.5]" />
            ) : words.html ? (
              // Sanitized by sanitizePostHtml (allow-listed tags, http(s) links only) before it reaches here.
              <PostBody
                translatable={Boolean(post.live)}
                brief={!post.cw}
                lang={post.live?.language}
                text={words.text}
                html={words.html}
                inset="mx-0"
                className="post-html mt-4 font-serif text-[20px] leading-[1.5] tracking-[-0.005em] [text-wrap:pretty]"
              />
            ) : (
              <PostBody
                translatable={Boolean(post.live)}
                brief={!post.cw}
                lang={post.live?.language}
                text={words.text}
                links={words.textLinks}
                inset="mx-0"
                className="mt-4 whitespace-pre-line font-serif text-[20px] leading-[1.5] tracking-[-0.005em] [text-wrap:pretty]"
              />
            )}

            {/* Pictures: one fills the width, several slide sideways */}
            {coverOn && <MediaCover item={post} labels={post.labels} warnings={warnings} keyword={filter?.word} ratio={post.ratio ?? "4 / 3"} className="mt-4 rounded-2xl" onWhy={() => setWhyOpen(true)} />}

            {!coverOn && post.slides && (
              <MediaSlides slides={post.slides} from={{ title: t`Video by ${post.author.name}`, by: post.author.handle, page: postPage(post), author: post.author.id }} className="relative mt-4 aspect-[4/5] max-h-[70vh] w-full overflow-hidden rounded-2xl bg-chip" contain showAlt={!altAlways} corner={warnings.canCover}>
                {warnings.canCover && <CoverAgain onClick={warnings.cover} />}
              </MediaSlides>
            )}

            {!coverOn && !post.slides && post.images && post.images.length > 0 && !videoAlone && (
              <div
                className="relative mt-4 overflow-hidden rounded-2xl bg-chip"
                style={{ aspectRatio: post.ratio ?? "4 / 3" }}
              >
                <div
                  className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto"
                >
                  {post.images.map((img, i) => (
                    <div key={i} className="relative h-full w-full flex-none snap-center">
                      {img.gif
                        ? <AnimatedImage src={img.src} still={img.still} alt={img.alt ?? ""} className="h-full w-full object-cover" />
                        : <Picture src={img.src} alt={img.alt ?? (post.live ? "" : post.alt ?? "")} className="h-full w-full object-cover" />}
                      {!altAlways && <AltBadge lang={mediaLanguage(post)} alt={img.alt ?? (post.live ? undefined : post.alt)} badge="bottom-2 left-2" />}
                    </div>
                  ))}
                </div>

                {warnings.canCover && <CoverAgain onClick={warnings.cover} />}

                {post.kind === "video" && !post.video && (
                  <span className="pointer-events-none absolute inset-0 grid place-items-center">
                    <span className="grid h-14 w-14 place-items-center rounded-full bg-black/60 text-white">
                      <Icon name="play" size={32} filled />
                    </span>
                  </span>
                )}
              </div>
            )}

            {!coverOn && post.video && !post.slides && (
              <div className="relative mt-4 overflow-hidden rounded-2xl" style={{ aspectRatio: post.ratio ?? "4 / 3" }}>
                <VideoPlayer key={post.video.src} video={post.video} contain from={{ title: t`Video by ${post.author.name}`, by: post.author.handle, page: postPage(post), author: post.author.id }} />
                {!altAlways && <AltBadge lang={mediaLanguage(post)} alt={post.video.alt} badge="left-[11px] top-[10px]" />}
                {videoAlone && warnings.canCover && <CoverAgain onClick={warnings.cover} />}
              </div>
            )}

            {post.linkCard && !(coverOn && (cwHidden || warnings.kind === "link")) && <div className="relative mt-4 overflow-hidden rounded-2xl border border-rule bg-chip/50"><LinkPlayButton link={post.linkCard} by={post.author.name} page={postPage(post)} author={post.author.id} className="aspect-[1.91/1] w-full"/><LinkEmbed link={post.linkCard} className="aspect-[1.91/1] w-full"/><a href={post.linkCard.url} target="_blank" rel="noopener noreferrer" onClick={(event) => { if (readerLinks) { event.preventDefault(); setReaderOpen(true); } }} className="block peer-data-[open]:[&_[data-preview]]:hidden">{post.linkCard.image && <LinkPreviewImage wide src={post.linkCard.image} className="aspect-[1.91/1] w-full"/>}<span className="block px-4 pt-3"><span className="font-mono text-[10px] uppercase tracking-wider text-ink2">{post.linkCard.domain}</span><h2 className="mt-1 font-serif text-[20px] font-semibold leading-[1.25]">{post.linkCard.title}</h2>{!post.linkCard.authors && !post.linkCard.authorName && post.linkCard.description && <p className="mt-2 text-[13px] leading-[1.45] text-ink2">{post.linkCard.description}</p>}</span></a><LinkAuthors link={post.linkCard} inset="px-4" />{!post.linkCard.own && <TalkRow url={post.linkCard.url} inset="px-4" />}</div>}

            {!coverOn && [...(post.audio ? [post.audio] : []), ...(post.moreAudio ?? [])].map((audio) => <AudioAttachment key={audio.src} audio={audio} from={{ name: post.author.name, avatar: blursAuthor(post) ? undefined : post.author.avatar, page: postPage(post), author: post.author.id }} className="mt-4" />)}

            {post.audioEmbed && !coverOn && <div className={`mt-4 overflow-hidden rounded-2xl ${post.audioEmbed.source === "spotify" ? "bg-[#153b2a] text-white" : post.audioEmbed.source === "apple" ? "border border-rule bg-chip text-ink" : "border border-rule bg-surface text-ink"}`}><div className="flex items-center gap-3 p-3.5"><span className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-accent/20"><Icon name="music-note" size={25}/></span><span className="min-w-0 flex-1"><span className="font-mono text-[10px] uppercase tracking-wider opacity-65">{post.audioEmbed.source === "apple" ? "Apple Music" : post.audioEmbed.source === "spotify" ? t`Spotify · Preview` : t`Audio`}</span><span className="mt-1 block truncate font-serif text-[19px] font-semibold">{post.audioEmbed.title}</span><span className="block truncate text-[13px] opacity-75">{post.audioEmbed.artist} · {post.audioEmbed.album}</span><span className="mt-1 block font-mono text-[10px] opacity-60">{post.audioEmbed.duration}</span></span><button type="button" aria-label={audioPlaying ? t`Pause audio preview` : t`Play audio preview`} onClick={() => setAudioPlaying((value) => !value)} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ink text-bg"><Icon name={audioPlaying ? "pause" : "play"} size={20} filled/></button></div><div className="mx-4 mb-3 h-1 rounded-full bg-rule"><span className={`block h-full rounded-full bg-accent ${audioPlaying ? "w-1/3" : "w-0"}`}/></div></div>}

            {/* Alt text, written out: every picture's, and the video's */}
            {!coverOn && <AltList lang={mediaLanguage(post)} images={videoAlone ? undefined : post.live ? post.images : post.images?.map((image, index) => ({ ...image, alt: image.alt ?? (index === 0 ? post.alt : undefined) }))} video={post.video} slides={post.slides} />}

            {!cwHidden && post.quoted && <QuotedPost quoted={post.quoted} context={THREAD_CONTEXT} className="mt-4" />}
            {!cwHidden && post.sharedFeedUri && <SharedFeed uri={post.sharedFeedUri} className="mt-4 w-full" />}

            {!cwHidden && post.reactions.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {post.reactions.map(([emoji, count]) => {
                  const active = post.live ? liked : mine === emoji;
                  return (
                    <button
                      key={emoji}
                      onClick={() => (post.live ? toggleLike() : setMine(active ? null : emoji))}
                      className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-sm transition-opacity active:opacity-60 ${
                        active ? "bg-accent/15 text-accent" : "bg-chip text-ink"
                      }`}
                    >
                      <span>{emoji}</span>
                      <span className="font-mono text-[11px] tabular-nums">
                        {post.live ? likes : count + (active ? 1 : 0)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {labelOpen && <HideAgain inset="mx-0" label={t`Hide post again`} onClick={warnings.closeLabel} />}

        {!covered && !filterCovers && (cwOnCover || !post.cw ? (warnings.canCover && !post.images?.length && !post.video) || warnings.onlyWordsOpen : !cwHidden) && (
          <HideAgain inset="mx-0" label={t`Hide post again`} onClick={cwOnCover || !post.cw ? warnings.cover : warnings.toggleCw} />
        )}

        {/* Actions */}
        <div className="-ml-1 mt-4 flex items-center justify-between border-t border-hair pr-2 pt-3">
          <ActionButton
            icon="chat-teardrop-text"
            label={t`Reply`}
            count={post.replies}
            onClick={() => go(`/compose/?replyTo=${encodeURIComponent(post.id)}`)}
          />
          <RepostButton count={post.live && reposts} reposted={reposted} onRepost={toggleRepost} onQuote={() => go(`/compose/?quoteTo=${encodeURIComponent(post.id)}`)} className="flex items-center gap-1.5 rounded-full py-1 pr-2 text-ink2 transition-opacity active:opacity-60" />
          <ActionButton
            icon="hand-heart"
            label={t`React`}
            count={totalReactions}
            active={liked}
            activeTone="love"
            onClick={toggleLike}
          />
          <ActionButton
            icon="bookmark-simple"
            label={t`Save`}
            active={saved}
            onClick={toggleSaved}
          />
          <PostMenu post={post} onDeleted={onDeleted} size={20} className="flex items-center rounded-full py-1 text-ink2 transition-opacity active:opacity-60" />
        </div>
      </article>

      {/* Replies */}
      <section ref={moreReplies?.list}>
        <div className="flex flex-col gap-1.5 px-5 pb-3.5 pt-4">
          <span className="font-mono text-[11px] uppercase tracking-[0.05em] text-ink2">
            <Trans>Replies · {post.replies}</Trans>
          </span>
          {summariesEnabled && post.summary && (
            <p className="text-[13px] leading-[1.55] opacity-85 [text-wrap:pretty]">
              {post.summary}
            </p>
          )}
        </div>

        {post.thread.length > 0 ? (
          <div className="flex flex-col gap-px border-y border-rule bg-rule">
            {rows.map(({ reply: r, ...row }, i) => r.id ? <div key={`${r.id}:${r.cwKind ?? ""}:${r.cw ?? ""}:${r.sensitive ? "s" : ""}`} data-post-row className={row.nested ? "-mt-px bg-surface pl-[34px] pr-5" : undefined}><LiveReply reply={r} row={row} wrote={wrotePage(post, r.post?.author.id)} /></div> : (
              (() => { const relationship = replyRelationships[r.who] ?? "none"; const followed = relationship !== "none"; const mutual = relationship === "mutual"; const highlightStyle = relationshipHighlight === "glow" && followed ? { filter: `drop-shadow(0 0 5px ${mutual ? "#4d79d8" : "var(--follow)"})` } : undefined; const highlightClass = relationshipHighlight === "border" ? (mutual ? "ring-[2px] ring-offset-2 ring-offset-surface ring-[#4d79d8]" : followed ? "ring-[2px] ring-offset-2 ring-offset-surface ring-follow" : "") : ""; return <div key={i} className="bg-surface px-5 py-3.5">
                <div className="flex items-center gap-[9px]">
                  <Avatar name={r.who} size={30} className={highlightClass} style={highlightStyle} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-bold">{r.who}</span>
                    {followed && <span className="block text-[11px] leading-[1.35] text-ink2">{mutual ? t`Friends` : t`Following`}</span>}
                  </span>
                  <button type="button" aria-label={followed ? t`Unfollow ${r.who}` : t`Follow ${r.who}`} aria-pressed={followed} onClick={() => setReplyRelationships((current) => ({ ...current, [r.who]: current[r.who] === "none" || !current[r.who] ? (REPLY_RELATIONSHIPS[r.who] === "mutual" ? "mutual" : "following") : "none" }))} className={`grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border ${followed ? "border-follow bg-follow/10 text-follow" : "border-rule bg-surface text-ink"}`}><Icon name={followed ? (mutual ? "users" : "user-check") : "user-plus"} size={16} /></button>
                  {r.best && (
                    <span className="rounded-[5px] border border-accent px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-accent">
                      <Trans>Best reply</Trans>
                    </span>
                  )}
                  <span className="font-mono text-[11px] text-ink2">
                    {r.when}
                  </span>
                </div>
                <p className="mt-2.5 font-serif text-base leading-[1.48] opacity-90 [text-wrap:pretty]">
                  {r.text}
                </p>
              </div>; })()
            ))}
          </div>
        ) : moreReplies?.loading || moreReplies?.error ? null : (
          <p className="px-5 pb-2 text-sm text-ink2"><Trans>No replies yet.</Trans></p>
        )}

        <button type="button" onClick={() => go(`/compose/?replyTo=${encodeURIComponent(post.id)}`)} className="mx-5 mt-4 flex w-[calc(100%-40px)] items-center gap-3 rounded-full border border-rule bg-surface px-4 py-3 text-left">
          <Avatar name="You" size={28} />
          <span className="flex-1 font-serif text-[15.5px] text-ink2">
            <Trans>Reply in this thread</Trans>
          </span>
          <Icon name="pencil-simple-line" size={18} className="text-ink2" />
        </button>

        {moreReplies && (moreReplies.loading || moreReplies.error || moreReplies.hasMore) && (
          <div className="flex flex-col items-center gap-2 px-5 pt-4">
            {moreReplies.loading ? (
              <p className="font-mono text-[11px] uppercase tracking-[0.036em] text-ink2"><Trans>Loading replies…</Trans></p>
            ) : (
              <>
                {moreReplies.error && <p className="text-center text-[13px] text-ink2">{moreReplies.error}</p>}
                <button type="button" onClick={moreReplies.onLoadMore} className="rounded-full border border-rule px-4 py-2 text-[13px] font-semibold text-ink">
                  {moreReplies.error ? t`Try again` : t`Load older replies`}
                </button>
              </>
            )}
          </div>
        )}

        <p className="px-5 pb-6 pt-3.5 font-mono text-[11px] leading-[1.7] tracking-[0.032em] text-ink2">
          <Trans>Showing {post.thread.length} of {Math.max(post.replies, post.thread.length)} replies</Trans>
        </p>
      </section>
      {readerOpen && post.linkCard && <LinkReaderSheet link={post.linkCard} onClose={() => setReaderOpen(false)} />}
      {whyOpen && <LabelWhySheet reasons={labelView.labels} labels={post.labels} unavailable={labelView.labelsUnavailable} onClose={() => setWhyOpen(false)} />}
    </>
  );
}

/** Reply, repost and like under a reply; the counts show once there are any. */
function ReplyActions({ post }: { post: Post }) {
  const { liked, likes, toggleLike, reposted, reposts, toggleRepost } = useEngagement(post);
  const compose = (as: "replyTo" | "quoteTo") => go(`/compose/?${as}=${encodeURIComponent(post.id)}`);
  const button = "flex min-h-9 items-center gap-1.5 font-mono text-[11px] transition-opacity active:opacity-60";
  return (
    <div className="-mb-1.5 mt-1.5 flex items-center gap-6">
      <button type="button" aria-label={t`Reply`} onClick={() => compose("replyTo")} className={`${button} text-ink2`}><Icon name="chat-teardrop-text" size={16} /></button>
      <RepostButton count={reposts || undefined} reposted={reposted} onRepost={toggleRepost} onQuote={() => compose("quoteTo")} className={`${button} text-ink2`} />
      <button type="button" aria-label={liked ? t`Unlike` : t`Like`} aria-pressed={liked} onClick={toggleLike} className={`${button} ${liked ? "text-[#e2503f]" : "text-ink2"}`}><Icon name="hand-heart" size={16} filled={liked} />{likes > 0 && likes}</button>
    </div>
  );
}

/**
 * A reply from the Memory API: its author, time and (sanitized) text, behind its content warning if it has one.
 * `wrote`: its author made the page the post links to.
 */
function LiveReply({ reply: given, row: { nested, answers, html }, wrote }: { reply: Reply; row: Omit<ThreadRow, "reply">; wrote: boolean }) {
  const row = useRef<HTMLDivElement>(null);
  const reply = useLinkPreview(given, row, THREAD_CONTEXT);
  const filter = useKeywordFilter(reply, THREAD_CONTEXT);
  const warnings = usePostWarnings(reply, filter?.action === "blur");
  const { view: labelView, labelOpen, cwHidden } = warnings;
  const [filterOpened, setFilterOpened] = useState(false);
  const filterCovers = coversPost(filter) && (!filterOpened || labelView.locked);
  // Nothing of the reply shows under a label's cover or the filter's.
  const covered = warnings.covered || filterCovers;
  const cwOnCover = Boolean(reply.cw) && warnings.kind !== null;
  const [whyOpen, setWhyOpen] = useState(false);
  const shown = !covered && !cwHidden;
  return (
    <div ref={row} className={`bg-surface ${nested ? "border-l-2 border-rule pb-3 pl-4 pt-1.5" : "px-5 py-3.5"} ${filter?.action === "dim" ? "opacity-50" : ""}`}>
      <div className="flex items-center gap-[9px]">
        <button type="button" aria-label={t`Open ${reply.who}'s profile`} disabled={!reply.post?.author.id} onClick={() => go(personPath(reply.post!.author.id!))} data-look={reply.post?.author.id && lookData({ kind: "person", id: reply.post.author.id })} className="flex min-w-0 flex-1 items-center gap-[9px] text-left">
          <span className={`shrink-0 overflow-hidden rounded-full ${blursAuthor(reply) ? "[&>img]:blur-[5px]" : ""}`}>
            <Avatar name={reply.who} src={reply.avatar} size={nested ? 26 : 30} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-[5px]"><span className="truncate text-[12.5px] font-bold">{reply.who}</span>{wrote && <AuthorTag />}</span>
            {reply.handle && <span className="block truncate font-mono text-[11px] leading-[1.35] text-ink2">{reply.handle}</span>}
          </span>
        </button>
        <span className="font-mono text-[11px] text-ink2">{reply.when}</span>
      </div>
      {answers && <ReplyTo name={answers === "missing" ? undefined : answers.who} id={answers === "missing" ? undefined : answers.post?.author.id} className="mt-[5px]" />}
      {!warnings.covered && filter?.action === "tag" && <KeywordFilterTag filter={filter} className="mt-2.5" />}
      {!warnings.covered && filter && filterCovers && <KeywordFilterCover filter={filter} locked={labelView.locked} noun="reply" className="mt-2.5 w-full" onShow={() => setFilterOpened(true)} />}
      {warnings.covered && labelView.cover && <LabelCover view={labelView.cover} labels={reply.labels} inset="mx-0" onShow={warnings.openLabel} onWhy={() => setWhyOpen(true)} />}
      {!covered && (labelView.cover ? [labelView.cover.reason, ...labelView.chips] : labelView.chips).map((reason) => (
        <LabelChip key={`${reason.kind}:${reason.labeler ?? ""}:${reason.label ?? ""}`} reason={reason} labels={reply.labels} inset="mx-0" onClick={() => setWhyOpen(true)} />
      ))}
      {!covered && reply.cw && (!cwOnCover || (warnings.cwByDefault && !cwHidden)) && (
        <div className="mt-2.5 flex items-center gap-2">
          <span className="min-w-0 flex-1 text-[13px] text-ink2">{reply.cw}</span>
          {!labelView.locked && !cwOnCover && <button type="button" aria-expanded={shown} onClick={warnings.toggleCw} className="shrink-0 rounded-full border border-rule px-3 py-1 text-[12px] font-semibold text-ink">
            {shown ? t`Show less` : t`Show more`}
          </button>}
        </div>
      )}
      {!covered && cwHidden && cwOnCover && <CoveredText text={reply.text} onReveal={warnings.reveal} className="mt-2.5 font-serif text-base leading-[1.48]" />}
      {!shown ? null : reply.html ? (
        // Sanitized by sanitizePostHtml (allow-listed tags, http(s) links only) before it reaches here.
        <PostBody translatable={Boolean(reply.post?.live)} brief={!reply.cw} lang={reply.language} text={reply.text} html={html ?? reply.html} inset="mx-0" className="post-html mt-2.5 font-serif text-base leading-[1.48] opacity-90 [text-wrap:pretty]" />
      ) : (
        <PostBody translatable={Boolean(reply.post?.live)} brief={!reply.cw} lang={reply.language} text={reply.text} links={reply.textLinks} inset="mx-0" className="mt-2.5 whitespace-pre-line font-serif text-base leading-[1.48] opacity-90 [text-wrap:pretty]" />
      )}
      {!covered && <CompactMedia item={reply} warnings={warnings} keyword={filter?.word} onWhy={() => setWhyOpen(true)} />}
      {shown && reply.quoted && <QuotedPost quoted={reply.quoted} context={THREAD_CONTEXT} className="mt-2.5" />}
      {shown && reply.sharedFeedUri && <SharedFeed uri={reply.sharedFeedUri} className="mt-2.5 w-full" />}
      {!covered && ((warnings.canCover && !hasPictures(reply)) || warnings.onlyWordsOpen) && <HideAgain inset="mx-0" label={t`Hide reply again`} onClick={warnings.cover} />}
      {!covered && reply.post && <ReplyActions post={reply.post} />}
      {labelOpen && <HideAgain inset="mx-0" label={t`Hide reply again`} onClick={warnings.closeLabel} />}
      {whyOpen && <LabelWhySheet reasons={labelView.labels} labels={reply.labels} unavailable={labelView.labelsUnavailable} onClose={() => setWhyOpen(false)} />}
    </div>
  );
}

// Replies the origin server sends back after the API asks it for the thread arrive within seconds:
// read the thread once more after this long, only while the screen is open.
const ORIGIN_REFRESH_DELAY_MS = 6000;

type ListedReply = Reply & { id: string };
const listed = (replies: Reply[]) => replies.filter((reply): reply is ListedReply => Boolean(reply.id));

type LiveThreadState = {
  status: "loading" | "ready" | "error" | "signed-out";
  root: Post | null;
  replies: Reply[];
  replyCount: number;
  cursor: string | null;
  pages: number;
  /** True when the API asked the origin server for this thread on the last first-page read. */
  refreshing: boolean;
  loadingMore: boolean;
  error?: string;
  moreError?: string;
  /** Which request moreError came from, so Try again repeats that one: a first-page read, or older replies. */
  moreErrorFrom?: "refresh" | "more";
};

function mergeReplies(first: Reply[], rest: Reply[]) {
  const seen = new Set(first.map((reply) => reply.id));
  return [...first, ...rest.filter((reply) => !seen.has(reply.id))];
}

/**
 * A first page read (on open, or a pull). Older pages already loaded are kept only
 * when the fresh page reaches them (it shares a reply with them). A fresh page that is the whole thread
 * replaces them. Otherwise new replies would sit between the two with no cursor to reach them, so paging
 * starts over.
 */
function withFirstPage(state: LiveThreadState, page: ThreadPageData): LiveThreadState {
  const loaded = new Set(state.replies.map((reply) => reply.id));
  // A fresh page with no cursor is the whole thread: it replaces what was loaded, so deleted replies go.
  const reachesLoaded = Boolean(page.nextCursor) && page.replies.some((reply) => loaded.has(reply.id));
  const keepOlder = state.pages > 1 && reachesLoaded;
  return {
    ...state,
    status: "ready",
    root: page.root ?? state.root,
    replies: placeReplies(mergeReplies([...page.replies, ...page.parents], keepOlder ? state.replies : [])),
    replyCount: Math.max(page.replyCount, state.pages > 0 ? 0 : state.replyCount),
    cursor: keepOlder ? state.cursor : page.nextCursor,
    pages: keepOlder ? state.pages : 1,
    refreshing: page.refreshing,
    error: undefined,
    ...(state.moreErrorFrom === "refresh" ? { moreError: undefined, moreErrorFrom: undefined } : {}),
  };
}

/**
 * A first page read while the thread is open: the post, the count and the replies already listed take their latest
 * version, such as a new content warning. New replies aren't added here, since that could move what is being read.
 */
function withLatest(state: LiveThreadState, page: ThreadPageData): LiveThreadState {
  if (!state.replies.length) return withFirstPage(state, page);
  const latest = new Map([...page.replies, ...page.parents].map((reply) => [reply.id, reply]));
  return {
    ...state,
    root: page.root ?? state.root,
    replyCount: Math.max(page.replyCount, state.replies.length),
    replies: state.replies.map((reply) => latest.get(reply.id) ?? reply),
  };
}

function threadError(state: LiveThreadState, error: unknown, from: "refresh" | "more"): LiveThreadState {
  if (error instanceof MemoryApiRequestError && error.status === 401) return { ...state, status: "signed-out", loadingMore: false };
  return state.status === "ready" ? { ...state, moreError: feedErrorText(error), moreErrorFrom: from, loadingMore: false } : { ...state, status: "error", error: feedErrorText(error), loadingMore: false };
}

function initialThreadState(uri: string): LiveThreadState {
  const cached = rememberedPost(uri);
  return { status: "loading", root: cached ?? null, replies: [], replyCount: cached?.replies ?? 0, cursor: null, pages: 0, refreshing: false, loadingMore: false };
}

function ThreadNotice({ title, detail, action }: { title: string; detail: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="mx-5 mt-16 flex flex-col items-center rounded-2xl border border-rule bg-surface px-6 py-8 text-center">
      <h2 className="font-serif text-xl font-semibold">{title}</h2>
      <p className="mt-1 max-w-70 text-sm leading-relaxed text-ink2">{detail}</p>
      {action && <button type="button" onClick={action.onClick} className="mt-4 rounded-full border border-rule px-4 py-2 text-[13px] font-semibold text-ink">{action.label}</button>}
    </div>
  );
}

/** The thread of a post from the Memory API: the post, then its replies, each with its answers under it. */
function useLiveThread(uri: string, accountId: number | null) {
  const [state, setState] = useState<LiveThreadState>(() => initialThreadState(uri));
  const inFlight = useRef(false);
  /** Older replies that new ones answer, from the reads that found those. */
  const answered = useRef(new Map<string, ListedReply>());
  const listOf = useRef<RefObject<HTMLDivElement | null> | null>(null);
  // Every read that replaces the first page (on open, a pull to refresh) takes the next number, and only the newest
  // one may answer, so an older read can't put back what a newer one replaced.
  const firstPageAsk = useRef(0);
  // What the thread shows changed under it (the viewer's label settings): read it again from its first page, and
  // drop older pages, whose posts were decided with the old settings.
  const [staleGeneration, setStaleGeneration] = useState(0);
  useEffect(() => {
    const onStale = () => {
      answered.current.clear();
      setState((current) => ({ ...current, pages: 0, cursor: null }));
      setStaleGeneration((generation) => generation + 1);
    };
    window.addEventListener(FEEDS_STALE_EVENT, onStale);
    return () => window.removeEventListener(FEEDS_STALE_EVENT, onStale);
  }, []);

  useEffect(() => {
    if (accountId === null) return;
    // A marking reads the thread again: the cleanup below drops the answer asked for before it.
    void staleGeneration;
    let cancelled = false;
    const ask = ++firstPageAsk.current;
    fetchThreadPage(uri)
      .then((page) => {
        if (cancelled || firstPageAsk.current !== ask) return;
        setState((current) => withFirstPage(current, page));
      })
      .catch((error: unknown) => {
        if (!cancelled && firstPageAsk.current === ask) setState((current) => threadError(current, error, "refresh"));
      });
    return () => {
      cancelled = true;
    };
  }, [uri, accountId, staleGeneration]);

  const loadMore = useCallback(() => {
    if (inFlight.current || !state.cursor) return;
    const cursor = state.cursor;
    inFlight.current = true;
    setState((current) => ({ ...current, loadingMore: true, moreError: undefined, moreErrorFrom: undefined }));
    fetchThreadPage(uri, cursor)
      .then((page) => {
        // An older answer goes under what it answers, which can be above what is read.
        keepPlace(listOf.current?.current ?? null, () => setState((current) => current.cursor !== cursor ? { ...current, loadingMore: false } : {
          ...current,
          replies: placeReplies(mergeReplies(current.replies, [...page.replies, ...page.parents]), current.replies),
          cursor: page.nextCursor,
          pages: current.pages + 1,
          loadingMore: false,
        }));
      })
      .catch((error: unknown) => setState((current) => threadError(current, error, "more")))
      .finally(() => {
        inFlight.current = false;
      });
  }, [uri, state.cursor]);

  const refresh = useCallback((done?: () => void) => {
    if (inFlight.current) {
      done?.();
      return;
    }
    inFlight.current = true;
    setState((current) => (current.status === "ready" ? { ...current, moreError: undefined, moreErrorFrom: undefined } : { ...current, status: "loading", error: undefined }));
    const ask = ++firstPageAsk.current;
    fetchThreadPage(uri)
      .then((page) => {
        if (firstPageAsk.current === ask) setState((current) => withFirstPage(current, page));
      })
      .catch((error: unknown) => {
        if (firstPageAsk.current === ask) setState((current) => threadError(current, error, "refresh"));
      })
      .finally(() => {
        inFlight.current = false;
        done?.();
      });
  }, [uri]);

  // The device's keyword filters (Memory only knows shared ones): a hide filter leaves the reply out.
  useKeywordFiltersVersion();
  const hidden = (reply: Reply) => dropsPost(reply, THREAD_CONTEXT);
  const replies = state.replies.filter((reply) => !hidden(reply));
  const list = useQuietTimeline({
    key: state.status === "ready" ? `${accountId}:${uri}` : null,
    rows: listed(replies),
    hides: hidden,
    load: async (cursor) => {
      const ask = firstPageAsk.current;
      const page = await fetchThreadPage(uri, cursor);
      if (!cursor && firstPageAsk.current === ask) setState((current) => (current.status === "ready" ? withLatest(current, page) : current));
      for (const parent of listed(page.parents)) answered.current.set(parent.id, parent);
      return { posts: listed(page.replies), nextCursor: page.nextCursor };
    },
    news: { threadUri: uri },
    // A newer answer brings the older reply it answers when that isn't listed yet, and goes in under it.
    arrange: (rows, newer) => {
      const known = new Set([...rows, ...newer].map((reply) => reply.id));
      const parents: ListedReply[] = [];
      for (const reply of newer) {
        for (let up = answered.current.get(reply.parentUri ?? ""); up && !known.has(up.id) && !hidden(up); up = answered.current.get(up.parentUri ?? "")) {
          known.add(up.id);
          parents.push(up);
        }
      }
      return placeReplies([...rows, ...newer.filter((reply) => !rows.some((row) => row.id === reply.id)), ...parents], rows, "before");
    },
    // The API asked the origin server for this thread: look again to show what came back.
    soonMs: state.refreshing ? ORIGIN_REFRESH_DELAY_MS : undefined,
    onInsert: (rows) => setState((current) => ({ ...current, replies: takeOver(listed(current.replies), rows) })),
  });
  useEffect(() => { listOf.current = list; }, [list]);

  return { state, replies, loadMore, refresh, list };
}

function LiveThread({ uri, accountId }: { uri: string; accountId: number }) {
  const thread = useLiveThread(uri, accountId);
  return (
    <Screen ownHeader onPullRefresh={thread.refresh} onReachEnd={thread.loadMore}>
      <CloseButton />
      <LiveThreadBody thread={thread} />
    </Screen>
  );
}

/** `onDeleted` as in ThreadBody. */
function LiveThreadBody({ thread, onDeleted }: { thread: ReturnType<typeof useLiveThread>; onDeleted?: () => void }) {
  const { state, replies, loadMore, refresh, list } = thread;
  const { root } = state;
  // As Memory does with the filters it knows: a hide filter leaves the post out opened directly, too.
  const rootFilter = root ? matchedKeywordFilter(root, THREAD_CONTEXT) : undefined;

  return (
    <>
      {root && rootFilter?.action === "drop" ? (
        <ThreadNotice
          title={t`Hidden by your keyword filter`}
          detail={t`This post matches “${rootFilter.word}”, which you set to hide.`}
          action={{ label: t`Keyword filters`, onClick: () => go("/settings/keyword-filters/") }}
        />
      ) : root ? (
        <ThreadBody
          // A warning that appears or changes on a fresh read starts the post over, collapsed again.
          key={`${root.id}:${root.cw ?? ""}:${root.sensitive ? 1 : 0}:${root.moderation?.action ?? ""}`}
          post={{ ...root, thread: replies, replies: Math.max(state.replyCount, replies.length) }}
          onDeleted={onDeleted}
          moreReplies={{
            list,
            hasMore: Boolean(state.cursor),
            loading: state.loadingMore || (state.status === "loading" && state.replies.length === 0),
            // A failed first page (the post itself shown from the feed's copy) offers Try again too.
            error: state.moreError ?? (state.status === "error" ? state.error ?? t`Can't load the replies.` : undefined),
            onLoadMore: state.status === "error" || (state.moreError && (state.moreErrorFrom !== "more" || !state.cursor)) ? () => refresh() : loadMore,
          }}
        />
      ) : state.status === "loading" ? (
        <p className="px-5 pt-20 text-center text-sm text-ink2"><Trans>Loading post…</Trans></p>
      ) : state.status === "signed-out" ? (
        <ThreadNotice title={t`You're signed out`} detail={t`Sign in again to read this thread.`} action={{ label: t`Sign in`, onClick: () => window.dispatchEvent(new Event("paper:sign-in")) }} />
      ) : state.status === "error" ? (
        <ThreadNotice title={t`Can't load this post`} detail={state.error ?? t`Something went wrong.`} action={{ label: t`Try again`, onClick: () => refresh() }} />
      ) : (
        <ThreadNotice
          title={t`This post isn't available`}
          detail={state.refreshing
            ? t`Memory is fetching it from its server. Check again in a moment.`
            : t`It may have been deleted, or it's hidden by your filters.`}
          action={state.refreshing ? { label: t`Check again`, onClick: () => refresh() } : undefined}
        />
      )}
    </>
  );
}

/** A post and its replies for a quick look, without the page around them. */
export function ThreadLook({ uri, sampleId, onClose }: { uri?: string; sampleId?: string; onClose: () => void }) {
  const accountId = useSignedInUserId();
  if (uri) return accountId !== null
    ? <LiveThreadLook key={`${accountId}:${uri}`} uri={uri} accountId={accountId} onClose={onClose} />
    : <SignedOut />;
  const post = posts.find((p) => p.id === sampleId);
  return post ? <ThreadBody post={post} /> : <p className="px-5 py-10 text-ink2"><Trans>That post could not be found.</Trans></p>;
}

function LiveThreadLook({ uri, accountId, onClose }: { uri: string; accountId: number; onClose: () => void }) {
  return <LiveThreadBody thread={useLiveThread(uri, accountId)} onDeleted={onClose} />;
}

function SignedOut() {
  return <ThreadNotice title={t`You're signed out`} detail={t`Sign in to read this thread.`} action={{ label: t`Sign in`, onClick: () => window.dispatchEvent(new Event("paper:sign-in")) }} />;
}

function CloseButton() {
  // If opened directly (nothing to go back to), return Home.
  return (
    <div className="app-main-pane-anchor pointer-events-none fixed inset-x-0 top-0 z-30 mx-auto h-0 max-w-[480px]">
      <button
        type="button"
        onClick={() => goBack("/")}
        aria-label={t`Close post`}
        className="pointer-events-auto absolute right-4 top-[calc(env(safe-area-inset-top)+14px)] grid h-[30px] w-[30px] place-items-center rounded-full bg-chip text-ink transition-opacity active:opacity-70"
      >
        <Icon name="x" size={14} />
      </button>
    </div>
  );
}

type ThreadPageProps = {
  f7route: Router.Route;
};

// Framework7 hands every routed page `f7route` (the address details) and
// `f7router` (to go back). They replace useParams and useNavigate.
// /thread/?uri=… opens a live post from the Memory API; /post/:id/ opens one of Paper's sample posts.
export default function ThreadPage({ f7route }: ThreadPageProps) {
  const accountId = useSignedInUserId();
  const uri = typeof f7route.query?.uri === "string" ? f7route.query.uri : "";

  if (uri) {
    return accountId !== null ? (
      <LiveThread key={`${accountId}:${uri}`} uri={uri} accountId={accountId} />
    ) : (
      <Screen ownHeader>
        <CloseButton />
        <SignedOut />
      </Screen>
    );
  }

  const post = posts.find((p) => p.id === f7route.params.id);

  return (
    <Screen ownHeader>
      <CloseButton />
      {post ? (
        <ThreadBody key={post.id} post={post} />
      ) : (
        <p className="px-5 py-10 text-ink2"><Trans>That post could not be found.</Trans></p>
      )}
    </Screen>
  );
}
