import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useContext, useRef, useState } from "react";
import Avatar from "./ui/Avatar";
import Emoji from "./ui/Emoji";
import Contained from "./Contained";
import Leaving from "./Leaving";
import PostMenu from "./PostMenu";
import SharedFeed from "./SharedFeed";
import { useEngagement } from "../lib/engagement";
import { KeepsPosts, leaves, useLeavingVersion } from "../lib/leaving";
import Icon from "./ui/Icon";
import LinkAuthors, { TalkRow } from "./LinkAuthors";
import { openPackLink } from "../lib/postLinks";
import LinkReaderSheet from "./LinkReaderSheet";
import ReplyElsewhere from "./ReplyElsewhere";
import RepostButton from "./ui/RepostButton";
import type { Post } from "../lib/api/types";
import { useSavedPost } from "../lib/savedPosts";
import { useSettingEnabled } from "../lib/settings";
import { go, openTag, postPage } from "../lib/nav";
import { getPlatform } from "../lib/platform";
import { usePostListStyle } from "../lib/postStyle";
import { lookData, postLook } from "../lib/quickLook";
import { wordsOf } from "../lib/replyContext";
import PostAbove from "./PostAbove";
import ReplyTo from "./ReplyTo";
import { personPath } from "../lib/api/accounts";
import type { KeywordFilter } from "../lib/keywordFilters";
import { coversPost, useKeywordFilter } from "../lib/useKeywordFilter";
import { KeywordFilterCover, KeywordFilterTag } from "./KeywordFilterCover";
import { blursAuthor } from "../lib/moderationView";
import { usePostWarnings } from "../lib/usePostWarnings";
import { HideAgain, LabelChip, LabelCover, LabelWhySheet } from "./ContentLabels";
import LinkEmbed from "./LinkEmbed";
import LinkPlayButton from "./LinkPlayButton";
import VideoPlayer, { AnimatedImage } from "./VideoPlayer";
import LinkPreviewImage from "./LinkPreviewImage";
import Picture from "./Picture";
import { useLinkPreview } from "../lib/api/linkPreview";
import { AltBadge, AltList, AltOverlay } from "./AltText";
import { mediaLanguage } from "../lib/translation/mediaLanguage";
import QuotedPost from "./QuotedPost";
import { soundsOnly } from "../lib/shownMedia";
import MediaSlides from "./MediaSlides";
import PostBody from "./PostBody";
import MediaCover, { AudioAttachment, CoverAgain, CoveredText } from "./MediaCover";

const REACTIONS = ["❤️", "🌊", "👏", "🤔", "🥹", "🔥", "🫡"];

// Action buttons (design: actBtn). Each action confirms itself in its own hue.
const ACT =
  "flex items-center gap-1.5 rounded-full border border-solid px-[9px] py-[5px] transition-colors duration-150";
const IDLE = "border-transparent bg-transparent text-ink2";
const ARMED_REACT =
  "border-[oklch(0.52_0.19_32)] bg-[color-mix(in_oklab,oklch(0.52_0.19_32)_9%,transparent)] text-[oklch(0.52_0.19_32)] dark:border-[oklch(0.63_0.19_32)] dark:bg-[color-mix(in_oklab,oklch(0.63_0.19_32)_9%,transparent)] dark:text-[oklch(0.63_0.19_32)]";
const ARMED_SAVE =
  "border-[oklch(0.50_0.15_250)] bg-[color-mix(in_oklab,oklch(0.50_0.15_250)_9%,transparent)] text-[oklch(0.50_0.15_250)] dark:border-[oklch(0.60_0.15_250)] dark:bg-[color-mix(in_oklab,oklch(0.60_0.15_250)_9%,transparent)] dark:text-[oklch(0.60_0.15_250)]";
const COUNT = "font-mono text-[11px] tabular-nums";

// Where the ALT badge sits depends on the media type (design: Post.dc.html)
const ALT_POS = {
  photo: "bottom-[10px] left-[11px]",
  gif: "right-[11px] top-[10px]",
  video: "bottom-[40px] left-[11px]",
  carousel: "bottom-[9px] left-[11px]",
} as const;

