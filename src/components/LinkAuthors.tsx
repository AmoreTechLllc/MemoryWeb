import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { personPath } from "../lib/api/accounts";
import { useFollowState } from "../lib/api/follows";
import { linkPath } from "../lib/api/linkConversation";
import { toggleFollow } from "../lib/api/pageAuthors";
import { readApiSession } from "../lib/api/session";
import type { LinkCard, PageAuthor } from "../lib/api/types";
import { go } from "../lib/nav";
import { lookData } from "../lib/quickLook";
import Avatar from "./ui/Avatar";
import Icon from "./ui/Icon";

/** Marks an account as an author of the linked page: in the card's byline, and by their name in the replies. */
export function AuthorTag({ label = t`Author` }: { label?: string }) {
  return <span className="flex-none rounded-full border border-accent bg-chip px-1.5 py-px font-mono text-[11px] uppercase leading-[1.2] tracking-[0.036em] text-[#5f5a50] dark:text-[#c9c2b6]">{label}</span>;
}

/** An account with its part in the page, and a button to follow it. */
export function AuthorRow({ author, second = false, label: part = second ? "Co-author" : t`Author` }: { author: PageAuthor; second?: boolean; label?: string }) {
  const state = useFollowState(author);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const on = state.following || state.requested;
  const status = failed ? t`That didn't go through. Try again.` : state.requested ? t`Request pending` : author.locked && !state.following && !author.isSelf ? t`Approves followers` : "";
  const label = state.requested ? t`Cancel follow request to` : state.following ? t`Unfollow` : author.locked ? t`Request to follow` : t`Follow`;
  const press = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await toggleFollow(author, state);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`flex items-center gap-2.5 px-3 py-2.5 ${second ? "border-t border-hair" : ""}`}>
      <button type="button" aria-label={t`Open ${author.name}'s profile`} onClick={(event) => { event.stopPropagation(); go(readApiSession() ? personPath(author.id) : "/activity/profile/"); }} data-look={lookData({ kind: "person", id: author.id })} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
        <Avatar name={author.name} src={author.avatar} size={32} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 flex-wrap items-center gap-x-[5px] gap-y-[3px]">
            <span className="max-w-full truncate text-[12.5px] font-bold tracking-[-0.008em]">{author.name}</span>
            <Icon name="globe-simple" size={12} className="flex-none text-ink2" />
            <AuthorTag label={part} />
          </span>
          <span className="truncate font-mono text-[11px] tracking-[0.014em] text-ink2">{author.handle}</span>
          {status && <span role={failed ? "alert" : undefined} className="text-[11px] leading-[1.35] text-ink2">{status}</span>}
        </span>
      </button>
      {!author.isSelf && (
        <button type="button" aria-label={`${label} ${author.name}`} aria-pressed={on} disabled={busy} onClick={(event) => { event.stopPropagation(); void press(); }}
          className={`grid h-[38px] w-[38px] flex-none place-items-center rounded-full border transition-colors disabled:opacity-60 ${state.requested ? "border-current bg-amber-600/15 text-amber-700 dark:text-amber-400" : state.following ? "border-current bg-emerald-600/15 text-emerald-700 dark:text-emerald-400" : "border-rule bg-surface text-ink"}`}>
          <Icon name={state.requested ? "hourglass" : state.following ? "check" : "user-plus"} size={16} />
        </button>
      )}
    </div>
  );
}

/** Who made the linked page: the accounts that confirm it, else the plain name the page gives, else nothing. */
export default function LinkAuthors({ link, inset }: { link: LinkCard; inset: string }) {
  if (link.authors?.length) {
    return <div className="mt-[11px] border-t border-rule bg-tint">{link.authors.map((author, index) => <AuthorRow key={author.id} author={author} second={index > 0} />)}</div>;
  }
  return link.authorName ? <p className={`pb-3 pt-2 text-[12px] text-ink2 ${inset}`}><Trans>By {link.authorName}</Trans></p> : <div className="h-3" />;
}

/** Opens the page about a link: everyone talking about it, whatever post it was found in. */
export function TalkRow({ url, inset }: { url: string; inset: string }) {
  if (!readApiSession()) return null;
  return (
    <button type="button" onClick={(event) => { event.stopPropagation(); go(linkPath(url)); }} className={`flex min-h-[40px] w-full items-center gap-2 border-t border-rule text-left text-[12.5px] font-semibold text-ink2 ${inset}`}>
      <Icon name="chat-teardrop-dots" size={15}/><span className="min-w-0 flex-1 truncate"><Trans>Who’s talking about this</Trans></span><Icon name="caret-right" size={12}/>
    </button>
  );
}
