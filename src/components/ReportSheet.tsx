import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import { MemoryApiRequestError } from "../lib/api/client";
import { addModeration, isPrivateBlockUnsupported, PRIVATE_BLOCK_UNSUPPORTED, type ModerationAction } from "../lib/api/moderation";
import { REPORT_CATEGORIES, SERVER_CATEGORIES, sendReport, type ReportCategory, type SentReport } from "../lib/api/reports";
import { readApiSession, useSignedInUserId } from "../lib/api/session";
import type { BlockReach } from "../lib/blockReach";
import { closeMediaOf } from "../lib/miniPlayer";
import { categoryText, closeReport, noteReported, otherPlace, placeName, placeState, serverOf, SUPPORT_MAIL, useReportTarget, type ReportedPerson, type ReportTarget } from "../lib/report";
import { toast } from "../lib/toast";
import { BlockReachChoice } from "./BlockReachChoice";
import QuickSheet from "./QuickSheet";
import Avatar from "./ui/Avatar";
import Icon from "./ui/Icon";

const PRIMARY = "min-h-11 flex-1 rounded-full bg-accent text-[13px] font-semibold text-white disabled:opacity-60";
const ROW = "flex w-full items-center gap-3 border-t border-hair px-5 py-3 text-left first:border-t-0";
/** Memory takes 2,000 characters, with what is put ahead of the person's own words. */
const LONGEST = 1800;
/** Someone may be in danger right now, which no moderator can be fast enough for. */
const URGENT: readonly ReportCategory[] = ["violence", "child-safety", "self-harm"];

/** The report sheet, opened from anywhere with openReport. */
export default function ReportSheet() {
  const target = useReportTarget();
  const user = useSignedInUserId();
  // Signing out, or in as someone else, ends a report that was being written.
  const openedBy = useRef(user);
  useEffect(() => {
    if (openedBy.current !== user) closeReport();
    openedBy.current = user;
  }, [user]);
  return target && user !== null ? <Report key={`${user}`} target={target} /> : null;
}

