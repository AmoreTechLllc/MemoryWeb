import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Icon from "./ui/Icon";
import MediaScrubber from "./MediaScrubber";
import { AdultContentWebNote } from "./ContentLabels";
import { useLabelText } from "../lib/contentLabelHooks";
import { readCaptions } from "../lib/api/clipCaptions";
import type { MediaCaptions, Post, PostLabel, Reply } from "../lib/api/types";
import { captionsFor } from "../lib/captions";
import { parseVtt } from "../lib/webvtt";
import { mediaTag, warningCover, type CoverCauses, type CoverTone, type CoveredKind } from "../lib/warningCover";
import { clock, toggleAudio, useMiniPlayer } from "../lib/miniPlayer";
import type { PostWarnings } from "../lib/usePostWarnings";

// The warning cover over a post's media (design: Content Warnings Compare.dc.html, 2s and 2t). It stands in for
// the media while covered: nothing under it plays, and its description isn't read out.

/** Ground and line per kind of warning, from the design's cards. */
const TONES: Record<CoverTone, { ground: string; line: string }> = {
  spoiler: { ground: "#2b3550", line: "#b9c6f0" },
  sensitive: { ground: "#4a3226", line: "#f0b98f" },
  warning: { ground: "#24433f", line: "#9fdccf" },
  filter: { ground: "#2e2e2c", line: "#d9d6cf" },
};

type Item = Pick<Post, "cw" | "cwKind" | "cwSubject" | "sensitiveReason" | "images" | "linkCard" | "duration" | "audioEmbed" | "audio"> | Reply;

type Props = {
  item: Item;
  labels?: PostLabel[];
  warnings: PostWarnings;
  /** The blur keyword filter that matched, if any. */
  keyword?: string | null;
  /** Shape of the media it replaces; audio and links have none and size to the words. */
  ratio?: string;
  className: string;
  /** Opens the label sheet. */
  onWhy: () => void;
};

export default function MediaCover(props: Props) {
  const { warnings, item } = props;
  if (!warnings.coverOn || !warnings.kind) return null;
  if (warnings.checking) return <Checking check={warnings.check} ratio={props.ratio} className={props.className}/>;
  const causes: CoverCauses = {
    cw: warnings.cwHidden ? item.cw : undefined,
    cwKind: item.cwKind,
    cwSubject: "cwSubject" in item ? item.cwSubject : undefined,
    sensitive: warnings.sensitiveHidden,
    sensitiveReason: warnings.sensitiveReason,
    keyword: warnings.keywordHidden ? props.keyword || t`Keyword filter` : null,
  };
  return warnings.labelMedia
    ? <LabeledCover {...props} view={warnings.labelMedia} causes={causes} kind={warnings.kind}/>
    : <Cover {...props} causes={causes} kind={warnings.kind}/>;
}

/** The media's place while it is looked into: as empty as a picture that is still loading. Asks while it is near the screen. */
function Checking({ check, ratio, className }: { check: () => (() => void) | undefined; ratio?: string; className: string }) {
  const place = useRef<HTMLDivElement>(null);
  const latest = useRef(check);
  useEffect(() => { latest.current = check; });
  useEffect(() => {
    const target = place.current;
    if (!target) return;
    if (typeof IntersectionObserver === "undefined") return latest.current();
    let leave: (() => void) | undefined;
    const observer = new IntersectionObserver((entries) => {
      leave?.();
      leave = entries.at(-1)?.isIntersecting ? latest.current() : undefined;
    }, { root: target.closest(".page-content"), rootMargin: "900px 0px" });
    observer.observe(target);
    return () => {
      observer.disconnect();
      leave?.();
    };
  }, []);
  return <div ref={place} aria-busy="true" className={`bg-chip ${className}`} style={{ aspectRatio: ratio ?? "1 / 1" }}/>;
}

function LabeledCover({ view, causes, ...props }: Props & { view: NonNullable<PostWarnings["labelMedia"]>; causes: CoverCauses; kind: CoveredKind }) {
  const { name, description, by } = useLabelText(view.reason, props.labels);
  return <Cover {...props} causes={{ ...causes, label: { view, name, description, by } }}/>;
}

