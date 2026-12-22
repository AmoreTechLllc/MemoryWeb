import { useRef, useState } from "react";
import Icon from "../../components/ui/Icon";
import Avatar from "../../components/ui/Avatar";
import type { HeroStory } from "../../lib/api/types";
import { designAvatar } from "../../lib/designAssets";
import { useActivityBadge } from "../../lib/api/activity";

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

type HeroCarouselProps = {
  items: HeroStory[];
  radius: number;
  onMenu: () => void;
  onBell: () => void;
  onSearch: () => void;
  onOpen?: (story: HeroStory) => void;
};

export default function HeroCarousel({
  items,
  radius,
  onMenu,
  onBell,
  onSearch,
  onOpen,
}: HeroCarouselProps) {
  const activityBadge = useActivityBadge();
  const [index, setIndex] = useState(0);
  const [peek, setPeek] = useState(0);
  const drag = useRef<{ x: number; dx: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const moved = useRef(0);

  const finishDrag = () => {
    moved.current = Math.abs(drag.current?.dx ?? 0);
    drag.current = null;
    setPeek(0);
  };

  return (
    <div
      className="home-hero relative isolate z-[2] h-[500px] shrink-0 overflow-hidden bg-[#57655d] shadow-[0_12px_30px_rgba(12,10,8,.22)]"
      style={{ borderRadius: `0 0 ${radius}px ${radius}px` }}
    >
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
        {items.map((h) => (
          <div
            key={h.id}
            role="link"
            tabIndex={0}
            aria-label={h.title}
            onClick={() => {
              // A normal click opens the story. A drag or swipe does not.
              if (moved.current < 7) onOpen?.(h);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") onOpen?.(h);
            }}
            className="relative flex h-full w-full flex-none cursor-pointer snap-start flex-col justify-end overflow-hidden"
          >
            <div
              className="absolute bg-cover bg-center"
              style={{
                inset: "-24px -30px",
                backgroundImage: `url(${h.image})`,
                transform: `translateX(${peek * 0.5}px) scale(${1 + Math.abs(peek) / 900})`,
                transition: peek
                  ? "none"
                  : "transform .45s cubic-bezier(.32,.72,0,1)",
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(to top, rgba(0,0,0,.78) 0%, rgba(0,0,0,.3) 42%, rgba(0,0,0,0) 68%)",
              }}
            />
            <div className="relative flex flex-col gap-2.5 px-[22px] pb-[46px]">
              {(h.publisher || h.badge || h.why) && (
                <div className="flex items-center gap-2">
                  {h.publisher && (
                    <span className="inline-flex items-center gap-[5px] rounded-[6px] bg-white/[.94] px-[9px] py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-[#14120f]">
                      <Icon name="book-open-text" size={11} />
                      {h.publisher}
                    </span>
                  )}
                  {h.badge && (
                    <span
                      className={`rounded-[6px] px-[9px] py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.09em] ${
                        h.hot
                          ? "bg-accent text-white"
                          : "bg-white/[.92] text-[#14120f]"
                      }`}
                    >
                      {h.badge}
                    </span>
                  )}
                  {h.why && (
                    <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-white/70">
                      {h.why}
                    </span>
                  )}
                </div>
              )}
              <h2 className="font-serif text-[26px] font-semibold leading-[1.17] tracking-[-0.022em] text-white [text-shadow:0_1px_16px_rgba(0,0,0,.5)] [text-wrap:pretty]">
                {h.title}
              </h2>
              <div className="flex items-center gap-2.5">
                <Avatar
                  name={h.who}
                  src={designAvatar(h.who)}
                  size={22}
                  className="border-[1.5px] border-white/[.85]"
                />
                <span className="text-xs font-semibold text-white/95 [text-shadow:0_1px_10px_rgba(0,0,0,.5)]">
                  {h.who}
                </span>
                <span className="font-mono text-[9px] uppercase tracking-[0.07em] text-white/70">
                  {h.meta}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Header on top of the photo */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between px-[22px] pt-[calc(env(safe-area-inset-top)+14px)]">
        <div className="flex items-start gap-3">
          <GlassButton
            icon="left_panel_open"
            label="Open panel"
            onClick={onMenu}
          />
          <div className="font-serif text-[28px] font-semibold leading-none tracking-[-0.02em] text-white [text-shadow:0_1px_14px_rgba(0,0,0,.4)]">
            Paper
          </div>
        </div>
        <div className="flex gap-[9px]">
          <GlassButton icon="search" label="Explore" onClick={onSearch} />
          <GlassButton
            icon="notifications"
            label="Notifications"
            badge={activityBadge}
            onClick={onBell}
          />
        </div>
      </div>

      {/* Dots and counter */}
      <div className="pointer-events-none absolute inset-x-[22px] bottom-[15px] flex items-center gap-[9px]">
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
          {index + 1} / {items.length}
        </span>
      </div>
    </div>
  );
}
