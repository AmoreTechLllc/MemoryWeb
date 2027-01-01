import { t } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useCallback, useEffect, useState } from "react";
import { MemoryApiRequestError } from "../../lib/api/client";
import { useSignedInUserId } from "../../lib/api/session";
import { appealStrike, fetchStrikes, LONGEST_APPEAL, type Strike } from "../../lib/api/strikes";
import { noteInboxSeen, type InboxTab } from "../../lib/moderationInbox";
import SentReports from "./SentReports";

const categoryName = (category: string) => {
  switch (category) {
    case "spam": return t`Spam`;
    case "harassment": return t`Harassment`;
    case "abuse": return t`Abuse`;
    case "impersonation": return t`Impersonation`;
    case "copyright": return t`Copyright`;
    case "illegal": return t`Illegal content`;
    case "safety": return t`Safety`;
    default: return t`Something else`;
  }
};

const stateOf = (strike: Strike) =>
  strike.appeal?.decision === "upheld" ? t`Your appeal was accepted`
    : strike.status === "lifted" ? t`Lifted by the moderators`
      : strike.appeal?.decision === "rejected" ? t`Your appeal was turned down`
        : strike.appeal ? t`Your appeal is waiting for an answer`
          : t`In effect`;

const saying = (cause: unknown, otherwise: string) => (cause instanceof MemoryApiRequestError && cause.code !== "API_ERROR" ? cause.message : otherwise);