function Cover({ item, warnings, causes, kind, ratio, className, onWhy }: Props & { causes: CoverCauses; kind: CoveredKind }) {
  const cover = warningCover(kind, causes, warnings.coverLocked);
  if (!cover) return null;
  const { ground, line } = TONES[cover.tone];
  // Locked media can't be opened here, so it isn't fetched either.
  const preview = cover.locked ? undefined : kind === "link" ? item.linkCard?.image : item.images?.[0]?.src;
  const tag = mediaTag(kind, item);
  const shaped = kind !== "audio" && kind !== "link";
  return <div className={`relative isolate grid grid-cols-[minmax(0,1fr)] overflow-hidden ${className}`} style={{ background: ground }}>
    {preview && <img src={preview} alt="" aria-hidden="true" loading="lazy" className="absolute inset-0 -z-10 h-full w-full scale-[1.15] object-cover blur-[18px] saturate-[.85]"/>}
    {preview && <span aria-hidden="true" className="absolute inset-0 -z-10" style={{ background: `linear-gradient(180deg, transparent 35%, ${ground}cc 62%, ${ground} 88%)` }}/>}
    {/* Holds the media's shape; a long warning makes the cover taller instead of being cut. */}
    {shaped && <span aria-hidden="true" className="col-start-1 row-start-1 w-full" style={{ aspectRatio: ratio ?? "1 / 1" }}/>}
    {!cover.locked && <button type="button" aria-label={cover.action} onClick={(event) => { event.stopPropagation(); warnings.reveal(); }} className="absolute inset-0 cursor-pointer rounded-[inherit] border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white"/>}
    <div className="pointer-events-none relative col-start-1 row-start-1 flex min-w-0 flex-col justify-between gap-4 p-3 text-[#fffefb]">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-[7px] rounded-full bg-[rgba(12,11,9,.5)] px-[11px] py-1.5 text-[13px] font-semibold leading-[1.3]">
          <Icon name={cover.icon} size={14} className="shrink-0 text-[#f0c35a]"/><span className="min-w-0">{cover.chip}</span>
        </span>
        {tag && <span className="shrink-0 rounded-full bg-[rgba(12,11,9,.5)] px-[9px] py-[7px] font-mono text-[11px] leading-none tabular-nums">{tag}</span>}
      </div>
      <div className="flex items-start gap-2.5 rounded-xl border-2 px-[13px] py-[11px]" style={{ borderColor: line, background: `color-mix(in oklab, ${ground} 82%, black)` }}>
        <Icon name={cover.locked ? "lock" : "warning"} size={16} className="mt-0.5 shrink-0"/>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-[14.5px] leading-[1.35]">
          <span className="break-words [text-wrap:pretty]">{cover.lead}</span>
          {cover.subject && <span className="break-words font-semibold" style={{ color: line }}>{cover.subject}</span>}
          {cover.by && <span className="mt-1 flex flex-wrap items-center gap-x-2.5 text-[12.5px] text-[rgba(255,254,251,.78)]">
            <span className="min-w-0 break-words">{cover.by}</span>
            <button type="button" onClick={(event) => { event.stopPropagation(); onWhy(); }} className="pointer-events-auto -my-1.5 cursor-pointer border-0 bg-transparent px-0 py-1.5 font-semibold text-[#fffefb] underline underline-offset-2"><Trans>Why?</Trans></button>
          </span>}
          {cover.adultLocked ? <AdultContentWebNote tone="veil" className="pointer-events-auto mt-1 !text-[12.5px]"/> : cover.locked && <span className="mt-1 text-[12.5px] text-[rgba(255,254,251,.78)]"><Trans>This can’t be opened here.</Trans></span>}
        </span>
      </div>
    </div>
  </div>;
}

