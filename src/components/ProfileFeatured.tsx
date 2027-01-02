import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import Icon from "./ui/Icon";
import type { FeaturedTag } from "../lib/api/featured";
import type { Post } from "../lib/api/types";
import { cssImage } from "../lib/cssImage";
import { matchedKeywordFilter } from "../lib/keywordFilters";
import { useAllChecked } from "../lib/mediaChecks";
import { moderationView, withoutSpoilers } from "../lib/moderationView";
import { openPost, openTag } from "../lib/nav";
import { lookData, postLook } from "../lib/quickLook";
import { getPlatform } from "../lib/platform";
import { useSettingEnabled } from "../lib/settings";
import { lineOf } from "../lib/replyContext";
import { coversPost } from "../lib/useKeywordFilter";
import { postCount, replyCount } from "../lib/i18n/counts";
import { formatLocale } from "../lib/i18n/format";

/** Cut at a whole character, not inside an emoji. */
const cut = (text: string, max: number) => {
  const letters = [...text];
  return letters.length > max ? `${letters.slice(0, max - 1).join("").trimEnd()}…` : text;
};

/** The hashtags an account features; a tap shows its posts with that one, a second tap all of them again (design: Paper v3). */
export function FeaturedTagStrip({ tags, picked, onPick }: { tags: FeaturedTag[]; picked: string | null; onPick: (tag: string | null) => void }) {
  if (!tags.length) return null;
  const radius = getPlatform() === "ios" ? "rounded-[14px]" : "rounded-2xl";
  return (
    <div role="group" aria-label={t`Featured hashtags`} className="mt-[18px] flex gap-2 overflow-x-auto border-y border-rule bg-tint px-5 py-3.5 scrollbar-none">
      {tags.map(({ name, posts }) => {
        const on = picked === name;
        return (
          <button key={name} type="button" aria-pressed={on} onClick={() => onPick(on ? null : name)} className={`flex min-h-11 max-w-[240px] flex-none flex-col items-start justify-center gap-[3px] border px-[13px] py-[9px] text-left transition-transform ${radius} ${on ? "scale-[1.03] border-accent bg-accent text-[#fffefb]" : "border-rule bg-surface text-ink"}`}>
            <span className="max-w-full truncate text-[13px] font-semibold">#{name}</span>
            {posts !== null && <span className={`font-mono text-[11px] ${on ? "" : "text-ink2"}`}>{postCount(posts)}</span>}
          </button>
        );
      })}
    </div>
  );
}

const SMALL = "min-h-9 flex-none rounded-full border border-rule px-[11px] text-[11px] font-semibold text-ink2";

/** Above an account's posts while they are filtered to one hashtag. */
export function TagFilterBar({ tag, posts, onClear }: { tag: string; posts: number | null; onClear: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 px-5 py-3">
      <span className="min-w-[120px] flex-1 break-words font-mono text-[11px] uppercase tracking-[0.045em] text-ink2"><Trans>Posts tagged <span className="normal-case">#{tag}</span></Trans>{posts !== null && ` · ${posts.toLocaleString(formatLocale())}`}</span>
      <button type="button" onClick={() => openTag(tag)} className={`${SMALL} max-w-full truncate`}><Trans>All #{tag} posts</Trans></button>
      <button type="button" onClick={onClear} className={SMALL}><Trans>Clear</Trans></button>
    </div>
  );
}

type PinnedView = { post: Post; label: string; title: string; meta: string; image: string | null; hidden: boolean };

