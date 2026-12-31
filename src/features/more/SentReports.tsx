import { t } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useCallback, useEffect, useState } from "react";
import Avatar from "../../components/ui/Avatar";
import { MemoryApiRequestError } from "../../lib/api/client";
import { fetchReports, REPORT_CATEGORIES, type ReportCategory, type SentReport } from "../../lib/api/reports";
import { useSignedInUserId } from "../../lib/api/session";
import { categoryText, noteReported, placeName, placeState, SUPPORT_MAIL } from "../../lib/report";

const nameOf = (category: string) => categoryText((REPORT_CATEGORIES as readonly string[]).includes(category) ? category as ReportCategory : "other").name;

/** What the account reported, newest first: where each report went, and what the moderators made of it. */
export default function SentReports() {
  const user = useSignedInUserId();
  return <Reports key={user} />;
}

function Reports() {
  const { i18n } = useLingui();
  const [reports, setReports] = useState<SentReport[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);

  const read = useCallback((from: string | null, signal?: AbortSignal) => fetchReports(from ?? undefined, signal).then((page) => {
    if (signal?.aborted) return;
    setReports((now) => [...(from ? now ?? [] : []), ...page.items.filter(({ id }) => !from || !now?.some((one) => one.id === id))]);
    setCursor(page.cursor);
    setError(null);
    noteReported(page.items.flatMap(({ subject }) => (subject.kind === "post" && subject.uri ? [subject.uri] : [])));
  }).catch((cause: unknown) => {
    if (!signal?.aborted) setError(cause instanceof MemoryApiRequestError && cause.code !== "API_ERROR" ? cause.message : t`Your reports couldn’t be loaded.`);
  }).finally(() => { if (!signal?.aborted) setBusy(false); }), []);

  useEffect(() => {
    const leave = new AbortController();
    void read(null, leave.signal);
    return () => leave.abort();
  }, [read]);
  const more = () => {
    setBusy(true);
    void read(reports ? cursor : null);
  };
  const day = (at: string) => i18n.date(new Date(at), { day: "numeric", month: "short", year: "numeric" });

  return <>
    <p className="px-5 pb-3 pt-[15px] text-[12.5px] leading-[1.5] text-ink2"><Trans>Paper never tells the people you report that it was you. A report sent to Bluesky’s moderation service carries your account; one sent to another server doesn’t.</Trans></p>
    {reports && reports.length > 0 && <div className="border-y border-rule bg-surface">
      {reports.map((report) => {
        const { account, kind, host } = report.subject;
        const who = kind === "server" ? host ?? t`A server` : account.name ?? account.handle ?? account.uri ?? t`An account`;
        return <article key={report.id} className="flex items-start gap-3.5 border-t border-hair px-5 py-3.5 first:border-t-0">
          <Avatar name={who} src={account.avatar ?? undefined} size={34}/>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[14.5px] font-medium">{kind === "post" ? t`A post by ${who}` : kind === "feed" ? t`A feed by ${who}` : kind === "list" ? t`A list by ${who}` : kind === "pack" ? t`A starter pack by ${who}` : who}</h3>
            <p className="mt-0.5 text-[11.5px] text-ink2">{[nameOf(report.category), report.createdAt && day(report.createdAt)].filter(Boolean).join(" · ")}</p>
            {report.comment && <p className="mt-1.5 line-clamp-3 text-[13px] leading-[1.45] text-ink2 [overflow-wrap:anywhere]">{report.comment}</p>}
            <p className="mt-1.5 text-[13px] font-semibold">{report.status === "open" ? t`Waiting for Paper’s moderators` : report.status === "resolved" ? t`Paper’s moderators dealt with this` : t`Closed: Paper’s moderators found nothing to act on`}</p>
            {report.to.filter((place) => place.kind !== "moderators").map((place) => <p key={place.kind} className="mt-0.5 text-[12px] leading-[1.45] text-ink2">{placeName(place)} · {placeState(place)}</p>)}
          </div>
        </article>;
      })}
    </div>}
    {reports?.length === 0 && <p className="px-5 py-4 text-[12.5px] text-ink2"><Trans>You haven’t reported anything.</Trans></p>}
    {error && <p role="alert" className="px-5 pt-3 text-[12.5px] text-ink2">{error}</p>}
    {busy ? <p role="status" className="px-5 py-4 text-[12.5px] text-ink2"><Trans>Loading…</Trans></p>
      : (error || cursor) && <div className="px-5 py-3"><button type="button" onClick={more} className="rounded-full border border-rule px-4 py-2 text-[13px] font-semibold">{error ? t`Try again` : t`Show older reports`}</button></div>}
    <p className="px-5 pb-10 pt-4 text-[12.5px] leading-[1.5] text-ink2"><Trans>To ask about a report or reach the people who run Paper, write to <a href={`mailto:${SUPPORT_MAIL}`} className="font-semibold text-accent">{SUPPORT_MAIL}</a>.</Trans></p>
  </>;
}