function Report({ target }: { target: ReportTarget }) {
  const [person, setPerson] = useState<ReportedPerson | null>(target.people.length === 1 ? target.people[0]! : null);
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [comment, setComment] = useState("");
  /** The whole server is reported instead: its own admins are who that is about, so only Paper's moderators get it. */
  const [server, setServer] = useState<string | null>(null);
  // Only the people in a private chat know what was said in it: a report of one tells another server who wrote it.
  const [forward, setForward] = useState(!target.encrypted);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ report: SentReport; duplicate: boolean } | null>(null);
  const [blocking, setBlocking] = useState(false);
  const [reach, setReach] = useState<BlockReach>("everywhere");
  const [moderating, setModerating] = useState(false);

  const label = server ? t`Report server` : target.what === "post" ? t`Report post` : target.what === "comment" ? t`Report comment` : target.what === "story" ? t`Report story` : target.what === "feed" ? t`Report feed` : target.what === "list" ? t`Report list` : target.what === "pack" ? t`Report starter pack` : t`Report account`;
  const address = target.uri ?? person?.ids[0];
  const elsewhere = server ? null : otherPlace(address);
  const theirServer = serverOf([target.uri, ...(person?.ids ?? [])]);
  const wordsNeeded = category === "other" && !comment.trim();

  // Each step starts at its top, with the focus in the sheet: the button that led here is gone.
  const step = sent ? (blocking ? "block" : "sent") : category ? "details" : server ? "server" : person || target.people.length < 2 ? "category" : "who";
  const last = useRef(step);
  useEffect(() => {
    if (last.current === step) return;
    last.current = step;
    const sheet = [...document.querySelectorAll<HTMLElement>("[data-quick-look] [role=dialog]")].at(-1);
    sheet?.focus({ preventScroll: true });
    sheet?.querySelector(".quick-look-body")?.scrollTo?.(0, 0);
  }, [step]);

  const send = async () => {
    if (!address || !category || sending) return;
    const reporter = readApiSession()?.user.id;
    setSending(true);
    setError(null);
    try {
      const { data, duplicate } = await sendReport(server ? {
        kind: "server",
        uri: `https://${server}`,
        category,
        // Where it was noticed, for the moderators to start from.
        comment: [address, comment.trim()].filter(Boolean).join("\n\n"),
        forward: false,
      } : {
        kind: !target.uri ? "account" : target.what === "feed" || target.what === "list" || target.what === "pack" ? target.what : "post",
        uri: address,
        ...(target.uri && person?.ids[0] ? { account: person.ids[0] } : {}),
        category,
        comment: [target.about, comment.trim()].filter(Boolean).join("\n\n"),
        forward: Boolean(elsewhere) && forward,
      });
      if (target.hides && !server) noteReported([target.hides], reporter);
      if (readApiSession()?.user.id !== reporter) return;
      if (target.uri && !server) closeMediaOf({ page: `/thread/?uri=${encodeURIComponent(target.uri)}` });
      setSent({ report: data, duplicate });
    } catch (cause) {
      setError(cause instanceof MemoryApiRequestError && cause.code !== "API_ERROR" && cause.code !== "API_UNREACHABLE" ? cause.message : t`The report couldn’t be sent. Try again.`);
    } finally {
      setSending(false);
    }
  };

  const moderate = async (action: ModerationAction) => {
    if (!person || moderating) return;
    setModerating(true);
    setError(null);
    try {
      // As on a profile: a mute goes to both sides of a person, a block once, and the Pod blocks the linked account.
      for (const id of action === "mute" ? person.ids : person.ids.slice(0, 1)) {
        await addModeration(action, { subjectId: id, protocol: id.startsWith("did:") ? "atproto" : "activitypub", private: action === "block" && reach === "private" });
      }
      closeMediaOf({ authors: person.ids });
      closeReport();
      toast(action === "mute" ? t`Muted ${person.name}` : reach === "private" ? t`Blocked ${person.name} privately` : t`Blocked ${person.name}`);
    } catch (cause) {
      setError(action === "block" && isPrivateBlockUnsupported(cause) ? PRIVATE_BLOCK_UNSUPPORTED
        : action === "block" ? t`Couldn’t block ${person.name}. Try again.` : t`Couldn’t mute ${person.name}. Try again.`);
      setModerating(false);
    }
  };

  const back = (go: () => void) => (
    <button type="button" onClick={() => { setError(null); go(); }} disabled={sending} className="mx-3 mt-1.5 flex min-h-11 items-center gap-1.5 px-2 text-[13px] font-semibold text-ink2">
      <Icon name="arrow-left" size={14} /><Trans>Back</Trans>
    </button>
  );
  const problem = error && <p role="alert" className="mt-3 text-[13px] leading-[1.45] text-[#c8412a]">{error}</p>;

  if (sent && person && blocking) return (
    <QuickSheet label={t`Block ${person.name}?`} onClose={closeReport} open={<button type="button" disabled={moderating} onClick={() => void moderate("block")} className="min-h-11 flex-1 rounded-full bg-red-600 text-[13px] font-semibold text-white disabled:opacity-60"><Trans>Block</Trans></button>}>
      {back(() => setBlocking(false))}
      <div className="px-5 pb-5">
        <BlockReachChoice value={reach} onChange={setReach} network={person.ids.length > 1 ? "both" : person.ids[0]?.startsWith("did:") ? "atproto" : "activitypub"} disabled={moderating} />
        {problem}
      </div>
    </QuickSheet>
  );

  if (sent) return (
    <QuickSheet label={label} onClose={closeReport} open={null}>
      <div className="px-5 pb-6 pt-5">
        <h2 role="status" className="flex items-center gap-2 font-serif text-[22px] font-semibold tracking-[-0.01em]"><Icon name="check-circle" size={22} filled className="text-accent-ico" />{sent.duplicate ? t`You had reported this already` : t`Thank you. Your report is in.`}</h2>
        <ul className="mt-4 overflow-hidden rounded-[14px] border border-rule">
          {sent.report.to.map((place) => (
            <li key={place.kind} className="border-t border-hair px-3.5 py-3 first:border-t-0">
              <span className="block text-[14.5px] font-semibold">{placeName(place)}</span>
              <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-ink2">{placeState(place)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[12.5px] leading-[1.5] text-ink2"><Trans>What comes of it is in Settings, under Moderation, Your reports.</Trans></p>
        {!server && person && person.ids.length > 0 && <>
          <p className="mt-5 text-[14.5px] font-semibold"><Trans>Want to see less of {person.name}?</Trans></p>
          <div className="mt-2.5 flex flex-col gap-2">
            <button type="button" disabled={moderating} onClick={() => void moderate("mute")} className="min-h-11 truncate rounded-full bg-chip px-4 text-[13px] font-semibold disabled:opacity-60">{t`Mute ${person.name}`}</button>
            <button type="button" disabled={moderating} onClick={() => { setError(null); setBlocking(true); }} className="min-h-11 truncate rounded-full bg-chip px-4 text-[13px] font-semibold text-[#c8412a] disabled:opacity-60">{t`Block ${person.name}`}</button>
          </div>
        </>}
        {problem}
      </div>
    </QuickSheet>
  );

  if (!person && target.people.length > 1) return (
    <QuickSheet label={label} onClose={closeReport} open={null}>
      <h2 className="px-5 pb-2 pt-4 font-serif text-[20px] font-semibold tracking-[-0.01em]"><Trans>Who is this about?</Trans></h2>
      {target.people.map((one) => (
        <button key={one.ids[0]} type="button" onClick={() => setPerson(one)} className={ROW}>
          <Avatar name={one.name} size={34} />
          <span className="min-w-0 flex-1"><span className="block truncate text-[14.5px] font-medium">{one.name}</span>{one.handle && <span className="block truncate font-mono text-[11px] text-ink2">{one.handle}</span>}</span>
          <Icon name="caret-right" size={14} className="shrink-0 text-ink2" />
        </button>
      ))}
    </QuickSheet>
  );

  if (!category) return (
    <QuickSheet label={label} onClose={closeReport} open={null}>
      {server ? back(() => setServer(null)) : target.people.length > 1 && back(() => setPerson(null))}
      <h2 className="px-5 pt-4 font-serif text-[20px] font-semibold tracking-[-0.01em] [overflow-wrap:anywhere]">{server ? <Trans>What is wrong with {server}?</Trans> : <Trans>What is wrong?</Trans>}</h2>
      <p className="px-5 pb-2 pt-1 text-[12.5px] leading-[1.45] text-ink2">{server ? <Trans>This is about the whole server, not one person. Only Paper’s moderators get it, and they see where you came from. The people who run {server} aren’t told.</Trans> : person ? <Trans>{person.name} isn’t told that you reported this.</Trans> : <Trans>The author isn’t told that you reported this.</Trans>}</p>
      {theirServer && !server && (
        <button type="button" onClick={() => setServer(theirServer)} className="mx-5 mb-3 mt-1.5 flex w-[calc(100%-40px)] items-center gap-3 rounded-[14px] border border-rule px-3.5 py-2.5 text-left">
          <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium"><Trans>Report the whole server</Trans></span><span className="mt-0.5 block truncate text-[12px] leading-[1.4] text-ink2">{theirServer}</span></span>
          <Icon name="caret-right" size={14} className="shrink-0 text-ink2" />
        </button>
      )}
      {(server ? SERVER_CATEGORIES : REPORT_CATEGORIES).map((one) => {
        const { name, hint } = categoryText(one);
        return (
          <button key={one} type="button" onClick={() => setCategory(one)} className={ROW}>
            <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{name}</span><span className="mt-0.5 block text-[12px] leading-[1.4] text-ink2">{hint}</span></span>
            <Icon name="caret-right" size={14} className="shrink-0 text-ink2" />
          </button>
        );
      })}
    </QuickSheet>
  );

  return (
    <QuickSheet label={label} onClose={closeReport} open={<button type="button" disabled={sending || !address || wordsNeeded} aria-busy={sending} onClick={() => void send()} className={PRIMARY}>{sending ? t`Sending…` : t`Send report`}</button>}>
      {back(() => setCategory(null))}
      <div className="px-5 pb-6">
        <h2 className="font-serif text-[20px] font-semibold tracking-[-0.01em]">{categoryText(category).name}</h2>
        {URGENT.includes(category) && <p className="mt-2 rounded-[12px] bg-chip px-3.5 py-3 text-[13px] leading-[1.45]"><Trans>If someone is in danger now, call your local emergency number first.</Trans></p>}
        <label className="mt-4 block text-[13px] font-semibold" htmlFor="report-comment">{category === "other" ? t`What is wrong?` : t`Anything the moderators should know? (optional)`}</label>
        <textarea id="report-comment" value={comment} onChange={(event) => setComment(event.target.value)} maxLength={LONGEST} rows={4} disabled={sending} className="mt-2 w-full resize-none rounded-[14px] border border-rule bg-chip px-3.5 py-3 text-[16px] leading-[1.4] outline-none focus:border-accent" />
        {target.encrypted && <p className="mt-1.5 text-[12.5px] leading-[1.45] text-ink2"><Trans>These messages are encrypted, so moderators can’t read them. Say what was written, or paste it here.</Trans></p>}
        {elsewhere && (
          <div className="mt-4 flex items-center gap-4 rounded-[14px] border border-rule px-3.5 py-3">
            <div className="min-w-0 flex-1">
              <div className="text-[14.5px] font-medium">{elsewhere.kind === "server" ? elsewhere.host ? t`Also tell the admins of ${elsewhere.host}` : t`Also tell their server’s admins` : t`Also tell Bluesky’s moderation service`}</div>
              <div className="mt-0.5 text-[12px] leading-[1.45] text-ink2">{elsewhere.kind === "server" ? target.encrypted ? t`They can act on the account itself. Your name isn’t passed on, but they could guess it, since this was a private chat.` : t`They can act on the account itself. Your name isn’t passed on, but what you write is.` : t`They can act on the account itself. They see which account reported it.`}</div>
            </div>
            <button type="button" role="switch" aria-checked={forward} disabled={sending} aria-label={elsewhere.kind === "server" ? t`Also tell their server’s admins` : t`Also tell Bluesky’s moderation service`} onClick={() => setForward(!forward)} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors ${forward ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm" /></button>
          </div>
        )}
        {problem && <>{problem}<p className="mt-1 text-[12.5px] leading-[1.45] text-ink2"><Trans>You can also write to {SUPPORT_MAIL}.</Trans></p></>}
      </div>
    </QuickSheet>
  );
}
