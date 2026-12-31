import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useContext, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "./ui/Icon";
import { addModeration } from "../lib/api/moderation";
import { sendFeedFeedback } from "../lib/api/feeds";
import { fetchFeatured, setPinned } from "../lib/api/featured";
import { MemoryApiRequestError } from "../lib/api/client";
import { deletePost } from "../lib/api/publish";
import { FeedTakingFeedback, OwnFeedOnScreen } from "../lib/feedFeedback";
import { tagsOf } from "../lib/feedPeople";
import { openFeedSheet } from "../lib/feedSheet";
import { closeMediaOf } from "../lib/miniPlayer";
import { go, postPage } from "../lib/nav";
import { openLook, postLook } from "../lib/quickLook";
import { openReport, postReport } from "../lib/report";
import { readApiSession } from "../lib/api/session";
import type { Post } from "../lib/api/types";
import { webAddress } from "../lib/share";
import { toast } from "../lib/toast";

function isOwn(post: Post): boolean {
  const user = readApiSession()?.user;
  const uri = post.live?.uri;
  if (!user || !uri) return false;
  return uri.startsWith(`${user.webId}/`) || (Boolean(user.atprotoDid) && uri.startsWith(`at://${user.atprotoDid}/`));
}

const ROW = "flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium hover:bg-chip";
const DANGER = "text-[#c8412a]";

