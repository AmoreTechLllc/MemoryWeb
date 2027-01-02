import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import type { AnsweredPostRef, ModerationReason, Post, PostLabel } from "../lib/api/types";
import { useLabelText } from "../lib/contentLabelHooks";
import { blursAuthor, withoutSpoilers } from "../lib/moderationView";
import { openPost } from "../lib/nav";
import { lookData, postLook } from "../lib/quickLook";
import { wordsOf } from "../lib/replyContext";
import { isReportCover } from "../lib/keywordFilters";
import { enoughToTranslate } from "../lib/translation/languages";
import { useCheckNow } from "../lib/mediaChecks";
import { useKeywordFilter } from "../lib/useKeywordFilter";
import { usePostWarnings } from "../lib/usePostWarnings";
import InYourLanguage from "./InYourLanguage";
import Picture from "./Picture";
import Avatar from "./ui/Avatar";
import Icon from "./ui/Icon";

/**
 * Where it stands. On a page or in a card a line leads from it to the reply under it; `small` is for a card of fixed
 * height, `dark` for over a picture.
 */
type Place = "page" | "card" | "small" | "dark";

const LOOKS: Record<Place, { box: string; rail: string; avatar: number; lines: string; soft: string; line: string }> = {
  page: { box: "bg-surface px-5 pb-1 pt-4", rail: "w-10", avatar: 28, lines: "line-clamp-3", soft: "text-ink2", line: "bg-rule" },
  card: { box: "px-5 pt-[14px]", rail: "w-[34px]", avatar: 26, lines: "line-clamp-3", soft: "text-ink2", line: "bg-rule" },
  small: { box: "", rail: "w-[34px]", avatar: 22, lines: "line-clamp-2", soft: "text-ink2", line: "bg-rule" },
  dark: { box: "pointer-events-auto text-white", rail: "w-8", avatar: 22, lines: "line-clamp-2", soft: "text-white/80", line: "bg-white/30" },
};

type Props = { answered: AnsweredPostRef; context: string; place: Place; onOpen?: (post: Post) => void };

/** The post that a reply answers, in short, above the reply; or why it isn't shown. A tap opens it. */
export default function PostAbove({ answered, ...rest }: Props) {
  return answered.post
    ? <Above key={answered.uri} post={answered.post} {...rest} />
    : <Missing hidden={answered.hidden} place={rest.place} />;
}

function Missing({ hidden, place }: { hidden: AnsweredPostRef["hidden"]; place: Place }) {
  const { box, soft } = LOOKS[place];
  const title = hidden?.title;
  return (
    <div className={`flex min-w-0 items-start gap-2 text-[12.5px] leading-[1.4] ${box} ${soft}`}>
      <Icon name="eye-slash" size={14} className="mt-0.5 shrink-0" />
      <span className="line-clamp-3 min-w-0 [overflow-wrap:anywhere]">
        {hidden?.reason === "muted" ? <Trans>This answers a post by someone you muted</Trans>
          : hidden?.reason === "filter" ? (title ? <Trans>The post this answers is hidden by your keyword filter “{title}”</Trans> : <Trans>The post this answers is hidden by your keyword filter</Trans>)
          : hidden?.reason === "settings" ? <Trans>The post this answers is hidden by your content settings</Trans>
          : <Trans>The post this answers isn’t available</Trans>}
      </span>
    </div>
  );
}

function LabelName({ reason, labels }: { reason: ModerationReason; labels?: PostLabel[] }) {
  return <>{useLabelText(reason, labels).name}</>;
}

