import { Plural } from "@lingui/react/macro";
import { useRef } from "react";
import Coverage from "../../components/Coverage";
import { EntityChips } from "../../components/Entities";
import LinkAuthors from "../../components/LinkAuthors";
import LinkPreviewImage from "../../components/LinkPreviewImage";
import LinkPlayButton from "../../components/LinkPlayButton";
import Icon from "../../components/ui/Icon";
import { cardOfTrend, type TrendingLink } from "../../lib/api/explore";
import { linkLoads, linkPath } from "../../lib/api/linkConversation";
import { prefetchKept } from "../../lib/api/kept";
import { useLinkPreview } from "../../lib/api/linkPreview";
import { go } from "../../lib/nav";
import { compact } from "../../lib/i18n/format";


/** A page many people share, with the same byline its card has in a post. */
export default function TrendingLinkRow({ link }: { link: TrendingLink }) {
  const row = useRef<HTMLElement>(null);
  const card = useLinkPreview({ previewUrl: link.url, linkCard: cardOfTrend(link) }, row, "Discover").linkCard!;
  return (
    <article ref={row} className="relative border-b border-rule last:border-0">
      <a href={card.url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-3.5 px-3.5 pt-3.5 text-ink">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-mono text-[11px] uppercase tracking-[0.036em] text-ink2">{card.domain}</span>
          <span className="mt-1 line-clamp-3 font-serif text-[18px] font-semibold leading-[1.25] text-pretty">{card.title}</span>
        </span>
        {card.image && <LinkPreviewImage src={card.image} className="h-[88px] w-[88px] shrink-0 rounded-[10px] object-cover"/>}
      </a>
      <LinkPlayButton link={card} by={card.domain} page={linkPath(link.url)} className="!left-auto right-3.5 top-3.5 h-[88px] w-[88px]"/>
      <button type="button" onPointerDown={() => prefetchKept([linkLoads.conversation(link.url)])} onClick={() => go(linkPath(link.url))} className="mx-3.5 mt-2 inline-flex max-w-[calc(100%-28px)] text-left min-h-[36px] items-center gap-1.5 rounded-full bg-chip px-3 text-[12.5px] font-semibold leading-none text-ink">
        <Plural value={link.people} one={`Shared by ${compact.format(link.people)} person today`} other={`Shared by ${compact.format(link.people)} people today`}/><Icon name="caret-right" size={12}/>
      </button>
      <EntityChips names={link.names} inset="px-3.5"/>
      <LinkAuthors link={card} inset="px-3.5"/>
      <Coverage pages={link.coverage}/>
    </article>
  );
}
