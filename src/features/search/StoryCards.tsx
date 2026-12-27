import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import LinkPreviewImage from "../../components/LinkPreviewImage";
import TintedPart from "../../components/TintedPart";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import type { Post } from "../../lib/api/types";
import { useEngagement } from "../../lib/engagement";
import { shareLink } from "../../lib/share";

export type StoryCard = {
  key: string;
  icon: string;
  /** What the card holds, for its pill and for screen readers. */
  label: string;
  /** Said after the label on the pill: "3 links". */
  many?: string;
  picture: string | null;
  /** The picture is of a person, whose face is at its top. */
  face?: boolean;
  /** How much of the card the picture takes. */
  size?: "large" | "medium";
  body: ReactNode;
  /** The line under the card: where what it shows comes from. */
  source: { title: string; detail: string; picture?: string | null; person?: string };
  /** What the share button shares. */
  share?: string;
  /** The post that the heart is for. */
  post?: Post;
};

const HEIGHT = { large: "h-[52%] max-h-[calc(100%-170px)]", medium: "h-[34%]", small: "h-[28%]" };
/** A drag at least this long, and more up than sideways, opens all results. */
const SWIPE_PX = 60;

function Heart({ post }: { post: Post }) {
  const { liked, toggleLike } = useEngagement(post);
  return (
    <button type="button" aria-label={t`Like the post by ${post.author.name}`} aria-pressed={liked} onClick={toggleLike} className={`grid h-11 w-11 flex-none place-items-center rounded-full ${liked ? "text-[#c8412a]" : "text-ink"}`}>
      <Icon name="hand-heart" size={19} filled={liked}/>
    </button>
  );
}

/** Cards side by side (design: Explore Screen, story): a swipe or a tap on the line above goes to another, a swipe up opens all results. */
export default function StoryCards({ cards, onAll }: { cards: StoryCard[]; onAll: () => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(cards[0].key);
  const place = Math.max(0, cards.findIndex(({ key }) => key === shown));
  const card = cards[place];

  // A card that comes later can go before the one on screen, which stays there.
  const order = cards.map(({ key }) => key).join(" ");
  const placed = useRef(place);
  useLayoutEffect(() => { placed.current = place; });
  useLayoutEffect(() => {
    const line = strip.current;
    if (line) line.scrollLeft = placed.current * line.clientWidth;
  }, [order]);

  const show = (index: number) => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    strip.current?.scrollTo({ left: index * strip.current.clientWidth, behavior: still ? "auto" : "smooth" });
  };

  const drag = useRef<{ x: number; y: number } | null>(null);
  const begin = ({ touches, target }: TouchEvent) => {
    const scroller = (target as HTMLElement).closest("[data-card-scroll]");
    // Words that go on below are read first.
    const atEnd = !scroller || scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
    drag.current = touches.length === 1 && atEnd ? { x: touches[0].clientX, y: touches[0].clientY } : null;
  };
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = area.current;
    // Else a browser that takes the drag for scrolling ends the touch before the finger does.
    const hold = (event: globalThis.TouchEvent) => {
      const from = drag.current;
      const touch = event.touches[0];
      if (from && event.cancelable && from.y - touch.clientY > Math.abs(from.x - touch.clientX)) event.preventDefault();
    };
    element?.addEventListener("touchmove", hold, { passive: false });
    return () => element?.removeEventListener("touchmove", hold);
  }, []);
  const end = ({ changedTouches }: TouchEvent) => {
    const touch = changedTouches[0];
    const from = drag.current;
    drag.current = null;
    if (from && from.y - touch.clientY > SWIPE_PX && from.y - touch.clientY > 2 * Math.abs(from.x - touch.clientX)) onAll();
  };

  return (
    <div ref={area} onTouchStart={begin} onTouchEnd={end} onTouchCancel={() => { drag.current = null; }} className="flex min-h-0 flex-1 flex-col">
      {cards.length > 1 && <div role="group" aria-label={t`Cards`} className="flex h-[30px] flex-none items-center gap-1 px-4">
        {cards.map(({ key, icon, label }, index) => (
          <button key={key} type="button" aria-label={label} aria-current={index === place || undefined} onClick={() => show(index)} className={`relative flex h-full items-center after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] ${index === place ? "flex-none" : "min-w-0 flex-1"}`}>
            {index === place
              ? <span className="flex h-[26px] items-center rounded-full bg-ink px-2.5 text-bg"><Icon name={icon} size={14} filled/></span>
              : <span className={`h-1 w-full rounded-full ${index < place ? "bg-ink" : "bg-ink/15"}`}/>}
          </button>
        ))}
      </div>}
      <div ref={strip} onScroll={({ currentTarget: { scrollLeft, clientWidth } }) => { const key = cards[Math.round(scrollLeft / clientWidth)]?.key; if (key) setShown(key); }}
        className="no-scrollbar flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain">
        {cards.map(({ key, icon, label, many, picture, face, size, body }) => (
          <section key={key} aria-label={label} inert={key !== card.key} className="h-full w-full flex-none snap-start snap-always px-3 pt-1">
            <div className="mx-auto flex h-full max-w-[1100px] flex-col overflow-hidden rounded-[34px] border border-hair bg-tint landscape:flex-row">
              {picture && <LinkPreviewImage src={picture} className={`w-full flex-none object-cover landscape:h-full landscape:max-h-none landscape:w-[42%] ${HEIGHT[size ?? "small"]} ${face ? "bg-white object-[50%_20%]" : ""}`}/>}
              <TintedPart picture={picture} className="min-h-0 min-w-0 flex-1">
                <div data-card-scroll className="no-scrollbar relative h-full overflow-y-auto overscroll-y-contain px-4 pb-4 pt-3.5">
                  <h2 className="mb-3 inline-flex h-[26px] items-center gap-1.5 rounded-full bg-ink/10 px-2.5 font-mono text-[11.5px]"><Icon name={icon} size={12} className="text-accent-ico"/>{many ? `${label} · ${many}` : label}</h2>
                  {body}
                </div>
              </TintedPart>
            </div>
          </section>
        ))}
      </div>
      <footer className="mx-auto w-full max-w-[1100px] flex-none px-4">
        <div className="flex h-[52px] items-center gap-2.5">
          {card.source.person
            ? <Avatar name={card.source.person} src={card.source.picture ?? undefined} size={38}/>
            : <span className="relative grid h-[38px] w-[38px] flex-none place-items-center overflow-hidden rounded-[12px] bg-chip text-ink2"><Icon name={card.icon} size={16}/>{card.source.picture && <LinkPreviewImage src={card.source.picture} className="absolute inset-0 h-full w-full object-cover"/>}</span>}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-semibold">{card.source.title}</span>
            <span className="block truncate text-[12px] text-ink2">{card.source.detail}</span>
          </span>
          {card.post && <Heart post={card.post}/>}
          {card.share && <button type="button" aria-label={t`Share: ${card.source.title}`} onClick={() => void shareLink(card.share!, card.source.title)} className="grid h-11 w-11 flex-none place-items-center rounded-full"><Icon name="export" size={19}/></button>}
        </div>
        <button type="button" onClick={onAll} className="flex h-[30px] w-full items-center justify-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.05em] text-ink2"><Icon name="caret-down" size={10} className="rotate-180"/><Trans>Swipe up for all results</Trans></button>
      </footer>
    </div>
  );
}
