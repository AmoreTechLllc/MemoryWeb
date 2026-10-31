import { useState } from "react";
import ActionButton from "./ui/ActionButton";
import Avatar from "./ui/Avatar";
import Icon from "./ui/Icon";
import RepostButton from "./ui/RepostButton";
import type { Post } from "../lib/api/types";
import { useSavedPost } from "../lib/savedPosts";
import { isSettingEnabled } from "../lib/settings";
import { go } from "../lib/nav";

export default function PostCard({ post, onOpen }: { post: Post; onOpen: () => void }) {
  
  const [revealed, setRevealed] = useState(!post.cw || isSettingEnabled("expand-cw") || (post.cwKind === "spoiler" && isSettingEnabled("reveal-spoilers")));
  const [mediaShown, setMediaShown] = useState(!post.sensitive || isSettingEnabled("reveal-media"));
  const { saved, toggleSaved } = useSavedPost(post.id);
  const [liked, setLiked] = useState(false);
  const [mine, setMine] = useState<string | null>(null);

  const totalReactions =
    post.reactions.reduce((n, [, c]) => n + c, 0) + (mine ? 1 : 0) + (liked ? 1 : 0);
  const first = post.images?.[0];

  return (
    <article
      onClick={(e) => {
        // Taps on buttons do their own thing; anywhere else opens the thread
        if ((e.target as HTMLElement).closest("button")) return;
        onOpen();
      }}
      className="flex cursor-pointer gap-3 bg-surface px-4 py-3"
    >
      <Avatar name={post.author.name} src={post.author.avatar} size={40} />

      <div className="min-w-0 flex-1">
        <header className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <span className="truncate text-[15px] font-semibold">
                {post.author.name}
              </span>
              {post.author.verified && (
                <Icon
                  name="verified"
                  size={16}
                  filled
                  className="text-accent"
                />
              )}
            </div>
            <div className="truncate font-mono text-[11px] text-ink2">
              {post.author.handle}
            </div>
          </div>
          <span className="shrink-0 font-mono text-[11px] text-ink2">
            {post.when}
          </span>
        </header>

        {post.cw && (
          <div className="mt-2">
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
            <p className="mt-2 whitespace-pre-line font-serif text-[15px] leading-[1.45]">
              {post.text}
            </p>

            {first && (
              <div
                className="relative mt-3 overflow-hidden rounded-2xl bg-chip"
                style={{ aspectRatio: post.ratio ?? "4 / 3" }}
              >
                <img
                  src={first.src}
                  alt={post.alt ?? ""}
                  loading="lazy"
                  className={`h-full w-full object-cover ${mediaShown ? "" : "scale-110 blur-2xl"}`}
                />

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
                  <>
                    <span className="absolute inset-0 grid place-items-center">
                      <span className="grid h-12 w-12 place-items-center rounded-full bg-black/60 text-white">
                        <Icon name="play_arrow" size={28} filled />
                      </span>
                    </span>
                    {post.duration && (
                      <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white">
                        {post.duration}
                      </span>
                    )}
                  </>
                )}

                {mediaShown && post.kind === "gif" && (
                  <span className="absolute right-2 top-2 rounded-md bg-black/60 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white">
                    GIF
                  </span>
                )}

                {mediaShown && post.kind === "carousel" && post.images && (
                  <span className="absolute right-2 top-2 rounded-md bg-black/60 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white">
                    1 / {post.images.length}
                  </span>
                )}

                {mediaShown && post.alt && !isSettingEnabled("alt-always") && (
                  <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white">
                    ALT
                  </span>
                )}
              </div>
            )}

            {post.alt && isSettingEnabled("alt-always") && (
              <p className="mt-2 text-[13px] leading-[1.45] text-ink2"><span className="mr-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-ink">Alt</span>{post.alt}</p>
            )}

            {post.reactions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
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

        <div className="-ml-1 mt-2 flex items-center justify-between pr-2">
          <ActionButton
            icon="chat-teardrop-text"
            label="Reply"
            count={post.replies}
            onClick={() => go(`/compose/?replyTo=${encodeURIComponent(post.id)}`)}
          />
          <RepostButton onQuote={() => go(`/compose/?quoteTo=${encodeURIComponent(post.id)}`)} className="flex items-center gap-1.5 rounded-full py-1 pr-2 text-ink2 transition-opacity active:opacity-60" />
          <ActionButton
            icon="hand-heart"
            label="Like"
            count={totalReactions}
            active={liked}
            activeTone="love"
            onClick={() => setLiked(!liked)}
          />
          <ActionButton
            icon="bookmark"
            label="Save"
            active={saved}
            onClick={toggleSaved}
          />
          <ActionButton icon="dots-three" label="More" />
        </div>
      </div>
    </article>
  );
}

