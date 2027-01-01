import { plural, t } from "@lingui/core/macro";
import { useEffect, useRef, useState } from "react";
import { AuthorTag } from "../../components/LinkAuthors";
import LinkReaderSheet from "../../components/LinkReaderSheet";
import Icon from "../../components/ui/Icon";
import Avatar from "../../components/ui/Avatar";
import type { HeroKind, HeroSlide, LinkCard, PageAuthor } from "../../lib/api/types";
import { personPath } from "../../lib/api/accounts";
import { isPageAuthor, wrotePage } from "../../lib/api/pageAuthors";
import { go } from "../../lib/nav";
import { lookData } from "../../lib/quickLook";
import { designAvatar } from "../../lib/designAssets";
import { useActivityBadge } from "../../lib/api/activity";
import { useSettingEnabled } from "../../lib/settings";
import { BYLINE, hasBars, pictureFit, titleLines, wholeShape } from "./slidePicture";
import { mediaOf, useSlideMedia } from "./useSlideMedia";

type GlassButtonProps = {
  icon: string;
  label: string;
  badge?: string;
  onClick?: () => void;
};

function GlassButton({ icon, label, badge, onClick }: GlassButtonProps) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className="pointer-events-auto relative grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-white/20 text-[#fffefb] transition-opacity active:opacity-70"
    >
      <Icon name={icon} size={18} />
      {badge && (
        <span className="absolute -right-[3px] -top-0.5 grid h-4 min-w-4 place-items-center rounded-full border-[1.5px] border-[rgba(12,11,9,.35)] bg-[#c8412a] px-1 font-mono text-[11px] font-semibold text-white">
          {badge}
        </span>
      )}
    </button>
  );
}

/** What each kind is called on its slide; a post has its badge, if any. */
const KINDS: Record<Exclude<HeroKind, "post">, { icon: string; label: string }> = {
  article: { icon: "book-open-text", label: t`Article` },
  link: { icon: "link", label: t`Link` },
  video: { icon: "play-circle", label: t`Video` },
  podcast: { icon: "headphones", label: t`Podcast` },
};

/** A slide's picture; without it the carousel's own colour shows. */
function SlideImage({ src, className, style, onSize, onFail }: { src: string; className: string; style?: React.CSSProperties; onSize?: (width: number, height: number) => void; onFail?: () => void }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) return null;
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      referrerPolicy="no-referrer"
      onLoad={(event) => onSize?.(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)}
      onError={() => { setFailed(src); onFail?.(); }}
      className={className}
      style={style}
    />
  );
}

/** Who posted it, which opens the post. An episode without one has its show here, and a tap opens its page as elsewhere on the slide. */
function Sharer({ slide, onOpen }: { slide: HeroSlide; onOpen: (event: React.MouseEvent) => void }) {
  const wrote = slide.post !== undefined && wrotePage({ linkCard: slide.link, author: slide.post.author }, slide.post.author.id);
  const handle = slide.handle && slide.handle !== slide.who ? slide.handle : "";
  const { repostedBy } = slide;
  const others = repostedBy?.others ?? 0;
  const by = repostedBy?.name ?? "";
  // Whether they made the video post themselves, passed on a link to one, or someone the reader follows reposted it.
  const how = slide.kind !== "video" || !slide.post ? ""
    : repostedBy ? (others ? plural(others, { one: `Reposted by ${by} and # other`, other: `Reposted by ${by} and # others` }) : t`Reposted by ${by}`)
      : slide.ownVideo ? t`Posted this video` : wrote ? "" : t`Shared this video`;
  const row = "flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left";
  const content = (
    <>
      <Avatar
        name={slide.who}
        src={slide.avatar ?? (slide.post ? undefined : designAvatar(slide.who))}
        size={28}
        className="border-[1.5px] border-white/[.85]"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-px [text-shadow:0_1px_10px_rgba(0,0,0,.6)]">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-xs font-semibold text-white/95">{slide.who}</span>
          {wrote ? <AuthorTag /> : <span className="max-w-[62%] flex-none truncate font-mono text-[11px] uppercase tracking-[0.032em] text-white/75">{slide.meta}</span>}
        </span>
        {wrote
          ? <span className="truncate font-mono text-[11px] font-medium text-white/75"><span className="uppercase tracking-[0.032em]">{slide.meta}</span>{handle && ` · ${handle}`}</span>
          : (how || handle) && (
            <span className="flex min-w-0 items-center gap-1 font-mono text-[11px] font-medium text-white/75">
              {repostedBy && <Icon name="repeat" size={12} className="flex-none" />}
              <span className="truncate">{[how, repostedBy ? "" : handle].filter(Boolean).join(" · ")}</span>
            </span>
          )}
      </span>
    </>
  );
  if (!slide.post && !slide.postId) return <div className={row}>{content}</div>;
  return (
    <button type="button" aria-label={t`Open the post by ${slide.who}`} onClick={onOpen} className={`pointer-events-auto ${row}`}>
      {content}
    </button>
  );
}