/** The ⋯ button of a post and its menu: more or less like it (in a feed that takes that), why it is in a feed of their own and what doesn't belong there, add to a feed, with `repost` (for a reply, which has no button for it) repost and quote, then share, copy link, mute the author and report it, or edit and delete the person's own post. */
export default function PostMenu({ post, size, className, quickLook = false, onDeleted, repost }: { post: Post; size: number; className: string; quickLook?: boolean; onDeleted?: () => void; repost?: { reposted: boolean; onRepost: () => void; onQuote: () => void } }) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const { live } = post;
  const feed = useContext(FeedTakingFeedback);
  const ownFeed = useContext(OwnFeedOnScreen);
  const author = post.author.id;
  const report = postReport(post);
  const close = () => {
    setOpen(false);
    setConfirming(false);
  };

  const page = (uri: string) => live?.elsewhere ?? webAddress(uri);
  const share = async (uri: string) => {
    close();
    try {
      await navigator.share({ url: page(uri) });
    } catch {
      // Closed without sharing.
    }
  };
  const tellFeed = async (uri: string, event: "more" | "less") => {
    close();
    try {
      const status = await sendFeedFeedback(uri, post, event);
      toast(status === "refused" ? t`This feed doesn’t take feedback from your account` : status !== "sent" ? t`The feed didn’t answer. Try again.` : event === "more" ? t`The feed knows you want more like this` : t`The feed knows you want less like this`);
    } catch {
      toast(t`The feed could not be told. Try again.`);
    }
  };
  const copy = async (uri: string) => {
    close();
    try {
      await navigator.clipboard.writeText(page(uri));
      toast(t`Link copied`);
    } catch {
      toast(t`Could not copy the link`);
    }
  };
  const mute = async (id: string) => {
    close();
    try {
      await addModeration("mute", { subjectId: id, protocol: id.startsWith("did:") ? "atproto" : "activitypub", private: false });
      closeMediaOf({ authors: [id] });
      toast(t`Muted ${post.author.name}`);
    } catch {
      toast(t`That account could not be muted. Try again.`);
    }
  };
  /** Whether this post of theirs is pinned, asked when the menu opens; null until known. */
  const [pinned, setPinnedState] = useState<boolean | null>(null);
  // Pins are the Pod's: a post written on Bluesky, or its Bluesky copy, has none there.
  const canPin = Boolean(live) && live?.source === "activitypub" && isOwn(post);
  const askPinned = () => {
    const me = readApiSession()?.user.webId;
    if (!canPin || !me || !live) return;
    setPinnedState(null);
    fetchFeatured(me).then(({ pinned: pins }) => setPinnedState(pins.some(({ id }) => id === live.uri))).catch(() => undefined);
  };
  const pin = async (uri: string, on: boolean) => {
    close();
    try {
      await setPinned(uri, on);
      toast(on ? t`Pinned to your profile` : t`Unpinned from your profile`);
    } catch (error) {
      toast(error instanceof MemoryApiRequestError && error.status === 422 ? error.message : t`The pin couldn’t be changed. Try again.`);
    }
  };
  const remove = async (uri: string) => {
    setBusy(true);
    try {
      await deletePost(uri);
      close();
      closeMediaOf({ page: postPage(post) });
      toast(t`Post deleted`);
      onDeleted?.();
    } catch {
      toast(t`The post could not be deleted. Try again.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label={t`More`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          if (!live) return;
          setOpen(true);
          askPinned();
        }}
        className={className}
      >
        <Icon name="dots-three" size={size} />
      </button>
      {open && live && createPortal(
        <div
          className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/30 md:items-center md:px-4 md:bg-black/40"
          onClick={(event) => {
            event.stopPropagation();
            if (!busy) close();
          }}
        >
          <div
            role="menu"
            aria-label={t`Post options`}
            onClick={(event) => event.stopPropagation()}
            className="absolute bottom-[calc(env(safe-area-inset-bottom)+10px)] left-[10px] right-[10px] flex flex-col overflow-hidden rounded-2xl border border-rule bg-surface p-1 text-ink shadow-[0_20px_44px_rgba(20,16,12,.26)] md:static md:mx-auto md:w-[360px] md:max-w-[calc(100%-32px)]"
          >
            {confirming ? (
              <>
                <p className="px-3 pb-1 pt-2.5 text-[13px] leading-[1.45] text-ink2"><Trans>Delete this post everywhere? This can’t be undone.</Trans></p>
                <button type="button" role="menuitem" disabled={busy} onClick={() => void remove(live.uri)} className={`${ROW} ${DANGER} disabled:opacity-60`}>
                  <Icon name="trash" size={17} />
                  {busy ? t`Deleting…` : t`Delete post`}
                </button>
                <button type="button" role="menuitem" disabled={busy} onClick={close} className={ROW}>
                  <Icon name="x" size={17} />
                  <Trans>Keep it</Trans>
                </button>
              </>
            ) : (
              <>
                {feed && live.source === "atproto" && (["more", "less"] as const).map((event) => (
                  <button key={event} type="button" role="menuitem" onClick={() => void tellFeed(feed, event)} className={ROW}>
                    <Icon name={event === "more" ? "plus" : "minus"} size={17} />
                    {event === "more" ? t`More like this` : t`Less like this`}
                  </button>
                ))}
                {repost && (
                  <>
                    <button type="button" role="menuitem" onClick={() => { close(); repost.onRepost(); }} className={ROW}>
                      <Icon name="repeat" size={17} />
                      {repost.reposted ? t`Undo repost` : t`Repost`}
                    </button>
                    <button type="button" role="menuitem" onClick={() => { close(); repost.onQuote(); }} className={ROW}>
                      <Icon name="quotes" size={17} />
                      <Trans>Quote</Trans>
                    </button>
                  </>
                )}
                {/* Also for those who can't hold down or Shift-click. */}
                {quickLook && (
                  <button type="button" role="menuitem" onClick={() => { close(); openLook(postLook(post)); }} className={ROW}>
                    <Icon name="eye" size={17} />
                    <Trans>Quick look</Trans>
                  </button>
                )}
                {typeof navigator.share === "function" && (
                  <button type="button" role="menuitem" onClick={() => void share(live.uri)} className={ROW}>
                    <Icon name="export" size={17} />
                    <Trans>Share…</Trans>
                  </button>
                )}
                <button type="button" role="menuitem" onClick={() => void copy(live.uri)} className={ROW}>
                  <Icon name="link" size={17} />
                  <Trans>Copy link</Trans>
                </button>
                {author && readApiSession() && (
                  <button type="button" role="menuitem" onClick={() => { close(); openFeedSheet({ kind: "add", person: post.author, tags: tagsOf(post) }); }} className={ROW}>
                    <Icon name="plus" size={17} />
                    <Trans>Add to a feed</Trans>
                  </button>
                )}
                {author && readApiSession() && (
                  <button type="button" role="menuitem" onClick={() => { close(); openFeedSheet({ kind: "list", person: post.author }); }} className={ROW}>
                    <Icon name="list-bullets" size={17} />
                    <Trans>Add to a list</Trans>
                  </button>
                )}
                {ownFeed && post.hereFor && (
                  <>
                    <button type="button" role="menuitem" onClick={() => { close(); openFeedSheet({ kind: "out", post, feed: ownFeed }); }} className={ROW}>
                      <Icon name="prohibit" size={17} />
                      <Trans>Doesn’t belong here</Trans>
                    </button>
                    <button type="button" role="menuitem" onClick={() => { close(); openFeedSheet({ kind: "why", post, feed: ownFeed }); }} className={ROW}>
                      <Icon name="info" size={17} />
                      <Trans>Why am I seeing this?</Trans>
                    </button>
                  </>
                )}
                {isOwn(post) && !live.article && (
                  <button type="button" role="menuitem" onClick={() => { close(); go(`/compose/?edit=${encodeURIComponent(live.uri)}`); }} className={ROW}>
                    <Icon name="pencil-simple-line" size={17} />
                    <Trans>Edit post</Trans>
                  </button>
                )}
                {canPin && (
                  <button type="button" role="menuitem" disabled={pinned === null} onClick={() => void pin(live.uri, !pinned)} className={`${ROW} disabled:opacity-60`}>
                    <Icon name="push-pin" size={17} />
                    {pinned ? t`Unpin from profile` : t`Pin to profile`}
                  </button>
                )}
                {isOwn(post) ? (
                  <button type="button" role="menuitem" onClick={() => setConfirming(true)} className={`${ROW} ${DANGER}`}>
                    <Icon name="trash" size={17} />
                    <Trans>Delete post</Trans>
                  </button>
                ) : (
                  <>
                    {author && (
                      <button type="button" role="menuitem" onClick={() => void mute(author)} className={ROW}>
                        <Icon name="eye-slash" size={17} />
                        <Trans>Mute {post.author.name}</Trans>
                      </button>
                    )}
                    {report && (
                      <button type="button" role="menuitem" onClick={() => { close(); openReport(report); }} className={`${ROW} ${DANGER}`}>
                        <Icon name="warning" size={17} />
                        {report.what === "comment" ? t`Report comment` : t`Report post`}
                      </button>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
