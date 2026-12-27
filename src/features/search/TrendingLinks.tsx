import { useRef } from "react";
import LinkAuthors from "../../components/LinkAuthors";
import LinkPreviewImage from "../../components/LinkPreviewImage";
import { cardOfTrend, type TrendingLink } from "../../lib/api/explore";
import { useLinkPreview } from "../../lib/api/linkPreview";

const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

/** A page many people share, with the same byline its card has in a post. */
export default function TrendingLinkRow({ link }: { link: TrendingLink }) {
  const row = useRef<HTMLElement>(null);
  const card = useLinkPreview({ previewUrl: link.url, linkCard: cardOfTrend(link) }, row, "Discover").linkCard!;
  return (
    <article ref={row} className="border-b border-rule last:border-0">
      <a href={card.url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-3.5 px-3.5 pt-3.5 text-ink">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-mono text-[11px] uppercase tracking-[0.036em] text-ink2">{card.domain}</span>
          <span className="mt-1 line-clamp-3 font-serif text-[18px] font-semibold leading-[1.25] text-pretty">{card.title}</span>
          <span className="mt-2 inline-block rounded-full bg-chip px-2.5 py-1 text-[12px] leading-none text-ink2">Shared by {compact.format(link.people)} {link.people === 1 ? "person" : "people"} today</span>
        </span>
        {card.image && <LinkPreviewImage src={card.image} className="h-[88px] w-[88px] shrink-0 rounded-[10px] object-cover"/>}
      </a>
      <LinkAuthors link={card} inset="px-3.5"/>
    </article>
  );
}
