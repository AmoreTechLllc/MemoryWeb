import { useState } from "react";
import type { Router } from "framework7/types";
import ActionButton from "../../components/ui/ActionButton";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import RepostButton from "../../components/ui/RepostButton";
import Screen from "../../components/Screen";
import { posts } from "../../mocks/posts";
import type { Post } from "../../lib/api/types";
import { go, goBack } from "../../lib/nav";
import { useSavedPost } from "../../lib/savedPosts";
import { isSettingEnabled } from "../../lib/settings";

function ThreadBody({ post }: { post: Post }) {
  const [revealed, setRevealed] = useState(!post.cw || isSettingEnabled("expand-cw") || (post.cwKind === "spoiler" && isSettingEnabled("reveal-spoilers")));
  const [mediaShown, setMediaShown] = useState(!post.sensitive || isSettingEnabled("reveal-media"));
  const { saved, toggleSaved } = useSavedPost(post.id);
  const [liked, setLiked] = useState(false);
  const [mine, setMine] = useState<string | null>(null);

  const totalReactions =
    post.reactions.reduce((n, [, c]) => n + c, 0) + (mine ? 1 : 0) + (liked ? 1 : 0);

  return (
    <>
      <article className="bg-surface px-5 pb-4 pt-4">
        {/* Author */}
        <div className="flex items-center gap-2.5">
          <Avatar name={post.author.name} src={post.author.avatar} size={40} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <span className="truncate text-[13px] font-bold">
                {post.author.name}
              </span>
              {post.author.verified && (
                <Icon
                  name="seal-check"
                  size={15}
                  filled
                  className="text-accent"
                />
              )}
            </div>
            <div className="truncate font-mono text-[11px] font-medium text-accent">
              {post.author.handle}
            </div>
          </div>
          <span className="font-mono text-[11px] text-ink2">{post.when}</span>
        </div>

        {/* Content warning */}
        {post.cw && (
          <div className="mt-4">
            <div className="min-w-0">
              <div className="mb-1 inline-flex items-center gap-1 rounded-full border border-[#d7a77e] bg-[#fbf2e9] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[#a65a2b] dark:border-[#795334] dark:bg-[#30241b] dark:text-[#e4ae7e]">
                <Icon name="warning" size={11} />
                {post.cwKind === "spoiler" ? "Spoiler" : "Content warning"}
                {post.cwSubject ? ` · ${post.cwSubject}` : ""}
              </div>
              <p className="text-sm font-medium">{post.cw}</p>
            </div>
            <button
              onClick={() => setRevealed(!revealed)}
              className="mt-2 inline-flex rounded-lg border border-rule bg-surface px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink"
            >
              {revealed ? "Show less" : "Show more"}
            </button>
          </div>
        )}

        {revealed && (
          <>
            <p className="mt-4 whitespace-pre-line font-serif text-[20px] leading-[1.5] tracking-[-0.005em] [text-wrap:pretty]">
              {post.text}
            </p>

            {/* Pictures: one fills the width, several slide sideways */}
            {post.images && post.images.length > 0 && (
              <div
                className="relative mt-4 overflow-hidden rounded-2xl bg-chip"
                style={{ aspectRatio: post.ratio ?? "4 / 3" }}
              >
                <div
                  className={`no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto ${
                    mediaShown ? "" : "scale-110 blur-2xl"
                  }`}
                >
                  {post.images.map((img, i) => (
                    <img
                      key={i}
                      src={img.src}
                      alt={post.alt ?? ""}
                      className="h-full w-full flex-none snap-center object-cover"
                    />
                  ))}
                </div>

                {!mediaShown && (
                  <button
                    onClick={() => setMediaShown(true)}
                    className="absolute inset-0 grid place-items-center bg-black/30 text-white"
                  >
                    <span className="rounded-2xl bg-black/60 px-4 py-2 text-center text-sm font-medium">
                      Sensitive
                      {post.sensitiveReason ? `: ${post.sensitiveReason}` : ""}
                      <span className="block font-mono text-[11px] uppercase tracking-wider">
                        Tap to show
                      </span>
                    </span>
                  </button>
                )}

                {mediaShown && post.kind === "video" && (
                  <span className="pointer-events-none absolute inset-0 grid place-items-center">
                    <span className="grid h-14 w-14 place-items-center rounded-full bg-black/60 text-white">
                      <Icon name="play" size={32} filled />
                    </span>
                  </span>
                )}
                {mediaShown && post.alt && !isSettingEnabled("alt-always") && (
                  <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white">
                    ALT
                  </span>
                )}
              </div>
            )}

            {/* Alt text, written out */}
            {post.alt && (mediaShown || isSettingEnabled("alt-always")) && (
              <p className="mt-2 text-[13px] leading-[1.45] text-ink2">
                <span className="mr-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-ink">
                  Alt
                </span>
                {post.alt}
              </p>
            )}

            {post.reactions.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {post.reactions.map(([emoji, count]) => {
                  const active = mine === emoji;
                  return (
                    <button
                      key={emoji}
                      onClick={() => setMine(active ? null : emoji)}
                      className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-sm transition-opacity active:opacity-60 ${
                        active ? "bg-accent/15 text-accent" : "bg-chip text-ink"
                      }`}
                    >
                      <span>{emoji}</span>
                      <span className="font-mono text-[11px] tabular-nums">
                        {count + (active ? 1 : 0)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {post.cw && revealed && (
          <button
            onClick={() => setRevealed(false)}
            className="mt-2 flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-wider text-ink2"
          >
            <Icon name="eye-slash" size={13} />
            Hide post again
          </button>
        )}

        {/* Actions */}
        <div className="-ml-1 mt-4 flex items-center justify-between border-t border-hair pr-2 pt-3">
          <ActionButton
            icon="chat-teardrop-text"
            label="Reply"
            count={post.replies}
            onClick={() => go(`/compose/?replyTo=${encodeURIComponent(post.id)}`)}
          />
          <RepostButton onQuote={() => go(`/compose/?quoteTo=${encodeURIComponent(post.id)}`)} className="flex items-center gap-1.5 rounded-full py-1 pr-2 text-ink2 transition-opacity active:opacity-60" />
          <ActionButton
            icon="hand-heart"
            label="React"
            count={totalReactions}
            active={liked}
            activeTone="love"
            onClick={() => setLiked(!liked)}
          />
          <ActionButton
            icon="bookmark-simple"
            label="Save"
            active={saved}
            onClick={toggleSaved}
          />
          <ActionButton icon="dots-three" label="More" />
        </div>
      </article>

      {/* Replies */}
      <section>
        <div className="flex flex-col gap-1.5 px-5 pb-3.5 pt-4">
          <span className="font-mono text-[11px] uppercase tracking-[0.05em] text-ink2">
            Replies · {post.replies}
          </span>
          {post.summary && (
            <p className="text-[13px] leading-[1.55] opacity-85 [text-wrap:pretty]">
              {post.summary}
            </p>
          )}
        </div>

        {post.thread.length > 0 ? (
          <div className="flex flex-col gap-px border-y border-rule bg-rule">
            {post.thread.map((r, i) => (
              <div key={i} className="bg-surface px-5 py-3.5">
                <div className="flex items-center gap-[9px]">
                  <Avatar name={r.who} size={30} />
                  <span className="flex-1 truncate text-[12.5px] font-bold">
                    {r.who}
                  </span>
                  {r.best && (
                    <span className="rounded-[5px] border border-accent px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-accent">
                      Best reply
                    </span>
                  )}
                  <span className="font-mono text-[11px] text-ink2">
                    {r.when}
                  </span>
                </div>
                <p className="mt-2.5 font-serif text-base leading-[1.48] opacity-90 [text-wrap:pretty]">
                  {r.text}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-5 pb-2 text-sm text-ink2">No replies yet.</p>
        )}

        <button type="button" onClick={() => go(`/compose/?replyTo=${encodeURIComponent(post.id)}`)} className="mx-5 mt-4 flex w-[calc(100%-40px)] items-center gap-3 rounded-full border border-rule bg-surface px-4 py-3 text-left">
          <Avatar name="You" size={28} />
          <span className="flex-1 font-serif text-[15.5px] text-ink2">
            Reply in this thread
          </span>
          <Icon name="pencil-simple-line" size={18} className="text-ink2" />
        </button>

        <p className="px-5 pb-6 pt-3.5 font-mono text-[11px] leading-[1.7] tracking-[0.032em] text-ink2">
          Showing {post.thread.length} of {post.replies} replies
        </p>
      </section>
    </>
  );
}

type ThreadPageProps = {
  f7route: Router.Route;
};

// Framework7 hands every routed page `f7route` (the address details) and
// `f7router` (to go back). They replace useParams and useNavigate.
export default function ThreadPage({ f7route }: ThreadPageProps) {
  const post = posts.find((p) => p.id === f7route.params.id);
  // If opened directly (nothing to go back to), return Home.
  const close = () => goBack("/");

  return (
    <Screen ownHeader>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 mx-auto h-0 max-w-[480px]">
        <button
          type="button"
          onClick={close}
          aria-label="Close post"
          className="pointer-events-auto absolute right-4 top-[calc(env(safe-area-inset-top)+14px)] grid h-[30px] w-[30px] place-items-center rounded-full bg-chip text-ink transition-opacity active:opacity-70"
        >
          <Icon name="x" size={14} />
        </button>
      </div>

      {post ? (
        <ThreadBody key={post.id} post={post} />
      ) : (
        <p className="px-5 py-10 text-ink2">That post could not be found.</p>
      )}
    </Screen>
  );
}
