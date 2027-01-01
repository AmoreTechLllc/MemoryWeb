import { t } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useCallback, useEffect, useState } from "react";
import { fetchTaste, removeTaste, type TasteChoice, type TastePage } from "../../lib/api/taste";
import { useSignedInUserId } from "../../lib/api/session";
import type { Post } from "../../lib/api/types";
import { leavingFor, returnAllLess, returnLess } from "../../lib/leaving";
import { go, postPage } from "../../lib/nav";
import { tasteError } from "../../lib/taste";
import { toast } from "../../lib/toast";

const BUTTON = "min-h-11 rounded-full border border-rule px-4 text-[13px] font-semibold disabled:opacity-60";

/** What the account asked for more and less of, newest first, and taking it back. */
export default function TasteChoices() {
  const user = useSignedInUserId();
  return <Choices key={user} />;
}

function Choices() {
  const { i18n } = useLingui();
  const [page, setPage] = useState<TastePage | null>(null);
  const [posts, setPosts] = useState<Map<string, Post>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [clearing, setClearing] = useState(false);

  const read = useCallback((offset: number, signal?: AbortSignal) => fetchTaste(offset, signal).then((next) => {
    if (signal?.aborted) return;
    setPage((now) => (offset && now ? { ...next, choices: [...now.choices, ...next.choices.filter(({ post }) => !now.choices.some((one) => one.post === post))] } : next));
    setPosts((now) => new Map([...(offset ? now : []), ...next.posts.map((post) => [post.live?.uri ?? post.id, post] as const)]));
    setError(null);
  }).catch((cause: unknown) => {
    if (!signal?.aborted) setError(tasteError(cause, t`Your choices couldn’t be loaded.`));
  }).finally(() => { if (!signal?.aborted) setBusy(false); }), []);

  useEffect(() => {
    const leave = new AbortController();
    void read(0, leave.signal);
    return () => leave.abort();
  }, [read]);

  const change = async (which: { post: string } | { all: true }) => {
    const by = leavingFor();
    setBusy(true);
    try {
      await removeTaste(which);
      if (leavingFor() !== by) return;
      if ("all" in which) {
        returnAllLess();
        setClearing(false);
        setPage((now) => now && { ...now, total: 0, choices: [], nextOffset: null });
      } else {
        returnLess(which.post);
        // What comes next has moved up by one.
        setPage((now) => now && { ...now, total: now.total - 1, choices: now.choices.filter(({ post }) => post !== which.post), nextOffset: now.nextOffset && now.nextOffset - 1 });
      }
    } catch (cause) {
      if (leavingFor() === by) toast(tasteError(cause, t`That couldn’t be undone. Try again.`));
    } finally {
      setBusy(false);
    }
  };
  const more = () => {
    setBusy(true);
    void read(page?.nextOffset ?? 0);
  };
  const about = ({ reason }: TasteChoice, post?: Post) => reason === "topic" ? t`What it’s about` : reason === "person" ? post?.author.name ?? t`The person` : reason === "post" ? t`Just this post` : null;
  const day = (at: string) => i18n.date(new Date(at), { day: "numeric", month: "short", year: "numeric" });

  return <>
    <p className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2"><Trans>Only you can see these. They are kept in your Pod, and nobody is told that you asked for less of their posts. The custom feed you were in is told, if it takes that.</Trans>{page && <> <Plural value={page.days} one="Each goes away after # day." other="Each goes away after # days." /></>} <Trans>For You isn’t ordered by them yet.</Trans></p>
    {page && page.choices.length > 0 && <div className="border-y border-rule bg-surface">
      {page.choices.map((choice) => {
        const post = posts.get(choice.post);
        const name = choice.event === "more" ? t`More like this` : t`Less like this`;
        return <article key={choice.post} className="flex items-start gap-3 border-t border-hair px-5 py-3.5 first:border-t-0">
          <div className="min-w-0 flex-1">
            <h3 className="text-[14.5px] font-medium">{name}</h3>
            <p className="mt-0.5 text-[11.5px] text-ink2">{[about(choice, post), day(choice.at)].filter(Boolean).join(" · ")}</p>
            {post
              ? <button type="button" onClick={() => go(postPage(post))} className="mt-1.5 line-clamp-2 min-h-6 text-left text-[13px] leading-[1.45] text-ink2 [overflow-wrap:anywhere]"><span className="font-semibold text-ink">{post.author.name}</span>{post.text ? ` ${post.text}` : ""}</button>
              : <p className="mt-1.5 text-[13px] leading-[1.45] text-ink2"><Trans>This post can’t be shown any more.</Trans></p>}
          </div>
          <button type="button" disabled={busy} aria-label={post ? t`Take back: ${name}, ${post.author.name}` : t`Take back: ${name}`} onClick={() => void change({ post: choice.post })} className={`${BUTTON} shrink-0`}><Trans>Take back</Trans></button>
        </article>;
      })}
    </div>}
    {page && !page.choices.length && !busy && page.nextOffset === null && <p className="px-5 py-4 text-[12.5px] leading-[1.5] text-ink2"><Trans>Nothing yet. Choose “More like this” or “Less like this” in the ⋯ menu of a post.</Trans></p>}
    {error && <p role="alert" className="px-5 pt-3 text-[12.5px] text-ink2">{error}</p>}
    {busy && !page && <p role="status" className="px-5 py-4 text-[12.5px] text-ink2"><Trans>Loading…</Trans></p>}
    <div className="flex flex-wrap gap-2.5 px-5 pb-10 pt-4">
      {(error || (page && page.nextOffset !== null)) && <button type="button" disabled={busy} onClick={more} className={BUTTON}>{error ? t`Try again` : t`Show older choices`}</button>}
      {page && page.choices.length > 0 && (clearing
        ? <>
          <p className="w-full text-[13px] leading-[1.45] text-ink2"><Plural value={page.total} one="Take back your # choice? This can’t be undone." other="Take back all # choices? This can’t be undone." /></p>
          <button type="button" disabled={busy} onClick={() => void change({ all: true })} className={`${BUTTON} text-[#c8412a]`}><Trans>Take all back</Trans></button>
          <button type="button" disabled={busy} onClick={() => setClearing(false)} className={BUTTON}><Trans>Keep them</Trans></button>
        </>
        : <button type="button" disabled={busy} onClick={() => setClearing(true)} className={`${BUTTON} text-[#c8412a]`}><Trans>Take all back</Trans></button>)}
    </div>
  </>;
}