/** The post's words while its warning is up: blurred, not selectable or read out, and a tap opens the cover. */
export function CoveredText({ text, onReveal, className }: { text: string; onReveal: () => void; className: string }) {
  if (!text) return null;
  return <div aria-hidden="true" onClick={(event) => { event.stopPropagation(); onReveal(); }} className="cursor-pointer overflow-hidden">
    <div className={`pointer-events-none select-none whitespace-pre-line blur-[7px] ${className}`}><div className="line-clamp-4">{text}</div></div>
  </div>;
}

/** The round "Hide again" button on opened media, top right (design: awHideStyle). */
export function CoverAgain({ onClick }: { onClick: () => void }) {
  return <button type="button" aria-label={t`Hide again`} onClick={(event) => { event.stopPropagation(); onClick(); }} className="absolute right-[10px] top-[10px] z-[4] flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/[.24] bg-[rgba(12,11,9,.5)] p-0 text-[#fffefb] after:absolute after:-inset-1.5">
    <Icon name="eye-slash" size={15}/>
  </button>;
}

/** An audio attachment of a live post (design: Post.dc.html, isAudio). It plays in the mini player, so it goes on on other pages; nothing is fetched until then. */
export function AudioAttachment({ audio, from, className = "" }: { audio: NonNullable<Post["audio"]>; from?: { name: string; avatar?: string; page?: string; author?: string }; className?: string }): ReactNode {
  const player = useMiniPlayer();
  const here = player.item?.src === audio.src;
  const playing = here && player.playing;
  const title = audio.alt || t`Audio`;
  return <div onClick={(event) => event.stopPropagation()} className={`rounded-[14px] border border-rule bg-surface p-3.5 ${className}`}>
    <div className="flex items-center gap-3">
      <button type="button" aria-label={playing ? t`Pause: ${title}` : t`Play: ${title}`} onClick={() => toggleAudio({ kind: "audio", src: audio.src, title, by: from?.name, image: from?.avatar, page: from?.page, author: from?.author })} className="grid h-11 w-11 flex-none place-items-center rounded-full bg-accent text-[#fffefb] active:opacity-80"><Icon name={playing ? "pause" : "play"} size={19} filled/></button>
      <div className="min-w-0 flex-1">
        <span className="line-clamp-3 break-words text-[13.5px] leading-[1.4]">{title}</span>
        {here && <div className="mt-0.5 flex items-center gap-2.5"><MediaScrubber className="min-w-0 flex-1 [--line-at:center]"/><span className="flex-none font-mono text-[11px] tabular-nums text-ink2">{clock(player.time)}{player.duration > 0 && ` / ${clock(player.duration)}`}</span></div>}
      </div>
    </div>
    {audio.captions && <Transcript captions={audio.captions}/>}
  </div>;
}

/** What is said in it, for those who can't listen or would rather read. Fetched when it is opened. */
function Transcript({ captions }: { captions: MediaCaptions[] }) {
  const [state, setState] = useState<"closed" | "loading" | "failed" | "open">("closed");
  const [words, setWords] = useState("");
  const chosen = captionsFor(captions);
  if (!chosen) return null;
  const toggle = () => {
    if (state === "open" || state === "loading") return setState("closed");
    if (words) return setState("open");
    setState("loading");
    readCaptions(chosen.url).then((vtt) => {
      setWords(parseVtt(vtt).map((cue) => cue.text.replace(/\n/g, " ")).join(" "));
      setState((now) => (now === "loading" ? "open" : now));
    }).catch(() => setState((now) => (now === "loading" ? "failed" : now)));
  };
  return <div className="mt-2.5">
    <button type="button" aria-expanded={state === "open"} onClick={toggle} className="flex items-center gap-1.5 text-[13px] font-semibold text-ink2"><Icon name="closed-captioning" size={16}/>{state === "open" ? t`Hide transcript` : state === "loading" ? t`Opening transcript…` : t`Transcript`}</button>
    {state === "failed" && <p role="status" className="mt-1.5 text-[13px] text-ink2"><Trans>The transcript couldn’t be opened. Try again.</Trans></p>}
    {state === "open" && <p lang={chosen.language} dir="auto" className="mt-1.5 max-h-[40dvh] overflow-y-auto text-[14px] leading-[1.5]">{words || t`Nothing is said in it.`}</p>}
  </div>;
}