/** Who made the page, when someone else shares it: the first of its confirmed authors, whose profile it opens. The reader names them all. */
function Byline({ authors, onOpen }: { authors: PageAuthor[]; onOpen: (event: React.MouseEvent, author: PageAuthor) => void }) {
  const author = authors[0];
  return (
    <button type="button" aria-label={t`Open ${author.name}'s profile`} onClick={(event) => onOpen(event, author)} data-look={lookData({ kind: "person", id: author.id })}
      className="pointer-events-auto relative flex min-w-0 max-w-full items-center gap-2 self-start text-left before:absolute before:-inset-x-2 before:-inset-y-[9px]">
      <Avatar name={author.name} src={author.avatar} size={22} className="flex-none border border-white/[.85]" />
      <span className="min-w-0 truncate text-[13px] font-semibold text-white [text-shadow:0_1px_10px_rgba(0,0,0,.6)]">{author.name}</span>
      <AuthorTag />
      {authors.length > 1 && <span className="flex-none font-mono text-[11px] text-white/80">+{authors.length - 1}</span>}
    </button>
  );
}

type HeroCarouselProps = {
  /** Null while they load. */
  items: HeroSlide[] | null;
  /** Changes when the slides were replaced, which starts again at the first. */
  revision?: number;
  radius: number;
  onMenu: () => void;
  onBell: () => void;
  onSearch: () => void;
  /** Opens the post behind a slide. */
  onOpen: (slide: HeroSlide) => void;
  /** One of them started or stopped playing: the slides should stay as they are while it plays. */
  onPlaying?: (playing: boolean) => void;
};

