import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import type { LinkCard } from "../lib/api/types";
import { EMBED_ALLOW, EMBED_SANDBOX, embedOf, heightSaid, tiktokSound, type Embed } from "../lib/embeds";
import { claimPlayback, releasePlayback } from "../lib/videoSource";
import Icon from "./ui/Icon";

/** The other site's page, from the reader's tap until they close it. A player also closes when something else starts to play. */
function Frame({ embed, title, onClose }: { embed: Embed; title: string; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const close = useRef(onClose);
  const [height, setHeight] = useState<number | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => { close.current = onClose; });

  // A post is mostly read, so it opens beside whatever is playing. A player starts by itself, so it takes over.
  const plays = embed.kind !== "post";
  useEffect(() => {
    if (!plays) return;
    const player = { muted: false, pause: () => close.current() };
    claimPlayback(player);
    return () => releasePlayback(player);
  }, [plays]);

  useEffect(() => {
    const sound = tiktokSound((message, origin) => frame.current?.contentWindow?.postMessage(message, origin));
    const hear = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      sound(event.origin, event.data);
      const said = heightSaid(event.data);
      if (said) setHeight(said);
    };
    window.addEventListener("message", hear);
    return () => window.removeEventListener("message", hear);
  }, []);

  const { site } = embed;
  const tall = height ?? embed.height;
  return (
    <div className="border-b border-rule bg-chip" onClick={(event) => event.stopPropagation()}>
      <div className="relative mx-auto w-full" style={{ maxWidth: embed.maxWidth, height: tall, aspectRatio: tall ? undefined : embed.ratio }}>
        {!ready && <p role="status" className="absolute inset-0 grid place-items-center text-[13px] text-ink2"><Trans>Loading {site}…</Trans></p>}
        <iframe
          ref={frame}
          src={embed.src}
          title={`${embed.site}: ${title}`}
          sandbox={EMBED_SANDBOX}
          allow={EMBED_ALLOW}
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => setReady(true)}
          className="absolute inset-0 h-full w-full border-0"
        />
      </div>
      <div className="flex items-center justify-between pl-3.5 text-[12.5px] text-ink2">
        <span><Trans>From {site}</Trans></span>
        <button type="button" onClick={onClose} className="min-h-11 px-3.5 font-semibold text-ink active:opacity-70"><Trans>Close</Trans></button>
      </div>
    </div>
  );
}

/**
 * On a link card, before the link: its site's own player, for sites that offer one. Nothing is loaded from the site
 * until the reader taps. While it is open the card's picture gives way to it (`peer-data-[open]` on the link).
 */
export default function LinkEmbed({ link, className = "" }: { link: LinkCard; /** The size of the link's picture, which the button goes over. */ className?: string }) {
  const embed = embedOf(link);
  const [open, setOpen] = useState<string | null>(null);
  if (!embed) return null;
  if (open === embed.src) return <div data-open className="peer"><Frame key={embed.src} embed={embed} title={link.title} onClose={() => setOpen(null)}/></div>;
  const start = (event: React.MouseEvent) => {
    event.stopPropagation();
    setOpen(embed.src);
  };
  const { site } = embed;
  const { title } = link;
  const post = embed.kind === "post";
  const label = post ? t`Show from ${site}: ${title}` : t`Play from ${site}: ${title}`;
  if (!link.image || !className) return (
    <button type="button" aria-label={label} onClick={start} className="mx-3.5 mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-4 text-[13.5px] font-semibold text-bg active:opacity-80">
      {!post && <Icon name="play" size={15} filled/>} {post ? t`Show here` : t`Play here`}
    </button>
  );
  return (
    <div className={`pointer-events-none absolute left-0 top-0 z-[1] grid place-items-center ${className}`}>
      <button type="button" aria-label={label} onClick={start} className="pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full border border-white/30 bg-[rgba(12,11,9,.62)] px-4 text-[13.5px] font-semibold text-[#fffefb] backdrop-blur-[4px] active:opacity-80">
        {!post && <Icon name="play" size={15} filled/>} {post ? t`Show` : t`Play`}
      </button>
    </div>
  );
}
