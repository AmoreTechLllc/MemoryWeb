import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { blursAuthor } from "../lib/moderationView";
import { openPost } from "../lib/nav";
import { lookData, postLook } from "../lib/quickLook";
import { coversPost, useKeywordFilter } from "../lib/useKeywordFilter";
import { wordsOf } from "../lib/replyContext";
import ReplyTo from "./ReplyTo";
import { hasPictures } from "../lib/shownMedia";
import { usePostWarnings } from "../lib/usePostWarnings";
import type { Post, QuotedPostRef } from "../lib/api/types";
import CompactMedia from "./CompactMedia";
import PostBody from "./PostBody";
import { HideAgain, LabelChip, LabelCover, LabelWhySheet } from "./ContentLabels";
import { KeywordFilterCover, KeywordFilterTag } from "./KeywordFilterCover";
import { CoveredText } from "./MediaCover";
import Avatar from "./ui/Avatar";
import Icon from "./ui/Icon";

/**
 * The post that another one quotes, in a card inside it. Its own warnings, labels and the reader's filters cover it
 * as they would anywhere else; the post around it has its own. A tap opens it.
 */
export default function QuotedPost({ quoted, context, className = "" }: { quoted: QuotedPostRef; context: string; className?: string }) {
  if (quoted.post) return <PostTile post={quoted.post} context={context} className={`rounded-[14px] border border-rule ${className}`} quoted />;
  return <div className={`flex items-center gap-2 rounded-[12px] border border-rule bg-chip/50 px-3.5 py-3 text-[13px] text-ink2 ${className}`}>
    <Icon name="eye-slash" size={15} className="shrink-0" /><Trans>The quoted post isn’t available</Trans>
  </div>;
}

/** A post in a small card. `story`: as on the cards of a trend, where the name stands over the address and the time. */
export function PostTile({ post, context, className, quoted = false, story = false }: { post: Post; context: string; className: string; quoted?: boolean; story?: boolean }) {
  const filter = useKeywordFilter(post, context);
  const warnings = usePostWarnings(post, filter?.action === "blur");
  const { view, labelOpen, cwHidden } = warnings;
  const [filterOpened, setFilterOpened] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);
  const filterCovers = coversPost(filter) && (!filterOpened || view.locked);
  const covered = warnings.covered || filterCovers;
  const cwOnCover = Boolean(post.cw) && warnings.kind !== null;
  const words = wordsOf(post);
  const look = lookData(postLook(post));
  const again = quoted ? t`Hide quoted post again` : t`Hide post again`;
  const type = `mt-2 line-clamp-6 text-[15px] leading-[1.42] text-ink text-pretty ${story ? "" : "font-serif tracking-[-0.005em]"}`;

  return (
    <div
      onClick={(event) => {
        // The post around it opens itself on a tap; this one opens the quoted post. Buttons and links do their own thing.
        event.stopPropagation();
        if ((event.target as HTMLElement).closest("button, a")) return;
        openPost(post);
      }}
      data-look={look}
      className={`cursor-pointer bg-surface px-3.5 py-3 text-ink ${className}`}
    >
      <button type="button" aria-label={quoted ? t`Open the quoted post by ${post.author.name}` : t`Open the post by ${post.author.name}`} onClick={() => openPost(post)} data-look={look} className="flex w-full min-w-0 items-center gap-2 text-left">
        <span className={`shrink-0 overflow-hidden rounded-full ${blursAuthor(post) ? "[&>img]:blur-[4px]" : ""}`}><Avatar name={post.author.name} src={post.author.avatar} size={story ? 34 : 22} /></span>
        {story ? <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-bold">{post.author.name}</span>
          <span className="block truncate font-mono text-[11px] text-ink2">{[post.author.handle === post.author.name ? "" : post.author.handle, post.when].filter(Boolean).join(" · ")}</span>
        </span> : <>
          <span className="min-w-0 shrink truncate text-[12.5px] font-bold">{post.author.name}</span>
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink2">{post.author.handle === post.author.name ? "" : post.author.handle}</span>
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink2">{post.when}</span>
        </>}
      </button>

      {warnings.covered && view.cover && <LabelCover view={view.cover} labels={post.labels} inset="mx-0" onShow={warnings.openLabel} onWhy={() => setWhyOpen(true)} />}
      {!warnings.covered && filter?.action === "tag" && <KeywordFilterTag filter={filter} className="mt-2" />}
      {!warnings.covered && filter && filterCovers && <KeywordFilterCover filter={filter} locked={view.locked} className="mt-2 w-full" onShow={() => setFilterOpened(true)} />}

      {!covered && post.live?.parentUri && <ReplyTo name={post.live.replyTo?.name} id={post.live.replyTo?.id} missing="another" className="mt-1.5" />}
      {!covered && <>
        {(view.cover ? [view.cover.reason, ...view.chips] : view.chips).map((reason) => (
          <LabelChip key={`${reason.kind}:${reason.labeler ?? ""}:${reason.label ?? ""}`} reason={reason} labels={post.labels} inset="mx-0" onClick={() => setWhyOpen(true)} />
        ))}
        {post.cw && (!cwOnCover || (warnings.cwByDefault && !cwHidden)) && (
          <div className="mt-2 flex items-center gap-2">
            <span className="min-w-0 flex-1 text-[13px] text-ink2"><Icon name="warning" size={12} className="mr-1.5 inline-block align-[-1px]" />{post.cw}</span>
            {!view.locked && !cwOnCover && <button type="button" aria-expanded={!cwHidden} onClick={warnings.toggleCw} className="shrink-0 rounded-full border border-rule px-3 py-1 text-[12px] font-semibold text-ink">{cwHidden ? t`Show more` : t`Show less`}</button>}
          </div>
        )}
        {cwHidden
          ? cwOnCover && <CoveredText text={words.text} onReveal={warnings.reveal} className="mt-2 font-serif text-[15px] leading-[1.42]" />
          : words.text && <PostBody translatable={Boolean(post.live)} brief={!post.cw} lang={post.live?.language} text={words.text} html={words.html} links={words.html ? undefined : words.textLinks} inset="mx-0" className={`${words.html ? "post-html" : "whitespace-pre-line"} ${type}`} />}
        {(!cwHidden || cwOnCover) && <CompactMedia item={post} warnings={warnings} keyword={filter?.word} onWhy={() => setWhyOpen(true)} />}
        {((warnings.canCover && !hasPictures(post)) || warnings.onlyWordsOpen) && <HideAgain inset="mx-0" label={again} onClick={warnings.cover} />}
      </>}
      {labelOpen && <HideAgain inset="mx-0" label={again} onClick={warnings.closeLabel} />}
      {whyOpen && <LabelWhySheet reasons={view.labels} labels={post.labels} unavailable={view.labelsUnavailable} onClose={() => setWhyOpen(false)} />}
    </div>
  );
}