function Above({ post, context, place, onOpen = openPost }: Omit<Props, "answered"> & { post: Post }) {
  const filter = useKeywordFilter(post, context);
  const warnings = usePostWarnings(post, filter?.action === "blur");
  const { view, covered, cwHidden } = warnings;
  useCheckNow(post.mediaCheck);
  const [filterOpened, setFilterOpened] = useState(false);
  if (filter?.action === "drop") return <Missing hidden={{ reason: "filter", title: filter.word }} place={place} />;

  const look = LOOKS[place];
  const filterCovers = filter?.action === "warn" && (!filterOpened || view.locked);
  const held = covered || filterCovers || cwHidden;
  const locked = covered ? view.cover?.noOverride : view.locked;
  // One warning at a time, as the post itself has them.
  const show = covered ? warnings.openLabel : filterCovers ? () => setFilterOpened(true) : warnings.reveal;
  const words = held ? "" : withoutSpoilers(wordsOf(post).text) || post.linkCard?.title;
  const picture = held || warnings.coverOn ? undefined : post.images?.[0]?.src ?? post.video?.poster;

  return (
    <div
      onClick={(event) => {
        // The reply under it opens itself on a tap; this opens the post above. Buttons do their own thing.
        event.stopPropagation();
        if (!(event.target as HTMLElement).closest("button, a")) onOpen(post);
      }}
      data-look={lookData(postLook(post))}
      className={`flex w-full min-w-0 cursor-pointer items-start gap-2.5 text-left ${filter?.action === "dim" ? "opacity-50" : ""} ${look.box}`}
    >
      <span className={`flex shrink-0 flex-col items-center self-stretch ${look.rail}`}>
        <span className={`overflow-hidden rounded-full ${blursAuthor(post) ? "[&>img]:blur-[5px]" : ""}`}><Avatar name={post.author.name} src={post.author.avatar} size={look.avatar} /></span>
        <span className={`mt-1 min-h-2 w-0.5 flex-1 rounded-full ${look.line}`} />
      </span>
      <span className="min-w-0 flex-1">
        <button type="button" aria-label={t`Open the post by ${post.author.name} that this answers`} onClick={() => onOpen(post)} className="flex w-full min-w-0 items-baseline gap-1.5 text-left">
          {/* The handle under the name, as on the reply itself (design: handleLayout "stacked"). */}
          <span className="flex min-w-0 flex-col gap-px">
            <span className="truncate text-[13px] font-bold">{post.author.name}</span>
            <span className={`truncate font-mono text-[11px] tracking-[0.005em] ${place === "dark" ? look.soft : "text-accent-ico"}`}>{post.author.handle}</span>
          </span>
          <span className={`ml-auto shrink-0 font-mono text-[11px] ${look.soft}`}>{post.when}</span>
        </button>
        {held ? (
          <span className={`mt-0.5 flex min-w-0 items-center gap-2 text-[13px] leading-[1.4] ${look.soft}`}>
            <Icon name={filterCovers && !covered ? "eye-slash" : "warning"} size={13} className="shrink-0" />
            <span className="line-clamp-2 min-w-0 flex-1 [overflow-wrap:anywhere]">
              {covered && view.cover ? <LabelName reason={view.cover.reason} labels={post.labels} />
                : filterCovers ? isReportCover(filter) ? <Trans>You reported this</Trans> : <><Trans>Hidden by your keyword filter</Trans> · {filter.word}</>
                : post.cw}
            </span>
            {!locked && <button type="button" onClick={show} className="-my-1.5 min-h-9 shrink-0 px-1 text-[12.5px] font-semibold underline underline-offset-2"><Trans>Show</Trans></button>}
          </span>
        ) : (
          <span className={`whitespace-pre-line text-[14px] leading-[1.4] [overflow-wrap:anywhere] ${look.lines} ${look.soft}`}>{!words ? <Trans>Open the post this answers</Trans>
            : post.live && !post.cw && enoughToTranslate(words) ? <InYourLanguage text={words} lang={post.live.language} /> : words}</span>
        )}
      </span>
      {picture && <span className={`shrink-0 overflow-hidden rounded-lg bg-chip ${place === "small" ? "h-11 w-11" : "h-14 w-14"}`}><Picture src={picture} alt={post.images?.[0]?.alt ?? post.alt ?? ""} loading="lazy" className="h-full w-full object-cover" /></span>}
    </div>
  );
}
