import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { fetchThreadPage, rememberedPost } from "../lib/api/feed";
import type { Post } from "../lib/api/types";
import { matchedKeywordFilter } from "../lib/keywordFilters";
import { blursAuthor, withoutSpoilers } from "../lib/moderationView";
import { openPost } from "../lib/nav";
import { lookData } from "../lib/quickLook";
import { wordsOf } from "../lib/replyContext";
import Avatar from "./ui/Avatar";

/** Whether the post's words may show here, where nothing can cover them. */
const plain = (post: Post, context: string) =>
  !post.cw && !post.sensitive && (!post.moderation?.action || post.moderation.action === "none") && !matchedKeywordFilter(post, context);

/** The post that an opened reply answers, in short, so that the conversation can be followed up; a tap opens it. */
export default function PostAbove({ uri, context }: { uri: string; context: string }) {
  const [post, setPost] = useState<Post | null>(() => rememberedPost(uri) ?? null);
  const known = post !== null;
  useEffect(() => {
    if (known) return;
    const stop = new AbortController();
    // Without it the reply still says whom it answers.
    fetchThreadPage(uri, undefined, stop.signal).then(({ root }) => { if (!stop.signal.aborted && root) setPost(root); }, () => undefined);
    return () => stop.abort();
  }, [uri, known]);
  if (!post || matchedKeywordFilter(post, context)?.action === "drop") return null;
  const words = plain(post, context) ? withoutSpoilers(wordsOf(post).text) : "";
  return (
    <button type="button" onClick={() => openPost(post)} data-look={lookData({ kind: "post", uri })} className="relative flex w-full items-start gap-2.5 bg-surface px-5 pb-1 pt-4 text-left transition-opacity active:opacity-60">
      <span className="flex w-10 shrink-0 justify-center self-stretch">
        <span className="flex flex-col items-center">
          <span className={`overflow-hidden rounded-full ${blursAuthor(post) ? "[&>img]:blur-[5px]" : ""}`}><Avatar name={post.author.name} src={post.author.avatar} size={28} /></span>
          <span className="mt-1 min-h-2 w-0.5 flex-1 rounded-full bg-rule" />
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-baseline gap-1.5"><span className="truncate text-[13px] font-bold">{post.author.name}</span><span className="ml-auto shrink-0 font-mono text-[11px] text-ink2">{post.when}</span></span>
        <span className="line-clamp-2 text-[14px] leading-[1.4] text-ink2">{words || <Trans>Open the post this answers</Trans>}</span>
      </span>
    </button>
  );
}
