import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/Pageheader";
import Screen from "../../components/Screen";
import Icon from "../../components/ui/Icon";
import { actorImageUrl, currentProfileHandle, currentProfileName, useCurrentProfile } from "../../lib/api/profile";
import { useSignedInUserId } from "../../lib/api/session";
import { fetchPastStories } from "../../lib/api/stories";
import type { StoryFrame } from "../../lib/api/types";
import { goBackToOpener } from "../../lib/nav";
import StoryViewer from "../feed/StoryViewer";

/** The account's own stories that are over: only it can see them, on its Pod. Paper keeps its pages through a sign-out, so each account gets a page of its own. */
export default function PastStoriesPage() {
  return <PastStories key={useSignedInUserId()} />;
}

function PastStories() {
  const { session, profile } = useCurrentProfile();
  const [frames, setFrames] = useState<StoryFrame[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [open, setOpen] = useState<number | null>(null);

  const load = useCallback((before?: string) => {
    fetchPastStories(before)
      .then((page) => {
        setFrames((current) => (before ? [...current, ...page.frames] : page.frames));
        setNext(page.next);
        setStatus("ready");
      })
      .catch(() => setStatus("failed"));
  }, []);
  useEffect(() => { load(); }, [load]);
  const again = (before?: string) => {
    setStatus("loading");
    load(before);
  };

  return (
    <Screen ownHeader>
      <PageHeader title={t`Past stories`} onBack={() => goBackToOpener()} />
      <p className="px-5 py-3 text-[12.5px] leading-[1.5] text-ink2"><Trans>Only you can see these. Deleting one deletes it for good.</Trans></p>
      <div className="grid grid-cols-3 gap-1 px-1">
        {frames.map((frame, index) => frame.story && (
          <button key={frame.story.id} type="button" onClick={() => setOpen(index)} aria-label={frame.story.alt} className="relative aspect-[9/16] overflow-hidden rounded-lg bg-chip">
            {frame.video
              ? <video src={`${frame.video}#t=0.1`} preload="metadata" muted playsInline className="h-full w-full object-cover" />
              : <img src={frame.image} alt="" loading="lazy" className="h-full w-full object-cover" />}
            {frame.video && <span className="absolute right-1.5 top-1.5 text-white [text-shadow:0_1px_4px_rgba(0,0,0,.6)]"><Icon name="play" size={14} filled /></span>}
            <span className="absolute bottom-1.5 left-1.5 rounded bg-black/55 px-1.5 py-0.5 font-mono text-[10px] text-white">{frame.when}</span>
          </button>
        ))}
      </div>
      <div className="px-5 py-6 text-center text-[13px] text-ink2">
        {status === "loading" ? <Trans>Loading…</Trans>
          : status === "failed" ? <button type="button" onClick={() => again(next ?? undefined)} className="rounded-full border border-rule px-4 py-2 font-semibold text-ink"><Trans>Couldn’t load your stories. Try again</Trans></button>
          : next ? <button type="button" onClick={() => again(next)} className="rounded-full border border-rule px-4 py-2 font-semibold text-ink"><Trans>Load more</Trans></button>
          : frames.length === 0 && <Trans>Your stories are kept here after their 24 hours.</Trans>}
      </div>
      {open !== null && session && (
        <StoryViewer
          mates={[{ id: "own", own: true, name: currentProfileName(profile, session), handle: currentProfileHandle(profile, session), avatar: actorImageUrl(profile?.icon), fresh: false, frames }]}
          startIndex={0}
          startFrame={open}
          onSeen={() => undefined}
          onClose={() => setOpen(null)}
          onDeleted={(id) => setFrames((current) => current.filter((frame) => frame.story?.id !== id))}
        />
      )}
    </Screen>
  );
}
