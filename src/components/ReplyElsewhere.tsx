import { Trans } from "@lingui/react/macro";
import Icon from "./ui/Icon";

/** For a post of a community on ATProto (see `live.elsewhere`): its comments and votes are kept there, so that is where to answer it. */
export default function ReplyElsewhere({ url, size, className = "" }: { url: string; size: number; className?: string }) {
  return <a href={url} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()} className={`flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-ink2 ${className}`}><Icon name="chat-teardrop-text" size={size}/><Trans>Comment on Coves</Trans><Icon name="arrow-up-right" size={13}/></a>;
}