type Props = {
  post: Post;
  onOpen: () => void;
  keywordFilter?: KeywordFilter;
  filterContext?: string;
};

/** A post in a list. One that can't be drawn says so in its place, and the rest of the list stays. */
export default function PostCard(props: Props) {
  return (
    <Contained fallback={<p role="status" className="px-5 py-4 text-[13px] text-ink2"><Trans>This post couldn’t be shown.</Trans></p>}>
      <ListedCard {...props} />
    </Contained>
  );
}

function ListedCard(props: Props) {
  useLeavingVersion();
  const keeps = useContext(KeepsPosts) || props.filterContext === "Profiles";
  return (
    <Leaving left={leaves(props.post, keeps ? "kept" : "list")}>
      <Card {...props} />
    </Leaving>
  );
}

function Card({ post: given, onOpen, keywordFilter, filterContext = "Home feed" }: Props) {
  const card = useRef<HTMLElement>(null);
  const post = useLinkPreview(given, card, filterContext);
  const cards = usePostListStyle() === "cards";
  const android = getPlatform() === "android";
  // Media sits inset with rounded, square frames in both post styles (design: photoStyle).
  const mediaFrame = `relative mx-3 mt-[11px] aspect-square overflow-hidden ${android ? "rounded-[28px]" : "rounded-[24px]"}`;
  const activeKeywordFilter = useKeywordFilter(given, filterContext, keywordFilter);
  const keywordBlur = activeKeywordFilter?.action === "blur";
  const warnings = usePostWarnings(post, keywordBlur);
  const { view: labelView, covered, labelOpen, cwHidden, coverOn } = warnings;
  const [whyOpen, setWhyOpen] = useState(false);
  // Memory's noOverride without mediaLocked: nothing on the post opens (with mediaLocked only the media stays shut).
  const allLocked = labelView.locked;
  const altAlways = useSettingEnabled("alt-always", false);
  // With media, the author's warning is on the media's cover; without, it is a line with Show more.
  const cwOnCover = Boolean(post.cw) && warnings.kind !== null;
  const { saved, toggleSaved } = useSavedPost(post.id, post);
  const engagement = useEngagement(post);
  // A live post has likes; other reactions are on sample posts only until the networks' reactions are connected.
  const [reaction, setReaction] = useState<string | null>(null);
  const mine = post.live ? (engagement.liked ? "❤️" : null) : reaction;
  const setMine = (next: string | null) => (post.live ? engagement.toggleLike() : setReaction(next));
  const [picker, setPicker] = useState(false);
  const [altOpen, setAltOpen] = useState(false);
  const [shot, setShot] = useState(0);
  const [filterRevealed, setFilterRevealed] = useState(false);
  const keywordCovers = coversPost(activeKeywordFilter) && (!filterRevealed || allLocked);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);
  const readerLinks = useSettingEnabled("reader-links");
  const pressTimer = useRef<number | undefined>(undefined);
  const longPressed = useRef(false);

  const reactTotal = post.live
    ? engagement.likes
    : post.reactions.reduce((n, [, c]) => n + c, 0) + (mine ? 1 : 0);
  // Several files that aren't all pictures are shown by MediaSlides.
  const words = wordsOf(post);
  const images = post.slides ? [] : post.images ?? [];
  const first = images[0];
  const kind =
    post.kind === "gif" || post.kind === "video" || post.kind === "carousel"
      ? post.kind
      : "photo";

  const startPress = () => {
    longPressed.current = false;
    if (post.live) return;
    pressTimer.current = window.setTimeout(() => {
      longPressed.current = true;
      setPicker(true);
    }, 420);
  };
  const endPress = () => window.clearTimeout(pressTimer.current);

  // The description of what is on screen: the video's, or that of the picture swiped to.
  const videoIsMedia = Boolean(post.video) && (kind === "video" || kind === "gif");
  const alt = post.slides ? undefined : videoIsMedia ? post.video?.alt : images[kind === "carousel" ? shot : 0]?.alt ?? (post.live ? undefined : post.alt);
  const altNote = (
    <AltOverlay
      alt={alt}
      lang={mediaLanguage(post)}
      open={altOpen}
      onToggle={setAltOpen}
      badge={altAlways ? undefined : kind === "gif" && warnings.canCover ? "right-[52px] top-[15px]" : videoIsMedia && kind === "video" ? "left-[11px] top-[10px]" : ALT_POS[kind]}
    />
  );

  const coverAgain = warnings.canCover ? <CoverAgain onClick={() => { setAltOpen(false); warnings.cover(); }} /> : null;

  return (
    <article
      ref={card}
      data-look={lookData(postLook(post))}
      onClick={(e) => {
        // Taps on buttons and links do their own thing; anywhere else opens the thread
        if ((e.target as HTMLElement).closest("button, a")) return;
        onOpen();
      }}
      className={`relative flex cursor-pointer flex-col ${
        cards
          ? `mx-2.5 bg-[color-mix(in_oklab,var(--tint)_45%,var(--bg))] pt-1 shadow-[0_12px_30px_rgba(12,10,8,.22)] ${android ? "rounded-[32px]" : "rounded-[34px]"}`
          : "bg-surface"
      } ${activeKeywordFilter?.action === "dim" ? "opacity-50" : ""}`}
    >
      {post.repostBy && (
        <div className="-mb-1.5 flex min-w-0 items-center gap-1.5 pb-0 pl-16 pr-5 pt-3 text-ink2">
          <Icon name="repeat" size={13} className="shrink-0" />
          <Avatar
            name={post.repostBy.name}
            src={post.repostBy.avatar}
            size={18}
          />
          <span className="min-w-0 truncate text-[11.5px] font-semibold">
            <Trans><span className="text-ink2">
              {post.repostBy.you ? t`You` : post.repostBy.name}
            </span>{" "}
            reposted</Trans>
          </span>
        </div>
      )}

      {post.viaTag && (
        <div className="-mb-1.5 flex min-w-0 pl-16 pr-5 pt-3">
          <button type="button" aria-label={t`Open #${post.viaTag}. Shown because you follow this tag`} onClick={() => openTag(post.viaTag!)} className="flex min-h-6 min-w-0 items-center gap-[5px] rounded-full bg-chip pl-2 pr-2.5 text-[11.5px] font-semibold text-ink2">
            <Icon name="hash" size={12} className="shrink-0" />
            <span className="min-w-0 truncate">{post.viaTag}</span>
          </button>
        </div>
      )}

      {post.because && <p className="-mb-1.5 truncate px-5 pt-3 text-[12.5px] font-semibold text-follow"><Trans>Here because of {post.because}</Trans></p>}

      {post.live?.answered && <PostAbove answered={post.live.answered} context={filterContext} place="card" />}

      <div className="flex items-center gap-[10px] px-5 pt-[14px]">
        {post.author.id ? (
          <button type="button" aria-label={t`Open ${post.author.name}'s profile`} onClick={() => go(personPath(post.author.id!))} data-look={lookData({ kind: "person", id: post.author.id })} className={`shrink-0 overflow-hidden rounded-full ${blursAuthor(post) ? "[&>img]:blur-[6px]" : ""}`}>
            <Avatar name={post.author.name} src={post.author.avatar} size={34} />
          </button>
        ) : (
          <span className={`shrink-0 overflow-hidden rounded-full ${blursAuthor(post) ? "[&>img]:blur-[6px]" : ""}`}>
            <Avatar name={post.author.name} src={post.author.avatar} size={34} />
          </span>
        )}
        {/* The name, with the handle under it (design: handleLayout "stacked") */}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-px">
          <span className="flex min-w-0 max-w-full flex-[0_1_auto] items-baseline gap-[5px]">
            {post.author.id ? (
              <button type="button" onClick={() => go(personPath(post.author.id!))} data-look={lookData({ kind: "person", id: post.author.id })} className="min-w-0 flex-[0_1_auto] truncate text-left text-[13px] font-bold tracking-[-0.005em] text-ink">
                {post.author.name}
              </button>
            ) : (
              <span className="min-w-0 flex-[0_1_auto] truncate text-[13px] font-bold tracking-[-0.005em] text-ink">
                {post.author.name}
              </span>
            )}
            {post.author.verified && (
              <Icon
                name="verified"
                size={12}
                filled
                className="shrink-0 self-center text-accent-ico"
              />
            )}
          </span>
          <span className="max-w-full truncate font-mono text-[11px] font-normal tracking-[0.005em] text-accent-ico">
            {post.author.handle}
          </span>
        </div>
        <span className="shrink-0 self-start pt-[3px] font-mono text-[11px] tracking-[0.018em] tabular-nums text-ink2">
          {post.when}
        </span>
      </div>

      {!covered && post.live?.parentUri && !post.live.answered && <ReplyTo name={post.live.replyTo?.name} id={post.live.replyTo?.id} missing="another" className="pl-16 pr-5 pt-[5px]" />}

      {covered && labelView.cover && (
        <LabelCover view={labelView.cover} labels={post.labels} onShow={warnings.openLabel} onWhy={() => setWhyOpen(true)} />
      )}

      {!covered && (labelView.cover ? [labelView.cover.reason, ...labelView.chips] : labelView.chips).map((reason) => (
        <LabelChip key={`${reason.kind}:${reason.labeler ?? ""}:${reason.label ?? ""}`} reason={reason} labels={post.labels} onClick={() => setWhyOpen(true)} />
      ))}

      {!covered && !keywordCovers && post.cw && (!cwOnCover || (warnings.cwByDefault && !cwHidden)) && (
        <div className="flex flex-col gap-[9px] px-5 pt-[9px]">
          <span className="inline-flex items-center gap-[5px] self-start rounded-full border border-[rgba(162,87,31,.34)] bg-[rgba(162,87,31,.08)] px-[9px] py-1 font-mono text-[11px] uppercase tracking-[0.059em] text-[#a2571f] dark:border-[rgba(200,138,74,.42)] dark:bg-[rgba(200,138,74,.14)] dark:text-[#d9a468]">
            <Icon name="warning" size={11} />
            {post.cwKind === "spoiler" ? t`Spoiler` : t`Content warning`}
            {post.cwSubject ? ` · ${post.cwSubject}` : ""}
          </span>
          <div className="font-serif text-[16.5px] leading-[1.4] tracking-[-0.005em] text-ink text-pretty">
            {post.cw}
          </div>
          {!allLocked && !cwOnCover && <button
            type="button"
            onClick={warnings.toggleCw}
            className="cursor-pointer self-start rounded-lg border border-rule bg-transparent px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.036em] text-ink"
          >
            {cwHidden ? t`Show more` : t`Show less`}
          </button>}
        </div>
      )}

      {!covered && activeKeywordFilter?.action === "tag" && <KeywordFilterTag filter={activeKeywordFilter} className="mx-5 mt-2" />}

      {!covered && activeKeywordFilter && keywordCovers && <KeywordFilterCover filter={activeKeywordFilter} locked={allLocked} className="mx-5 mt-3" onShow={() => setFilterRevealed(true)} />}

      {!covered && (!cwHidden || cwOnCover) && !keywordCovers && (
        <>
          {cwHidden ? (
            <CoveredText
              text={words.text}
              onReveal={warnings.reveal}
              className="px-5 pt-[9px] font-[family-name:var(--postBody,var(--font-serif))] text-[length:var(--postBodySize,16.5px)] leading-[1.42] text-ink"
            />
          ) : words.html ? (
            // Sanitized by sanitizePostHtml (allow-listed tags, http(s) links only) before it reaches here.
            <PostBody
              translatable={Boolean(post.live)}
              brief={!post.cw}
              lang={post.live?.language}
              text={words.text}
              html={words.html}
              className="post-html px-5 pt-[9px] font-[family-name:var(--postBody,var(--font-serif))] text-[length:var(--postBodySize,16.5px)] leading-[1.42] tracking-[-0.005em] text-ink text-pretty"
            />
          ) : words.text && (
            <PostBody
              translatable={Boolean(post.live)}
              brief={!post.cw}
              lang={post.live?.language}
              text={words.text}
              links={words.textLinks}
              className="whitespace-pre-line px-5 pt-[9px] font-[family-name:var(--postBody,var(--font-serif))] text-[length:var(--postBodySize,16.5px)] leading-[1.42] tracking-[-0.005em] text-ink text-pretty"
            />
          )}

          {coverOn && <MediaCover item={post} labels={post.labels} warnings={warnings} keyword={activeKeywordFilter?.word} className={`mx-3 mt-[11px] ${android ? "rounded-[28px]" : "rounded-[24px]"}`} onWhy={() => setWhyOpen(true)} />}

          {post.linkCard && !(coverOn && (cwHidden || warnings.kind === "link")) && <div className="relative mx-5 mt-[11px] overflow-hidden rounded-[12px] border border-rule bg-chip/50 text-ink">
            <LinkPlayButton link={post.linkCard} by={post.author.name} page={postPage(post)} author={post.author.id} className="h-36 w-full" />
            <LinkEmbed link={post.linkCard} className="h-36 w-full" />
            <a href={post.linkCard.url} target="_blank" rel="noopener noreferrer" onClick={(event) => { if (openPackLink(event, post.linkCard?.url)) return; event.stopPropagation(); if (readerLinks) { event.preventDefault(); setReaderOpen(true); } }} data-look={lookData({ kind: "link", url: post.linkCard.url, card: post.linkCard })} className="block peer-data-[open]:[&_[data-preview]]:hidden">
              {post.linkCard.image && <LinkPreviewImage wide src={post.linkCard.image} className="h-36 w-full"/>}
              <div className="px-3.5 pt-3"><span className="font-mono text-[10px] uppercase tracking-[0.045em] text-ink2">{post.linkCard.domain}</span><h3 className="mt-1 line-clamp-3 font-serif text-[18px] font-semibold leading-[1.25]">{post.linkCard.title}</h3>
                {!post.linkCard.authors && !post.linkCard.authorName && post.linkCard.description && <p className="mt-1.5 line-clamp-3 text-[12px] leading-[1.4] text-ink2">{post.linkCard.description}</p>}
              </div>
            </a>
            <LinkAuthors link={post.linkCard} inset="px-3.5" />
            {!post.linkCard.own && <TalkRow url={post.linkCard.url} inset="px-3.5" />}
          </div>}

          {!coverOn && post.audio && !post.slides && <AudioAttachment audio={post.audio} from={{ name: post.author.name, avatar: blursAuthor(post) ? undefined : post.author.avatar, page: postPage(post), author: post.author.id }} className="mx-5 mt-[11px]" />}

          {post.audioEmbed && !coverOn && <div className={`mx-5 mt-[11px] overflow-hidden rounded-[14px] ${post.audioEmbed.source === "spotify" ? "bg-[#153b2a] text-white" : post.audioEmbed.source === "apple" ? "border border-rule bg-chip text-ink" : "border border-rule bg-surface text-ink"}`}>
            <div className="flex items-center gap-3 p-3.5"><div className={`grid h-[62px] w-[62px] shrink-0 place-items-center overflow-hidden rounded-[10px] ${post.audioEmbed.source === "apple" ? "bg-[linear-gradient(145deg,#b57153,#483d55)] text-white" : post.audioEmbed.source === "spotify" ? "bg-[linear-gradient(145deg,#527568,#273d36)] text-white" : "bg-chip text-ink2"}`}><Icon name="music-note" size={25}/></div><div className="min-w-0 flex-1"><span className="font-mono text-[9px] uppercase tracking-wider opacity-65">{post.audioEmbed.source === "apple" ? "Apple Music" : post.audioEmbed.source === "spotify" ? t`Spotify · Preview` : t`Audio`}</span><h3 className="mt-0.5 truncate font-serif text-[18px] font-semibold leading-tight">{post.audioEmbed.title}</h3><p className="truncate text-[12px] opacity-75">{post.audioEmbed.artist} · {post.audioEmbed.album}</p><span className="mt-1 block font-mono text-[10px] opacity-60">{post.audioEmbed.duration}</span></div><button type="button" aria-label={audioPlaying ? t`Pause audio preview` : t`Play audio preview`} aria-pressed={audioPlaying} onClick={() => setAudioPlaying((playing) => !playing)} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${post.audioEmbed.source === "apple" ? "bg-[#fa2d48] text-white" : post.audioEmbed.source === "spotify" ? "bg-[#1ed760] text-[#10251b]" : "bg-ink text-bg"}`}><Icon name={audioPlaying ? "pause" : "play"} size={19} filled/></button></div>
            <div className={`mx-3.5 mb-3 h-1 overflow-hidden rounded-full ${post.audioEmbed.source === "spotify" ? "bg-white/20" : "bg-rule"}`}><span className={`block h-full rounded-full transition-[width] ${audioPlaying ? "w-1/3" : "w-0"} ${post.audioEmbed.source === "spotify" ? "bg-[#1ed760]" : post.audioEmbed.source === "apple" ? "bg-[#fa2d48]" : "bg-accent"}`}/></div>
          </div>}

          {!coverOn && post.slides && (
            <MediaSlides slides={post.slides} lang={mediaLanguage(post)} from={{ name: post.author.name, handle: post.author.handle, avatar: blursAuthor(post) ? undefined : post.author.avatar, page: postPage(post), author: post.author.id }} className={`${soundsOnly(post.slides) ? mediaFrame.replace("aspect-square", "") : mediaFrame} bg-chip`} showAlt={!altAlways} corner={warnings.canCover}>{coverAgain}</MediaSlides>
          )}
          {!coverOn && post.slides && altAlways && <AltList lang={mediaLanguage(post)} slides={post.slides} className="px-5 pt-[9px]" />}

          {!coverOn && first && kind === "photo" && (
            <div
              className={`${mediaFrame} bg-chip`}
            >
              <Picture
                src={first.src}
                alt={post.alt ?? ""}
                loading="lazy"
                className="h-full w-full object-cover"
              />
              {altNote}
              {coverAgain}
            </div>
          )}

          {!coverOn && first && kind === "gif" && !post.video && (
            <div
              className={`${mediaFrame} bg-[#5d6a62]`}
            >
              {post.live ? <AnimatedImage src={first.src} still={first.still} alt={first.alt ?? ""} className="h-full w-full object-cover" /> : <img
                src={first.src}
                alt={post.alt ?? ""}
                loading="lazy"
                className="h-full w-full object-cover"
              />}
              <span className="pointer-events-none absolute bottom-[10px] left-[11px] flex items-center gap-1.5 rounded-[5px] bg-[rgba(12,11,9,.74)] px-2 py-[3px] font-mono text-[11px] tracking-[0.059em] text-[#fffefb]">
                GIF
              </span>
              {post.gifLabel && (
                <span className="pointer-events-none absolute bottom-[10px] right-[11px] font-mono text-[11px] uppercase tracking-[0.036em] text-white/70">
                  {post.gifLabel}
                </span>
              )}
              <span className="pointer-events-none absolute left-[11px] top-[10px] font-mono text-[11px] uppercase tracking-[0.045em] text-white/55">
                <Trans>loops</Trans>
              </span>
              {altNote}
              {coverAgain}
            </div>
          )}

          {!coverOn && first && kind === "video" && !post.video && (
            <div
              className={`${mediaFrame} flex items-center justify-center bg-[#4c5560]`}
            >
              <img
                src={first.src}
                alt={post.alt ?? ""}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <span className="relative flex h-14 w-14 items-center justify-center rounded-full border border-white/30 bg-[rgba(12,11,9,.52)] text-[#fffefb] backdrop-blur-[4px]">
                <Icon name="play_arrow" size={22} filled className="ml-0.5" />
              </span>
              {post.duration && (
                <span className="absolute bottom-[14px] right-[11px] rounded-[4px] bg-[rgba(12,11,9,.72)] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[#fffefb]">
                  {post.duration}
                </span>
              )}
              <span className="absolute inset-x-0 bottom-0 h-[3px] bg-white/[.18]" />
              {altNote}
              {coverAgain}
            </div>
          )}

          {!coverOn && images.length > 0 && kind === "carousel" && (
            <div className={mediaFrame}>
              <div
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const next = Math.round(el.scrollLeft / el.clientWidth);
                  if (next === shot) return;
                  setShot(next);
                  setAltOpen(false);
                }}
                className="flex h-full snap-x snap-mandatory gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {images.map((img, index) => img.gif ? (
                  <span key={`${img.src}:${index}`} className="relative block h-full w-full flex-none snap-start">
                    <AnimatedImage src={img.src} still={img.still} alt={img.alt ?? ""} className="h-full w-full object-cover" />
                  </span>
                ) : (
                  <Picture
                    key={`${img.src}:${index}`}
                    src={img.src}
                    alt={img.alt ?? (post.live ? "" : post.alt ?? "")}
                    loading="lazy"
                    className="h-full w-full flex-none snap-start object-cover"
                  />
                ))}
              </div>
              <span className={`absolute rounded-full ${warnings.canCover ? "right-[52px] top-[15px]" : "right-[11px] top-[9px]"} bg-[rgba(12,11,9,.7)] px-2 py-[3px] font-mono text-[11px] tracking-[0.027em] tabular-nums text-[#fffefb]`}>
                {shot + 1} / {images.length}
              </span>
              <div className="absolute inset-x-0 bottom-[9px] flex justify-center gap-[5px]">
                {images.map((img, i) => (
                  <span
                    key={img.src}
                    className={`h-[5px] rounded-full transition-[width] duration-200 ${
                      i === shot
                        ? "w-[15px] bg-[#fffefb]"
                        : "w-[5px] bg-white/50"
                    }`}
                  />
                ))}
              </div>
              {altNote}
              {coverAgain}
            </div>
          )}

          {!coverOn && post.video && !post.slides && (
            <div className={mediaFrame}>
              <VideoPlayer key={post.video.src} video={post.video} from={{ title: t`Video by ${post.author.name}`, by: post.author.handle, page: postPage(post), author: post.author.id }} />
              {post.video.loop && <span className="pointer-events-none absolute bottom-[10px] left-[11px] rounded-[5px] bg-[rgba(12,11,9,.74)] px-2 py-[3px] font-mono text-[11px] tracking-[0.059em] text-[#fffefb]">GIF</span>}
              {videoIsMedia ? <>{altNote}{coverAgain}</> : !altAlways && <AltBadge lang={mediaLanguage(post)} alt={post.video.alt} badge="left-[11px] top-[10px]" />}
            </div>
          )}

          {!coverOn && alt && altAlways && (
            <div className="flex items-start gap-2 px-5 pt-[9px]">
              <button
                type="button"
                aria-label={t`Show image description on the photo`}
                onClick={() => setAltOpen(true)}
                className="mt-[3px] flex-none cursor-pointer rounded-[3px] border border-rule bg-transparent px-[5px] py-0.5 font-mono text-[11px] tracking-[0.059em] text-ink2"
              >
                ALT
              </button>
              <span className="flex-1 font-serif text-[13.5px] italic leading-[1.44] text-ink2 text-pretty">
                {alt}
              </span>
            </div>
          )}

          {!coverOn && altAlways && !videoIsMedia && <AltList lang={mediaLanguage(post)} video={post.video} className="px-5 pt-[9px]" />}

          {!cwHidden && post.quoted && <QuotedPost quoted={post.quoted} context={filterContext} className="mx-5 mt-[11px]" />}
          {!cwHidden && post.sharedFeedUri && <SharedFeed uri={post.sharedFeedUri} className="mx-5 mt-[11px] w-[calc(100%-40px)]" />}
        </>
      )}

      {labelOpen && <HideAgain label={t`Hide post again`} onClick={warnings.closeLabel} />}

      {!covered && !keywordCovers && (cwOnCover || !post.cw ? (warnings.canCover && !first && !post.video) || warnings.onlyWordsOpen : !cwHidden) && (
        <HideAgain label={t`Hide post again`} onClick={cwOnCover || !post.cw ? warnings.cover : warnings.toggleCw} />
      )}

      <div className="flex flex-col gap-2.5 px-5 pb-[13px] pt-3">
        <div className="-ml-[9px] flex items-center gap-[9px] text-ink2">
          {post.live?.elsewhere ? <ReplyElsewhere url={post.live.elsewhere} size={17} className="px-[9px]"/> : <>
          <button
            type="button"
            aria-label={t`Reply`}
            onClick={() =>
              go(`/compose/?replyTo=${encodeURIComponent(post.id)}`)
            }
            className={`${ACT} ${IDLE}`}
          >
            <Icon name="chat-teardrop-text" size={17} />
            <span className={COUNT}>{post.replies}</span>
          </button>

          <RepostButton
            size={17}
            count={post.live ? engagement.reposts : undefined}
            reposted={engagement.reposted}
            onRepost={engagement.toggleRepost}
            countClassName={COUNT}
            onQuote={() =>
              go(`/compose/?quoteTo=${encodeURIComponent(post.id)}`)
            }
            className={`${ACT} ${IDLE}`}
          />

          <button
            type="button"
            aria-label={post.live ? t`Like` : t`Like. Hold for reactions`}
            aria-pressed={mine !== null}
            title={post.live ? (mine ? t`Unlike` : t`Like`) : t`Tap to like, hold for reactions`}
            onPointerDown={startPress}
            onPointerUp={endPress}
            onPointerLeave={endPress}
            onContextMenu={(e) => {
              e.preventDefault();
              if (!post.live) setPicker(true);
            }}
            onClick={() => {
              if (longPressed.current) {
                longPressed.current = false;
                return;
              }
              setMine(mine ? null : "❤️");
            }}
            className={`${ACT} select-none touch-manipulation ${mine ? ARMED_REACT : IDLE}`}
          >
            {mine ? (
              <Emoji
                char={mine}
                className="inline-block w-[17px] text-center text-[16px] leading-none"
              />
            ) : (
              <Icon name="hand-heart" size={17} />
            )}
            <span className={COUNT}>{reactTotal}</span>
          </button>

          </>}

          <button
            type="button"
            aria-label={t`Bookmark`}
            onClick={toggleSaved}
            className={`${ACT} ${saved ? ARMED_SAVE : IDLE}`}
          >
            <Icon name="bookmark-simple" size={17} filled={saved} />
          </button>

          <PostMenu post={post} quickLook size={19} className={`${ACT} ${IDLE} ml-auto !px-1`} />
        </div>
      </div>

      {picker && (
        <>
          <div
            onClick={(e) => {
              e.stopPropagation();
              setPicker(false);
            }}
            className="absolute inset-0 z-[8]"
          />
          <div className="absolute bottom-12 left-3.5 z-[9] flex items-center gap-0.5 rounded-full border border-rule bg-surface px-2 py-[5px] shadow-[0_8px_26px_rgba(20,16,10,.22),0_1px_3px_rgba(0,0,0,.14)]">
            {REACTIONS.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => {
                  setPicker(false);
                  setMine(e);
                }}
                className={`h-[30px] w-[30px] cursor-pointer rounded-full border-0 p-0 text-[19px] leading-none ${
                  mine === e ? "bg-chip" : "bg-transparent"
                }`}
              >
                <Emoji
                  char={e}
                  className="inline-block h-[30px] w-[30px] leading-[30px]"
                />
              </button>
            ))}
            <span className="h-[22px] w-px flex-none bg-rule" />
            <button
              type="button"
              onClick={() => setPicker(false)}
              className="cursor-pointer border-0 bg-transparent px-1 font-mono text-[11px] tracking-[0.036em] text-ink2"
            >
              <Trans>MORE</Trans>
            </button>
          </div>
        </>
      )}
      {readerOpen && post.linkCard && <LinkReaderSheet link={post.linkCard} onClose={() => setReaderOpen(false)} />}
      {whyOpen && <LabelWhySheet reasons={labelView.labels} labels={post.labels} unavailable={labelView.labelsUnavailable} onClose={() => setWhyOpen(false)} />}
    </article>
  );
}