export default function HeroCarousel({
  items: given,
  revision = 0,
  radius,
  onMenu,
  onBell,
  onSearch,
  onOpen,
  onPlaying,
}: HeroCarouselProps) {
  const items = given ?? [];
  const activityBadge = useActivityBadge();
  const readerLinks = useSettingEnabled("reader-links");
  const [reading, setReading] = useState<LinkCard | null>(null);
  const [index, setIndex] = useState(0);
  const [peek, setPeek] = useState(0);
  /** How large the pictures are, once they loaded, and the slide: a picture is never blown up until it blurs. */
  const [sizes, setSizes] = useState<ReadonlyMap<string, { width: number; height: number }>>(() => new Map());
  const [missing, setMissing] = useState<ReadonlySet<string>>(() => new Set());
  const [frame, setFrame] = useState<{ width: number; height: number; header: number } | null>(null);
  const drag = useRef<{ x: number; dx: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLDivElement>(null);
  const moved = useRef(0);
  const media = useSlideMedia(items);

  // It changes when the phone is turned or unfolded.
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setFrame({ width: element.clientWidth, height: element.clientHeight, header: header.current?.offsetHeight ?? 0 }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { onPlaying?.(media.playing !== null); }, [media.playing, onPlaying]);
  useEffect(() => { scroller.current?.scrollTo({ left: 0 }); }, [revision]);

  const finishDrag = () => {
    moved.current = Math.abs(drag.current?.dx ?? 0);
    drag.current = null;
    setPeek(0);
  };

  /** A tap opens the slide's page, the way a post's link card does, or its post. A drag or swipe opens nothing. */
  const open = (event: React.MouseEvent, slide: HeroSlide) => {
    // From the keyboard there is no drag before it (detail 0).
    if (event.detail > 0 && moved.current >= 7) return event.preventDefault();
    if (!slide.link) return onOpen(slide);
    if (!readerLinks) return;
    event.preventDefault();
    setReading(slide.link);
  };

  const closed = given !== null && items.length === 0;

  return (
    <div
      className={`${closed ? "" : "home-hero h-[500px]"} relative isolate z-[2] shrink-0 overflow-hidden bg-[#57655d] shadow-[0_12px_30px_rgba(12,10,8,.22)]`}
      style={{ borderRadius: `0 0 ${radius}px ${radius}px`, ...(closed ? { height: `calc(env(safe-area-inset-top) + ${62 + radius / 2}px)` } : {}) }}
      aria-busy={given === null}
    >
      {given === null && <div className="absolute inset-0 animate-pulse bg-black/15 motion-reduce:animate-none" />}
      {/* Slides */}
      <div
        ref={scroller}
        className="no-scrollbar absolute inset-0 flex snap-x snap-mandatory overflow-x-auto"
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
        }}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, dx: 0 };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const dx = e.clientX - drag.current.x;
          drag.current.dx = dx;
          // Drag to peek: the photo slides and zooms a little, then springs back
          setPeek(Math.max(-70, Math.min(70, dx)));
        }}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
      >
        {items.map((h) => {
          const kind = h.kind === "post" ? null : KINDS[h.kind];
          const cover = "absolute inset-0 z-[1] cursor-pointer outline-none focus-visible:shadow-[inset_0_0_0_3px_#fff]";
          const label = `${kind ? `${kind.label}: ` : ""}${h.title}`;
          const size = sizes.get(h.image);
          const bars = hasBars(h.image);
          const picture = h.kind === "podcast" ? ({ fit: "small" } as const) : size && frame ? pictureFit(size, frame, window.devicePixelRatio) : null;
          const lost = missing.has(h.image);
          const artwork = picture?.fit === "small" && !lost;
          const symbol = lost && h.kind !== "video" ? kind?.icon : undefined;
          // Something above the title has to stay in sight, so a long title gives way on a low slide.
          const above = artwork || symbol !== undefined || h.kind === "video";
          // On a phone on its side the picture stands beside the words.
          const beside = (artwork || symbol !== undefined) && frame !== null && frame.width > 600 && frame.height < 420;
          // Whoever only shares a page is never named as its author. Its author sharing it has the tag in their own row.
          const byline = h.link?.authors && !isPageAuthor(h.link.authors, h.post?.author.id) ? h.link.authors : null;
          const lines = beside ? (byline ? 2 : 3) : above && frame ? titleLines(frame.height - frame.header - (byline ? BYLINE : 0)) : byline ? 3 : 4;
          const across = "absolute -inset-x-[30px] w-[calc(100%+60px)] max-w-none";
          const motion = {
            transform: `translateX(${peek * 0.5}px) scale(${1 + Math.abs(peek) / 900})`,
            transition: peek ? "none" : "transform .45s cubic-bezier(.32,.72,0,1)",
          };
          const isPlaying = media.playing === h.id;
          return (
            <article key={h.id} className={`relative flex h-full w-full flex-none snap-start overflow-hidden ${beside ? "flex-row-reverse items-end" : "flex-col justify-end"}`}>
              {/* Fills the slide, or lies blurred behind a picture that can't without getting soft. Unseen until its size is known. */}
              <SlideImage
                src={h.image}
                onSize={(width, height) => setSizes((was) => new Map(was).set(h.image, { width, height: bars ? height * 0.75 : height }))}
                onFail={() => setMissing((was) => new Set(was).add(h.image))}
                className={`${across} -inset-y-6 h-[calc(100%+48px)] object-cover ${picture ? "" : "opacity-0"} ${picture && picture.fit !== "fill" ? "blur-2xl brightness-75" : ""}`}
                style={{ ...motion, transform: `${motion.transform} scale(${bars ? 4 / 3 : 1})` }}
              />
              {picture?.fit === "band" && (
                <div
                  className={`${across} top-0 overflow-hidden [mask-image:linear-gradient(to_bottom,#000_65%,transparent)] [-webkit-mask-image:linear-gradient(to_bottom,#000_65%,transparent)]`}
                  style={{ ...motion, transformOrigin: "top", height: picture.height }}
                >
                  <SlideImage src={h.image} className="h-full w-full max-w-none object-cover" style={bars ? { transform: `scale(${4 / 3})` } : undefined} />
                </div>
              )}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(to top, rgba(0,0,0,.88) 0%, rgba(0,0,0,.52) 40%, rgba(0,0,0,0) 74%, rgba(0,0,0,.28) 100%)",
                }}
              />
              {h.link ? (
                <a href={h.link.url} target="_blank" rel="noopener noreferrer" draggable={false} aria-label={label} onClick={(event) => open(event, h)} className={cover} />
              ) : (
                <button type="button" aria-label={label} onClick={(event) => open(event, h)} className={cover} />
              )}
              {/* A show's artwork, or a small picture, is shown whole with its colours behind it. A video says that it plays; without a picture, a symbol stands in. */}
              {above && (
                <div className={`relative mt-[calc(env(safe-area-inset-top)+64px)] flex min-h-0 items-center justify-center px-[22px] ${beside ? "w-2/5 flex-none self-stretch pb-[46px]" : "flex-1 pb-4"}`}>
                  {artwork ? (
                    <SlideImage src={h.image} className="h-full max-h-[190px] min-w-0 max-w-full rounded-[18px] shadow-[0_14px_34px_rgba(0,0,0,.45)] object-cover" style={{ aspectRatio: size ? wholeShape(size) : undefined }} />
                  ) : null}
                  {symbol && (
                    <span className="grid aspect-square h-full max-h-[120px] place-items-center rounded-[18px] bg-white/[.14] text-white/85">
                      <Icon name={symbol} size={44} />
                    </span>
                  )}
                  {h.kind !== "video" ? null : mediaOf(h) ? (
                    <button type="button" aria-label={isPlaying ? t`Pause the video` : t`Play the video`} aria-pressed={isPlaying} onClick={(event) => { if (event.detail === 0 || moved.current < 7) media.toggle(h); }} className="absolute z-[2] grid h-[58px] w-[58px] place-items-center rounded-full bg-black/45 text-white active:opacity-80">
                      <Icon name={isPlaying ? "pause" : "play"} size={27} filled className={isPlaying ? "" : "pl-[3px]"} />
                    </button>
                  ) : (
                    <span className="absolute grid h-[58px] w-[58px] place-items-center rounded-full bg-black/45 pl-[3px] text-white">
                      <Icon name="play" size={27} filled />
                    </span>
                  )}
                </div>
              )}
              <div className={`pointer-events-none relative z-[2] flex min-w-0 flex-col gap-2.5 px-[22px] pb-[46px] ${beside ? "flex-1" : ""}`}>
                {(kind || h.badge || h.why) && (
                  <div className="flex min-w-0 items-center gap-2">
                    {kind && (
                      <span className="inline-flex flex-none items-center gap-[5px] rounded-[6px] bg-white/[.94] px-[9px] py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.036em] text-[#14120f]">
                        <Icon name={kind.icon} size={12} />
                        {kind.label}
                      </span>
                    )}
                    {h.captioned && (
                      <span role="img" aria-label={t`Has captions`} title={t`Has captions`} className="flex-none rounded-[6px] border border-white/60 px-[6px] py-[3px] font-mono text-[11px] font-semibold tracking-[0.059em] text-white">
                        CC
                      </span>
                    )}
                    {h.badge && (
                      <span className="flex-none rounded-[6px] bg-accent px-[9px] py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.036em] text-white">
                        {h.badge}
                      </span>
                    )}
                    {h.why && (
                      <span className="truncate font-mono text-[11px] uppercase tracking-[0.036em] text-white/75">
                        {h.why}
                      </span>
                    )}
                  </div>
                )}
                <h2 style={{ WebkitLineClamp: lines }} className="line-clamp-4 font-serif text-[26px] font-semibold leading-[1.17] tracking-[-0.022em] text-white [overflow-wrap:anywhere] [text-shadow:0_1px_16px_rgba(0,0,0,.5)] [text-wrap:pretty]">
                  {h.title}
                </h2>
                {byline && <Byline authors={byline} onOpen={(event, author) => { if (event.detail === 0 || moved.current < 7) go(personPath(author.id)); }} />}
                <div className="flex items-center gap-3">
                  <Sharer slide={h} onOpen={(event) => { if (event.detail === 0 || moved.current < 7) onOpen(h); }} />
                  {h.audio && (
                    <button
                      type="button"
                      aria-label={isPlaying ? t`Pause the episode` : t`Play the episode`}
                      aria-pressed={isPlaying}
                      onClick={() => media.toggle(h)}
                      className="pointer-events-auto grid h-11 w-11 flex-none place-items-center rounded-full bg-[#fffefb] text-[#14120f] active:opacity-80"
                    >
                      <Icon name={isPlaying ? "pause" : "play"} size={20} filled />
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Header on top of the photo, and of each slide's link (z-[1]), which would take the buttons' taps */}
      <div ref={header} className="pointer-events-none absolute inset-x-0 top-0 z-[3] flex items-start justify-between px-[22px] pt-[calc(env(safe-area-inset-top)+14px)]">
        <div className="flex items-start gap-3">
          <GlassButton
            icon="left_panel_open"
            label={t`Open panel`}
            onClick={onMenu}
          />
          <div className="font-serif text-[28px] font-semibold leading-none tracking-[-0.02em] text-white [text-shadow:0_1px_14px_rgba(0,0,0,.4)]">
            Paper
          </div>
        </div>
        <div className="flex gap-[9px]">
          <GlassButton icon="search" label={t`Explore`} onClick={onSearch} />
          <GlassButton
            icon="notifications"
            label={t`Notifications`}
            badge={activityBadge}
            onClick={onBell}
          />
        </div>
      </div>

      {/* Dots and counter */}
      {items.length > 0 && <div className="pointer-events-none absolute inset-x-[22px] bottom-[15px] flex items-center gap-[9px]">
        <div className="flex min-w-0 flex-1 gap-1 overflow-hidden">
          {items.map((h, i) => (
            <span
              key={h.id}
              className="h-[5px] flex-none rounded-[3px] transition-[width] duration-200"
              style={{
                width: index === i ? 15 : 5,
                background:
                  index === i
                    ? "rgba(255,255,255,.95)"
                    : "rgba(255,255,255,.42)",
              }}
            />
          ))}
        </div>
        <span className="flex-none font-mono text-[11px] tracking-[0.03em] text-white/80 [text-shadow:0_1px_8px_rgba(0,0,0,.6)]">
          {Math.min(index + 1, items.length)} / {items.length}
        </span>
      </div>}
      {reading && <LinkReaderSheet link={reading} onClose={() => setReading(null)} />}
    </div>
  );
}
