import { useEffect, useRef, useState } from "react";
import Avatar from "./ui/Avatar";
import Emoji from "./ui/Emoji";
import Icon from "./ui/Icon";
import LinkReaderSheet from "./LinkReaderSheet";
import RepostButton from "./ui/RepostButton";
import type { Post } from "../lib/api/types";
import { useSavedPost } from "../lib/savedPosts";
import { useSettingEnabled } from "../lib/settings";
import { go } from "../lib/nav";
import { getPlatform } from "../lib/platform";
import { usePostListStyle } from "../lib/postStyle";
import { personPath } from "../lib/api/accounts";
import { matchedKeywordFilter, type KeywordFilter } from "../lib/keywordFilters";
import { blursAuthor, moderationView, revealState } from "../lib/moderationView";
import { HideAgain, HideMediaAgain, LabelChip, LabelCover, LabelMediaVeil, LabelWhySheet, SpoilerBody } from "./ContentLabels";
import { useWarningDisplay } from "../lib/contentLabelHooks";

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

export default function PostCard({
  post,
  onOpen,
  keywordFilter,
  filterContext = "Home feed",
}: {
  post: Post;
  onOpen: () => void;
  keywordFilter?: KeywordFilter;
  filterContext?: string;
}) {
  const cards = usePostListStyle() === "cards";
  const android = getPlatform() === "android";
  // Media sits inset with rounded, square frames in both post styles (design: photoStyle).
  const mediaFrame = `relative mx-3 mt-[11px] aspect-square overflow-hidden ${android ? "rounded-[28px]" : "rounded-[24px]"}`;
  const [storedKeywordFilter, setStoredKeywordFilter] = useState(() => matchedKeywordFilter(post, filterContext));
  useEffect(() => {
    const refresh = () => setStoredKeywordFilter(matchedKeywordFilter(post, filterContext));
    window.addEventListener("paper-keyword-filters-change", refresh);
    return () => window.removeEventListener("paper-keyword-filters-change", refresh);
  }, [post, filterContext]);
  const labelView = moderationView(post);
  // Memory's warn or blur keyword filter, where Paper's own matcher hasn't matched one (its filters not read yet).
  const serverKeywordFilter: KeywordFilter | undefined = labelView.keyword
    ? { id: "memory", word: labelView.keyword.title ?? "Keyword filter", group: "", action: labelView.keyword.action, reach: 0, scope: "Text and tags", expires: "Never", paused: false, whole: true, contexts: [filterContext] }
    : undefined;
  const activeKeywordFilter = keywordFilter ?? storedKeywordFilter ?? serverKeywordFilter;
  const { expandWarnings, veilSensitive, revealSpoilers } = useWarningDisplay(post);
  const revealSensitiveMedia = !veilSensitive;
  // A label cover (Show post / Why?), and a label that blurs the media: each opened here only.
  const [labelShown, setLabelShown] = useState(false);
  const [labelMediaShown, setLabelMediaShown] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);
  // Memory's noOverride without mediaLocked: nothing on the post opens (with mediaLocked only the media stays shut).
  const allLocked = labelView.locked;
  const altAlways = useSettingEnabled("alt-always", false);
  const [revealed, setRevealed] = useState(
    !post.cw ||
      expandWarnings ||
      (post.cwKind === "spoiler" && revealSpoilers),
  );
  const [mediaTapped, setMediaShown] = useState(
    !post.sensitive || revealSensitiveMedia,
  );
  // What is open now: an earlier tap never outlasts a lock a refresh brings.
  const { labelOpen, covered, labelMedia, mediaOpen: mediaShown } = revealState(labelView, { label: labelShown, labelMedia: labelMediaShown, media: mediaTapped }, veilSensitive);
  const { saved, toggleSaved } = useSavedPost(post.id, post);
  // A live post the viewer already liked starts liked; its count already includes that like.
  const likedByYou = post.live?.likedByYou === true;
  const [mine, setMine] = useState<string | null>(likedByYou ? "❤️" : null);
  const [picker, setPicker] = useState(false);
  const [altOpen, setAltOpen] = useState(false);
  const [shot, setShot] = useState(0);
  const [filterRevealed, setFilterRevealed] = useState(false);
  const keywordOpen = filterRevealed && !allLocked;
  const cwOpen = revealed && !(allLocked && post.cw);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);
  const readerLinks = useSettingEnabled("reader-links");
  const pressTimer = useRef<number | undefined>(undefined);
  const longPressed = useRef(false);

  const reactTotal =
    post.reactions.reduce((n, [, c]) => n + c, 0) - (likedByYou ? 1 : 0) + (mine ? 1 : 0);
  const images = post.images ?? [];
  const first = images[0];
  // Reveal straight away when the matching setting is switched on
  const autoReveal = Boolean(post.cw) && (expandWarnings || (post.cwKind === "spoiler" && revealSpoilers));
  const [lastAutoReveal, setLastAutoReveal] = useState(autoReveal);
  if (autoReveal !== lastAutoReveal) {
    setLastAutoReveal(autoReveal);
    if (autoReveal) setRevealed(true);
  }
  const autoShowMedia = Boolean(post.sensitive) && revealSensitiveMedia;
  const [lastAutoShowMedia, setLastAutoShowMedia] = useState(autoShowMedia);
  if (autoShowMedia !== lastAutoShowMedia) {
    setLastAutoShowMedia(autoShowMedia);
    if (autoShowMedia) setMediaShown(true);
  }
  const kind =
    post.kind === "gif" || post.kind === "video" || post.kind === "carousel"
      ? post.kind
      : "photo";

  const startPress = () => {
    longPressed.current = false;
    pressTimer.current = window.setTimeout(() => {
      longPressed.current = true;
      setPicker(true);
    }, 420);
  };
  const endPress = () => window.clearTimeout(pressTimer.current);

  const altBadge =
    mediaShown && !labelMedia && post.alt && !altAlways ? (
      <button
        type="button"
        aria-label="Image description"
        onClick={() => setAltOpen(true)}
        className={`absolute z-[3] cursor-pointer rounded-[5px] border border-white/[.28] bg-[rgba(12,11,9,.66)] px-[7px] py-[3px] font-mono text-[11px] font-semibold tracking-[0.059em] text-[#fffefb] ${ALT_POS[kind]}`}
      >
        ALT
      </button>
    ) : null;

  const altOverlay =
    mediaShown && !labelMedia && altOpen && post.alt ? (
      <button
        type="button"
        aria-label="Close image description"
        onClick={() => setAltOpen(false)}
        className="absolute inset-x-0 bottom-0 z-[6] flex max-h-[58%] w-full cursor-pointer flex-col gap-[7px] overflow-y-auto bg-[linear-gradient(0deg,rgba(12,11,9,.9)_0%,rgba(12,11,9,.78)_74%,rgba(12,11,9,0)_100%)] px-[15px] pb-3 pt-4 text-left backdrop-blur-[3px]"
      >
        <span className="flex items-center justify-between text-[rgba(255,254,251,.72)]">
          <span className="font-mono text-[11px] uppercase tracking-[0.059em]">
            Image description
          </span>
          <Icon name="x" size={14} />
        </span>
        <span className="font-serif text-[14px] leading-[1.45] text-[#fffefb] text-pretty">
          {post.alt}
        </span>
        <span className="font-mono text-[11px] uppercase tracking-[0.054em] text-[rgba(255,254,251,.5)]">
          tap to close
        </span>
      </button>
    ) : null;

  const labelVeil = labelView.media ? (
    labelMedia ? (
      <LabelMediaVeil view={labelMedia} labels={post.labels} onReveal={() => setLabelMediaShown(true)} />
    ) : (
      <HideMediaAgain onClick={() => setLabelMediaShown(false)} />
    )
  ) : null;

  const veil = labelMedia ? labelVeil : !mediaShown ? (
    <button
      type="button"
      onClick={() => { if (!labelView.mediaLocked) setMediaShown(true); }}
      className="absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-2 border-0 bg-[rgba(12,11,9,.22)] p-0 backdrop-blur-[20px] backdrop-saturate-[.75]"
    >
      <span className="flex items-center gap-[7px] rounded-full border border-white/[.22] bg-[rgba(12,11,9,.66)] px-[14px] py-2 text-[12.5px] font-semibold text-[#fffefb]">
        <Icon name="eye-slash" size={14} />
        Sensitive{post.sensitiveReason ? `: ${post.sensitiveReason}` : ""}
      </span>
      <span className="font-mono text-[11px] uppercase tracking-[0.054em] text-white/80">
        tap to reveal
      </span>
    </button>
  ) : post.sensitive && !revealSensitiveMedia ? (
    <HideMediaAgain onClick={() => setMediaShown(false)} />
  ) : labelVeil;

  return (
    <article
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
            <span className="text-ink2">
              {post.repostBy.you ? "You" : post.repostBy.name}
            </span>{" "}
            reposted
          </span>
        </div>
      )}

      <div className="flex items-center gap-[10px] px-5 pt-[14px]">
        {post.author.id ? (
          <button type="button" aria-label={`Open ${post.author.name}'s profile`} onClick={() => go(personPath(post.author.id!))} className={`shrink-0 overflow-hidden rounded-full ${blursAuthor(post) ? "[&>img]:blur-[6px]" : ""}`}>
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
              <button type="button" onClick={() => go(personPath(post.author.id!))} className="min-w-0 flex-[0_1_auto] truncate text-left text-[13px] font-bold tracking-[-0.005em] text-ink">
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

      {covered && labelView.cover && (
        <LabelCover view={labelView.cover} labels={post.labels} onShow={() => setLabelShown(true)} onWhy={() => setWhyOpen(true)} />
      )}

      {!covered && (labelView.cover ? [labelView.cover.reason, ...labelView.chips] : labelView.chips).map((reason) => (
        <LabelChip key={`${reason.kind}:${reason.labeler ?? ""}:${reason.label ?? ""}`} reason={reason} labels={post.labels} onClick={() => setWhyOpen(true)} />
      ))}

      {!covered && post.cw && (
        <div className="flex flex-col gap-[9px] px-5 pt-[9px]">
          <span className="inline-flex items-center gap-[5px] self-start rounded-full border border-[rgba(162,87,31,.34)] bg-[rgba(162,87,31,.08)] px-[9px] py-1 font-mono text-[11px] uppercase tracking-[0.059em] text-[#a2571f] dark:border-[rgba(200,138,74,.42)] dark:bg-[rgba(200,138,74,.14)] dark:text-[#d9a468]">
            <Icon name="warning" size={11} />
            {post.cwKind === "spoiler" ? "Spoiler" : "Content warning"}
            {post.cwSubject ? ` · ${post.cwSubject}` : ""}
          </span>
          <div className="font-serif text-[16.5px] leading-[1.4] tracking-[-0.005em] text-ink text-pretty">
            {post.cw}
          </div>
          {!allLocked && <button
            type="button"
            onClick={() => setRevealed(!revealed)}
            className="cursor-pointer self-start rounded-lg border border-rule bg-transparent px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.036em] text-ink"
          >
            {revealed ? "Show less" : "Show more"}
          </button>}
        </div>
      )}

      {!covered && activeKeywordFilter?.action === "tag" && <span className="mx-5 mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-chip px-2.5 py-1 font-mono text-[9px] uppercase tracking-wide text-ink2"><Icon name="tag" size={11}/>{activeKeywordFilter.group || "Keyword filter"}</span>}

      {!covered && activeKeywordFilter?.action === "warn" && !keywordOpen ? <button type="button" disabled={allLocked} onClick={() => setFilterRevealed(true)} className="mx-5 mt-3 flex min-h-[58px] items-center gap-3 rounded-xl border border-rule bg-chip px-3 text-left"><Icon name="eye-slash" size={17} className="text-ink2"/><span className="min-w-0 flex-1"><span className="block text-[12px] font-semibold">Hidden by your keyword filter</span><span className="mt-0.5 block truncate text-[11px] text-ink2">{activeKeywordFilter.word}{allLocked ? "" : " · Tap to show this post"}</span></span><Icon name="caret-right" size={14}/></button> : null}

      {!covered && cwOpen && (activeKeywordFilter?.action !== "warn" || keywordOpen) && (
        <>
          {post.live?.html ? (
            // Sanitized by sanitizePostHtml (allow-listed tags, http(s) links only) before it reaches here.
            <SpoilerBody
              text={post.text}
              html={post.live.html}
              className="post-html px-5 pt-[9px] font-[family-name:var(--postBody,var(--font-serif))] text-[length:var(--postBodySize,16.5px)] leading-[1.42] tracking-[-0.005em] text-ink text-pretty"
            />
          ) : post.text && (
            <SpoilerBody
              text={post.text}
              className="whitespace-pre-line px-5 pt-[9px] font-[family-name:var(--postBody,var(--font-serif))] text-[length:var(--postBodySize,16.5px)] leading-[1.42] tracking-[-0.005em] text-ink text-pretty"
            />
          )}

          {post.linkCard && <div className="mx-5 mt-[11px] overflow-hidden rounded-[12px] border border-rule bg-chip/50 text-ink">
            <a href={post.linkCard.url} target="_blank" rel="noopener noreferrer" onClick={(event) => { event.stopPropagation(); if (readerLinks) { event.preventDefault(); setReaderOpen(true); } }} className="block">
              {post.linkCard.image && <img src={post.linkCard.image} alt="" className="h-36 w-full object-cover" loading="lazy"/>}
              <div className="px-3.5 pt-3"><span className="font-mono text-[10px] uppercase tracking-[0.045em] text-ink2">{post.linkCard.domain}</span><h3 className="mt-1 font-serif text-[18px] font-semibold leading-[1.25]">{post.linkCard.title}</h3>
                {!post.linkCard.authorName && post.linkCard.description && <p className="mt-1.5 text-[12px] leading-[1.4] text-ink2">{post.linkCard.description}</p>}
              </div>
            </a>
            {post.linkCard.authorName ? <div className="px-3.5 pb-3 pt-2">{post.linkCard.authorHandle && post.linkCard.authorConfirmed ? <button type="button" onClick={(event) => { event.stopPropagation(); go("/activity/profile/"); }} className="flex max-w-full flex-col items-start gap-0.5 text-left"><span className="flex max-w-full items-center gap-[5px]"><span className="truncate text-[12.5px] font-bold">{post.linkCard.authorName}</span><span className="flex-none rounded-full border border-accent bg-chip px-1.5 py-px font-mono text-[10px] uppercase leading-[1.2] tracking-[0.08em] text-ink2">Author</span></span><span className="max-w-full truncate font-mono text-[11px] text-ink2">{post.linkCard.authorHandle}</span></button> : <span className="text-[12px] text-ink2">By {post.linkCard.authorName}</span>}{post.linkCard.addedBy && <span className="ml-2 font-mono text-[10px] text-ink2">Added by {post.linkCard.addedBy}</span>}</div> : <div className="h-3"/>}
          </div>}

          {post.audioEmbed && <div className={`mx-5 mt-[11px] overflow-hidden rounded-[14px] ${post.audioEmbed.source === "spotify" ? "bg-[#153b2a] text-white" : post.audioEmbed.source === "apple" ? "border border-rule bg-chip text-ink" : "border border-rule bg-surface text-ink"}`}>
            <div className="flex items-center gap-3 p-3.5"><div className={`grid h-[62px] w-[62px] shrink-0 place-items-center overflow-hidden rounded-[10px] ${post.audioEmbed.source === "apple" ? "bg-[linear-gradient(145deg,#b57153,#483d55)] text-white" : post.audioEmbed.source === "spotify" ? "bg-[linear-gradient(145deg,#527568,#273d36)] text-white" : "bg-chip text-ink2"}`}><Icon name="music-note" size={25}/></div><div className="min-w-0 flex-1"><span className="font-mono text-[9px] uppercase tracking-wider opacity-65">{post.audioEmbed.source === "apple" ? "Apple Music" : post.audioEmbed.source === "spotify" ? "Spotify · Preview" : "Audio"}</span><h3 className="mt-0.5 truncate font-serif text-[18px] font-semibold leading-tight">{post.audioEmbed.title}</h3><p className="truncate text-[12px] opacity-75">{post.audioEmbed.artist} · {post.audioEmbed.album}</p><span className="mt-1 block font-mono text-[10px] opacity-60">{post.audioEmbed.duration}</span></div><button type="button" aria-label={audioPlaying ? "Pause audio preview" : "Play audio preview"} aria-pressed={audioPlaying} onClick={() => setAudioPlaying((playing) => !playing)} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${post.audioEmbed.source === "apple" ? "bg-[#fa2d48] text-white" : post.audioEmbed.source === "spotify" ? "bg-[#1ed760] text-[#10251b]" : "bg-ink text-bg"}`}><Icon name={audioPlaying ? "pause" : "play"} size={19} filled/></button></div>
            <div className={`mx-3.5 mb-3 h-1 overflow-hidden rounded-full ${post.audioEmbed.source === "spotify" ? "bg-white/20" : "bg-rule"}`}><span className={`block h-full rounded-full transition-[width] ${audioPlaying ? "w-1/3" : "w-0"} ${post.audioEmbed.source === "spotify" ? "bg-[#1ed760]" : post.audioEmbed.source === "apple" ? "bg-[#fa2d48]" : "bg-accent"}`}/></div>
          </div>}

          {first && kind === "photo" && (
            <div
              className={`${mediaFrame} bg-chip`}
            >
              <img
                src={first.src}
                alt={post.alt ?? ""}
                loading="lazy"
              className={`h-full w-full object-cover ${activeKeywordFilter?.action === "blur" && !keywordOpen ? "blur-[10px]" : ""}`}
              />
              {altBadge}
              {altOverlay}
              {veil}
              {activeKeywordFilter?.action === "blur" && !keywordOpen && !allLocked && <button type="button" onClick={() => setFilterRevealed(true)} className="absolute inset-0 grid place-items-center bg-black/15 font-mono text-[10px] uppercase tracking-wide text-white">Media blurred by filter · tap to reveal</button>}
            </div>
          )}

          {first && kind === "gif" && (
            <div
              className={`${mediaFrame} bg-[#5d6a62]`}
            >
              <img
                src={first.src}
                alt={post.alt ?? ""}
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <span className="absolute bottom-[10px] left-[11px] flex items-center gap-1.5 rounded-[5px] bg-[rgba(12,11,9,.74)] px-2 py-[3px] font-mono text-[11px] tracking-[0.059em] text-[#fffefb]">
                GIF
              </span>
              {post.gifLabel && (
                <span className="absolute bottom-[10px] right-[11px] font-mono text-[11px] uppercase tracking-[0.036em] text-white/70">
                  {post.gifLabel}
                </span>
              )}
              <span className="absolute left-[11px] top-[10px] font-mono text-[11px] uppercase tracking-[0.045em] text-white/55">
                loops
              </span>
              {altBadge}
              {altOverlay}
              {veil}
            </div>
          )}

          {first && kind === "video" && (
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
              {altBadge}
              {altOverlay}
              {veil}
            </div>
          )}

          {images.length > 0 && kind === "carousel" && (
            <div className={mediaFrame}>
              <div
                onScroll={(e) => {
                  const el = e.currentTarget;
                  setShot(Math.round(el.scrollLeft / el.clientWidth));
                }}
                className="flex h-full snap-x snap-mandatory gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {images.map((img) => (
                  <img
                    key={img.src}
                    src={img.src}
                    alt={post.alt ?? ""}
                    loading="lazy"
                    className="h-full w-full flex-none snap-start object-cover"
                  />
                ))}
              </div>
              <span className="absolute right-[11px] top-[9px] rounded-full bg-[rgba(12,11,9,.7)] px-2 py-[3px] font-mono text-[11px] tracking-[0.027em] tabular-nums text-[#fffefb]">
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
              {altBadge}
              {altOverlay}
              {veil}
            </div>
          )}

          {post.alt && altAlways && (
            <div className="flex items-start gap-2 px-5 pt-[9px]">
              <button
                type="button"
                aria-label="Show image description on the photo"
                onClick={() => setAltOpen(true)}
                className="mt-[3px] flex-none cursor-pointer rounded-[3px] border border-rule bg-transparent px-[5px] py-0.5 font-mono text-[11px] tracking-[0.059em] text-ink2"
              >
                ALT
              </button>
              <span className="flex-1 font-serif text-[13.5px] italic leading-[1.44] text-ink2 text-pretty">
                {post.alt}
              </span>
            </div>
          )}
        </>
      )}

      {labelOpen && <HideAgain label="Hide post again" onClick={() => setLabelShown(false)} />}

      {!covered && post.cw && cwOpen && (
        <button
          type="button"
          onClick={() => setRevealed(false)}
          className="mx-5 mt-[11px] flex cursor-pointer items-center gap-1.5 self-start border-0 bg-transparent p-0 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2"
        >
          <Icon name="eye-slash" size={12} />
          Hide post again
        </button>
      )}

      <div className="flex flex-col gap-2.5 px-5 pb-[13px] pt-3">
        <div className="-ml-[9px] flex items-center gap-[9px] text-ink2">
          <button
            type="button"
            aria-label="Reply"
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
            count={post.live ? post.live.reposts : undefined}
            countClassName={COUNT}
            onQuote={() =>
              go(`/compose/?quoteTo=${encodeURIComponent(post.id)}`)
            }
            className={`${ACT} ${IDLE}`}
          />

          <button
            type="button"
            aria-label="Like. Hold for reactions"
            title="Tap to like, hold for reactions"
            onPointerDown={startPress}
            onPointerUp={endPress}
            onPointerLeave={endPress}
            onContextMenu={(e) => {
              e.preventDefault();
              setPicker(true);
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

          <button
            type="button"
            aria-label="Bookmark"
            onClick={toggleSaved}
            className={`${ACT} ${saved ? ARMED_SAVE : IDLE}`}
          >
            <Icon name="bookmark-simple" size={17} filled={saved} />
          </button>

          <button
            type="button"
            aria-label="More"
            className={`${ACT} ${IDLE} ml-auto !px-1`}
          >
            <Icon name="dots-three" size={19} />
          </button>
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
              MORE
            </button>
          </div>
        </>
      )}
      {readerOpen && post.linkCard && <LinkReaderSheet link={post.linkCard} onClose={() => setReaderOpen(false)} />}
      {whyOpen && <LabelWhySheet reasons={labelView.labels} labels={post.labels} unavailable={labelView.labelsUnavailable} onClose={() => setWhyOpen(false)} />}
    </article>
  );
}