/** What a pinned post's card says. One behind a warning, a label or a filter says only that, and shows no picture. */
function viewOf(post: Post, revealSpoilers: boolean): PinnedView {
  const words = lineOf(post);
  const text = revealSpoilers ? words : withoutSpoilers(words);
  const view = moderationView(post);
  const filter = matchedKeywordFilter(post, "Profiles");
  const covered = Boolean(post.cw) || view.cover !== null || view.keyword !== null || coversPost(filter);
  const veiled = covered || post.sensitive === true || post.mediaCheck !== undefined || view.media !== null || filter?.action === "blur";
  const tag = covered ? null : /(?:^|\s)#([\p{L}\p{M}\p{N}_]+)/u.exec(text)?.[1];
  const media = post.video ? t`Video` : post.audio ? t`Audio` : post.images?.length ? t`Photo` : t`Post`;
  const title = covered ? post.cw || t`Hidden by your content settings` : post.linkCard && post.live?.article ? post.linkCard.title : text.replace(/\s+/g, " ").trim() || media;
  return {
    post,
    label: tag ? `#${tag}` : post.live?.source === "atproto" ? "Bluesky" : t`Fediverse`,
    title: cut(title, 96),
    meta: [post.when, replyCount(post.replies)].filter(Boolean).join(" · "),
    image: veiled ? null : post.images?.[0]?.still ?? post.images?.[0]?.src ?? post.video?.poster ?? post.linkCard?.image ?? null,
    hidden: veiled && Boolean(post.images?.length || post.video),
  };
}

/** An account's pinned posts: up to three as rows, more side by side (design: Paper v3). */
export function PinnedPosts({ posts }: { posts: Post[] }) {
  const revealSpoilers = useSettingEnabled("reveal-spoilers");
  const checked = useAllChecked(posts);
  if (!posts.length) return null;
  const pins = checked.map((post) => viewOf(post, revealSpoilers));
  const Label = ({ text }: { text: string }) => <span className="block max-w-full truncate font-mono text-[11px] uppercase tracking-[0.045em] text-accent-ico">{text}</span>;
  return (
    <section aria-label={t`Pinned posts`}>
      <h2 className="flex items-center gap-[7px] px-5 pb-2.5 pt-4 font-mono text-[11px] font-normal uppercase tracking-[0.05em] text-ink2"><Icon name="push-pin" size={11} filled className="text-accent-ico" /><Trans>Pinned</Trans>{pins.length > 1 && ` · ${pins.length}`}</h2>
      {pins.length <= 3 ? (
        <div className="flex flex-col gap-px border-y border-rule bg-rule">
          {pins.map(({ post, label, title, meta, image, hidden }) => (
            <button key={post.id} type="button" onClick={() => openPost(post)} data-look={lookData(postLook(post))} className="flex w-full items-start gap-3.5 bg-surface px-5 pb-[15px] pt-3.5 text-left">
              <span className="min-w-0 flex-1">
                <Label text={label} />
                <span className="mt-1.5 block break-words font-serif text-[18px] font-semibold leading-[1.28] tracking-[-0.015em] text-ink">{title}</span>
                <span className="mt-2 block font-mono text-[11px] text-ink2">{meta}</span>
              </span>
              {(image || hidden) && <span className="grid h-[78px] w-[78px] flex-none place-items-center bg-chip bg-cover bg-center text-ink2" style={{ backgroundImage: cssImage(image ?? undefined) }}>{hidden && <Icon name="eye-slash" size={18} />}</span>}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex snap-x snap-mandatory gap-px overflow-x-auto border-y border-rule bg-rule scrollbar-none">
          {pins.map(({ post, label, title, meta, image, hidden }) => (
            <button key={post.id} type="button" onClick={() => openPost(post)} data-look={lookData(postLook(post))} className="flex w-[196px] flex-none snap-start flex-col bg-surface text-left">
              {(image || hidden) && <span className="grid h-[118px] w-full flex-none place-items-center bg-chip bg-cover bg-center text-ink2" style={{ backgroundImage: cssImage(image ?? undefined) }}>{hidden && <Icon name="eye-slash" size={20} />}</span>}
              <span className="flex w-full flex-1 flex-col gap-1.5 px-3.5 pb-3.5 pt-3">
                <Label text={label} />
                <span className="block break-words font-serif text-[16px] font-semibold leading-[1.3] tracking-[-0.012em] text-ink">{title}</span>
                <span className="mt-auto block pt-1 font-mono text-[11px] text-ink2">{meta}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