/** Settings > Moderation > Moderation inbox: what came of the account's reports, and what was decided about its own posts. */
export default function ModerationInbox({ news }: { news: Record<InboxTab, number> }) {
  const [tab, setTab] = useState<InboxTab>(() => (news.account > 0 && news.reports === 0 ? "account" : "reports"));
  useEffect(() => noteInboxSeen(tab), [tab]);
  const tabs: [InboxTab, string][] = [["reports", t`Your reports`], ["account", t`Your account`]];
  return <>
    <div className="px-5 pt-[15px]">
      <div role="tablist" aria-label={t`Moderation inbox`} className="flex rounded-[10px] bg-chip p-[3px]">
        {tabs.map(([id, label]) => <button key={id} type="button" role="tab" id={`inbox-${id}`} aria-selected={tab === id} aria-controls="inbox-panel" onClick={() => setTab(id)} className={`flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold ${tab === id ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>
          {label}{news[id] > 0 && tab !== id && <span className="h-2 w-2 rounded-full bg-accent"><span className="sr-only">{t`New`}</span></span>}
        </button>)}
      </div>
    </div>
    <div role="tabpanel" id="inbox-panel" aria-labelledby={`inbox-${tab}`}>{tab === "reports" ? <SentReports/> : <YourAccount/>}</div>
  </>;
}

function YourAccount() {
  const user = useSignedInUserId();
  return <Strikes key={user}/>;
}

function Strikes() {
  const [strikes, setStrikes] = useState<Strike[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const read = useCallback((signal?: AbortSignal) => fetchStrikes(signal).then((items) => {
    if (signal?.aborted) return;
    setStrikes(items);
    setError(null);
  }, (cause: unknown) => {
    if (!signal?.aborted) setError(saying(cause, t`Decisions about your account couldn’t be loaded.`));
  }).finally(() => { if (!signal?.aborted) setBusy(false); }), []);
  useEffect(() => {
    const leave = new AbortController();
    void read(leave.signal);
    return () => leave.abort();
  }, [read]);

  return <>
    <p className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2"><Trans>Posts of yours that Paper’s moderators removed, and spaces they hid. You can appeal each one once, within 20 days.</Trans></p>
    {strikes && strikes.length > 0 && <div className="border-y border-rule bg-surface">
      {strikes.map((strike) => <StrikeRow key={strike.id} strike={strike} onChange={(next) => setStrikes((now) => now?.map((one) => (one.id === next.id ? next : one)) ?? null)}/>)}
    </div>}
    {strikes?.length === 0 && <p className="px-5 py-4 text-[12.5px] text-ink2"><Trans>Nothing of yours has been removed.</Trans></p>}
    {error && <p role="alert" className="px-5 pt-3 text-[12.5px] text-ink2">{error}</p>}
    {busy ? <p role="status" className="px-5 py-4 text-[12.5px] text-ink2"><Trans>Loading…</Trans></p>
      : error && <div className="px-5 py-3"><button type="button" onClick={() => { setBusy(true); void read(); }} className="rounded-full border border-rule px-4 py-2 text-[13px] font-semibold"><Trans>Try again</Trans></button></div>}
    <p className="px-5 pb-10 pt-4 text-[12.5px] leading-[1.5] text-ink2"><Trans>Decisions by Bluesky or by another server’s admins aren’t shown here. They reach you from there.</Trans></p>
  </>;
}

function StrikeRow({ strike, onChange }: { strike: Strike; onChange: (next: Strike) => void }) {
  const { i18n } = useLingui();
  const [writing, setWriting] = useState(false);
  const [words, setWords] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const day = (at: string) => i18n.date(new Date(at), { day: "numeric", month: "short", year: "numeric" });
  const field = `appeal-${strike.id}`;
  const send = () => {
    setSending(true);
    setError(null);
    appealStrike(strike.id, words.trim()).then((next) => {
      setWriting(false);
      onChange(next);
    }, (cause: unknown) => setError(saying(cause, t`Your appeal couldn’t be sent. What you wrote is still here.`))).finally(() => setSending(false));
  };
  const until = strike.appealUntil && day(strike.appealUntil);
  return <article className="border-t border-hair px-5 py-3.5 first:border-t-0">
    <h3 className="text-[14.5px] font-medium">{strike.kind === "space" ? t`Your space was hidden` : t`Your post was removed`}</h3>
    <p className="mt-0.5 text-[11.5px] text-ink2">{[categoryName(strike.category), strike.createdAt && day(strike.createdAt)].filter(Boolean).join(" · ")}</p>
    {strike.said && <blockquote className="mt-2 line-clamp-4 border-l-2 border-rule pl-3 text-[13px] leading-[1.45] text-ink2 [overflow-wrap:anywhere]">{strike.said}</blockquote>}
    {strike.reason && <p className="mt-2 text-[13px] leading-[1.45] [overflow-wrap:anywhere]"><Trans>The moderators wrote: {strike.reason}</Trans></p>}
    <p className="mt-1.5 text-[13px] font-semibold">{stateOf(strike)}</p>
    {strike.appeal?.note && <p className="mt-0.5 text-[13px] leading-[1.45] text-ink2 [overflow-wrap:anywhere]">{strike.appeal.note}</p>}
    {until && !writing && <div className="mt-2.5 flex items-center gap-3">
      <button type="button" onClick={() => setWriting(true)} className="rounded-full border border-rule px-4 py-2 text-[13px] font-semibold"><Trans>Appeal</Trans></button>
      <span className="text-[11.5px] text-ink2"><Trans>Until {until}</Trans></span>
    </div>}
    {writing && <div className="mt-3">
      <label htmlFor={field} className="text-[13px] font-semibold"><Trans>Why should this be reviewed?</Trans></label>
      <textarea id={field} autoFocus value={words} onChange={(event) => setWords(event.target.value)} maxLength={LONGEST_APPEAL} rows={4} disabled={sending} className="mt-2 w-full resize-none rounded-[14px] border border-rule bg-chip px-3.5 py-3 text-[16px] leading-[1.4] outline-none focus:border-accent"/>
      <p className="mt-1.5 text-[11.5px] leading-[1.45] text-ink2">{strike.kind === "space" ? t`You can appeal only once. If it’s accepted, your space can be seen again.` : t`You can appeal only once. A removed post can’t be brought back, but the decision can be lifted.`}</p>
      {error && <p role="alert" className="mt-2 text-[12.5px]">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={sending || !words.trim()} onClick={send} className="rounded-full bg-accent px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-50"><Trans>Send appeal</Trans></button>
        <button type="button" disabled={sending} onClick={() => setWriting(false)} className="rounded-full border border-rule px-4 py-2 text-[13px] font-semibold"><Trans>Cancel</Trans></button>
      </div>
    </div>}
  </article>;
}
