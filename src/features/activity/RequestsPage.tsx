import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import Avatar from "../../components/ui/Avatar";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { designAvatar } from "../../lib/designAssets";
import { dismissFollowRequest, followRequests, restoreFollowRequest, updateFollowRequest, useFollowRequests } from "../../lib/followRequests";
import { go, goBack } from "../../lib/nav";
import { useSettingEnabled } from "../../lib/settings";

export default function RequestsPage() {
  const requestsEnabled = useSettingEnabled("approve-followers", true);
  const { states, pending } = useFollowRequests();
  const [followingBack, setFollowingBack] = useState<string[]>(followRequests.filter((request) => request.alreadyFollowing).map((request) => request.id));
  const [undoRequestId, setUndoRequestId] = useState<string | null>(null);
  const visibleRequests = requestsEnabled ? followRequests.filter((request) => states[request.id] !== "dismissed") : [];
  const declineRequest = (id: string) => {
    updateFollowRequest(id, "declined");
    setUndoRequestId(id);
    window.setTimeout(() => dismissFollowRequest(id), 650);
    window.setTimeout(() => setUndoRequestId((current) => current === id ? null : current), 5500);
  };
  return (
    <Screen ownHeader contentClassName="p-0 pb-[calc(68px+env(safe-area-inset-bottom))]">
      <header className="relative flex items-center gap-3 px-5 pb-3 pt-[calc(env(safe-area-inset-top)+6px)]">
        <button type="button" aria-label={t`Back`} onClick={() => goBack("/activity/")} className="grid h-8.5 w-8.5 place-items-center rounded-full bg-chip"><Icon name="arrow-left" size={17}/></button>
        <h1 className="pointer-events-none absolute left-0 right-0 text-center font-serif text-[22px] font-semibold tracking-[-0.02em]"><Trans>Follow requests.</Trans></h1>
      </header>
      <p className="border-b border-rule px-5 pb-4 pt-1 text-[15px] leading-[1.45] text-ink2"><Trans>You approve new followers by hand. Until you accept, they only see your public posts. Change this in Settings → Requests.</Trans></p>
      <div className="border-t border-rule bg-surface">
        {visibleRequests.map((request) => {
          const state = states[request.id];
          const isFollowingBack = followingBack.includes(request.id);
          return <article key={request.id} className="flex items-start gap-3 border-b border-rule px-5 py-3.5">
            <button type="button" aria-label={t`Open ${request.name}'s profile`} onClick={() => go("/profile/")} className="shrink-0 rounded-full">
              <Avatar name={request.name} src={designAvatar(request.name)} size={48} />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2"><button type="button" onClick={() => go("/profile/")} className="min-w-0 flex-1 truncate text-left text-[16px] font-semibold">{request.name}</button><span className="shrink-0 text-[13px] text-ink2">{request.when}</span></div>
              <p className="truncate font-mono text-[12px] tracking-wide text-ink2">{request.handle}</p>
              <p className="mt-1 text-[14px] leading-[1.4]">{request.bio}</p>
              {request.alreadyFollowing && !state && <p className="mt-1.5 text-[13px] leading-[1.35] text-ink2"><Trans>You follow Gus. Accepting makes you friends.</Trans></p>}
              {state === "accepted" ? <div className="mt-2 flex items-center gap-2"><span className="flex-1 text-[13px] text-ink2"><Trans>Accepted · {isFollowingBack ? t`${request.name.split(" ")[0]} is your friend now` : t`${request.name.split(" ")[0]} follows you now`}</Trans></span><button type="button" aria-label={isFollowingBack ? t`Following back` : t`Follow back`} onClick={() => setFollowingBack((current) => isFollowingBack ? current.filter((id) => id !== request.id) : [...current, request.id])} className={`grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border ${isFollowingBack ? "border-follow/40 bg-follow-bg text-follow" : "border-rule bg-surface text-ink"}`}><Icon name={isFollowingBack ? "users-three" : "user-plus"} size={17}/></button></div> : <>
                {state === "declined" && <p className="mt-2 text-[13px] text-ink2"><Trans>Request declined.</Trans></p>}
                {!state && <div className="mt-2.5 flex gap-2">
                  <button type="button" aria-label={t`Accept ${request.name}'s follow request`} onClick={() => updateFollowRequest(request.id, "accepted")} className="grid h-[38px] w-[38px] place-items-center rounded-full bg-ink text-bg"><Icon name="check" size={18} /></button>
                  <button type="button" aria-label={t`Decline ${request.name}'s follow request`} onClick={() => declineRequest(request.id)} className="grid h-[38px] w-[38px] place-items-center rounded-full border border-rule bg-surface text-ink2"><Icon name="x" size={18} /></button>
                </div>}
              </>}
            </div>
          </article>;
        })}
        {visibleRequests.length === 0 && <p className="bg-surface px-5 py-8 text-center text-[13px] text-ink2">{requestsEnabled ? t`No requests right now.` : t`Follow request approval is turned off in Settings.`}</p>}
      </div>
      {followRequests.length > 0 && pending === 0 && <p className="px-5 py-4 text-[12px] text-ink2"><Trans>You’re all caught up on follow requests.</Trans></p>}
      {undoRequestId && states[undoRequestId] === "dismissed" && <div role="status" className="fixed inset-x-4 bottom-[calc(80px+env(safe-area-inset-bottom))] z-30 flex items-center justify-between rounded-xl bg-ink px-4 py-3 text-[12px] text-bg shadow-xl"><span><Trans>Request declined.</Trans></span><button type="button" onClick={() => { restoreFollowRequest(undoRequestId); setUndoRequestId(null); }} className="font-semibold text-white"><Trans>Undo</Trans></button></div>}
    </Screen>
  );
}
