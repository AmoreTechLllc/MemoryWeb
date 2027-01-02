import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import PostText from "./PostText";
import { openTapped } from "../lib/postLinks";
import { linkedHtml, type TextLink } from "../lib/textLinks";
import Icon from "./ui/Icon";
import { go } from "../lib/nav";
import { useSettingEnabled } from "../lib/settings";
import { labelChange, labelSetting, labelWarns, useContentLabelSettings, type LabelDefinition, type LabelVisibility } from "../lib/api/contentLabels";
import { useLabelText } from "../lib/contentLabelHooks";
import type { ModerationReason, PostLabel } from "../lib/api/types";
import { spoilerHtml, spoilerRuns, type LabelView } from "../lib/moderationView";

// The label cover, label chip and "Why?" sheet of the Paper design (Post.dc.html; the
// "MODERATION LABEL" sheet in Paper v3.dc.html), and inline ||spoilers|| (Sensitive & Alt.dc.html).

const stop = (event: MouseEvent) => event.stopPropagation();

/** Adult content can't be turned on here: a line with the Pod's own page for it. */
export function AdultContentWebNote({ className = "", tone = "page" }: { className?: string; tone?: "page" | "veil" }) {
  const { settings } = useContentLabelSettings();
  const url = settings?.settingsUrl ?? null;
  const host = url ? new URL(url).host : null;
  const colors = tone === "veil" ? ["text-[rgba(255,254,251,.72)]", "text-[#fffefb] underline underline-offset-2"] : ["text-ink2", "text-accent-ico"];
  const look = `text-[12.5px] leading-[1.45] ${colors[0]} [text-wrap:pretty] ${className}`;
  if (settings?.adultAge === "under") return <p className={look}><Trans>Adult content is only for people aged 18 or over, so it stays off for your account.</Trans></p>;
  return <p className={look}>
    <Trans>Adult content can only be turned on from the web</Trans>{host ? <> <Trans>at <a href={url ?? undefined} target="_blank" rel="noopener noreferrer" onClick={stop} className={`font-medium ${colors[1]}`}>{host}</a></Trans></> : t`, on your Pod’s settings page`}<Trans>. Once it’s on, it applies here too.</Trans>{settings?.adultAge === "unknown" && <> <Trans>You’ll be asked for your birth date there. Apps see only whether you’re 18 or over.</Trans></>}
  </p>;
}

/**
 * Under a search that left results for adults out: what is hidden (children), and where that is changed. Adult content
 * is turned on at the Pod; someone who turned it on and hides it all the same changes that in Settings.
 */
export function AdultLeftOut({ children, className = "" }: { children: ReactNode; className?: string }) {
  const { settings } = useContentLabelSettings();
  return <div role="status" className={`text-[12.5px] leading-[1.45] text-ink2 ${className}`}>
    <p className="font-medium text-ink">{children}</p>
    {settings?.adultContentEnabled
      ? <p className="mt-0.5"><Trans>Your content filters hide them. <button type="button" onClick={() => go("/settings/")} className="font-medium text-accent-ico">Open Settings</button>, then Moderation, to change that.</Trans></p>
      : <AdultContentWebNote className="mt-0.5"/>}
  </div>;
}

/** The design's label cover: the label, what it means, who applied it, Show post and Why?. */
export function LabelCover({ view, labels, onShow, onWhy, inset = "mx-5" }: { view: LabelView; labels?: PostLabel[]; onShow: () => void; onWhy: () => void; inset?: string }) {
  const text = useLabelText(view.reason, labels);
  const inform = text.severity === "inform";
  return <div onClick={stop} className={`${inset} mb-[3px] mt-[11px] flex flex-col gap-[9px] rounded-[13px] border border-rule bg-tint px-[14px] py-[13px]`}>
    <div className="flex items-center gap-2 text-[#a2571f] dark:text-[#d98a4e]">
      <Icon name={inform ? "info" : "warning"} size={15} className={inform ? "text-ink2" : ""}/>
      <span className="text-[13.5px] font-bold tracking-[-0.005em] text-ink">{text.name}</span>
    </div>
    {text.description && <div className="text-[11.5px] leading-[1.5] text-ink2 [text-wrap:pretty]">{text.description}</div>}
    <div className="font-mono text-[11px] uppercase tracking-[0.041em] text-ink2"><Trans>Labeled by {text.by}</Trans></div>
    {view.adultLocked && <AdultContentWebNote className="!text-[11.5px]"/>}
    <div className="flex items-center gap-2">
      {!view.noOverride && <button type="button" onClick={(event) => { event.stopPropagation(); onShow(); }} className="rounded-full border border-rule bg-surface px-[13px] py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.036em] text-ink"><Trans>Show post</Trans></button>}
      <button type="button" onClick={(event) => { event.stopPropagation(); onWhy(); }} className="p-0 text-[11.5px] font-semibold text-accent-ico"><Trans>Why?</Trans></button>
    </div>
  </div>;
}

/** The design's label chip: an informational label (or the label of an opened cover); opens the Why sheet. */
export function LabelChip({ reason, labels, onClick, inset = "mx-5" }: { reason: ModerationReason; labels?: PostLabel[]; onClick: () => void; inset?: string }) {
  const text = useLabelText(reason, labels);
  return <button type="button" onClick={(event) => { event.stopPropagation(); onClick(); }} className={`${inset} mt-2.5 flex flex-none items-center gap-[5px] self-start rounded-full border border-rule bg-transparent px-[9px] py-1 font-mono text-[11px] uppercase tracking-[0.041em] text-ink2`}>
    <Icon name={text.severity === "inform" ? "info" : "warning"} size={11}/>{text.name}
  </button>;
}

/** The design's "Hide post again" line under an opened cover. */
export function HideAgain({ label, onClick, inset = "mx-5" }: { label: string; onClick: () => void; inset?: string }) {
  return <button type="button" onClick={(event) => { event.stopPropagation(); onClick(); }} className={`${inset} mt-[11px] flex cursor-pointer items-center gap-1.5 self-start border-0 bg-transparent p-0 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2`}>
    <Icon name="eye-slash" size={12}/>{label}
  </button>;
}

/** Off, Warn, Hide. A label that only informs shows its badge instead of warning, and one that does neither has no middle. */
export function LabelSegments({ value, locked, disabled, label, definition, onPick }: { value: LabelVisibility; locked: boolean; disabled?: boolean; label: string; definition?: LabelDefinition | null; onPick: (value: LabelVisibility) => void }) {
  const warns = labelWarns(definition);
  const segments: [LabelVisibility, string][] = [["ignore", t`Off`], ...(warns === "nothing" ? [] : [["warn", warns === "badge" ? t`Badge` : t`Warn`] as [LabelVisibility, string]]), ["hide", t`Hide`]];
  const shown = warns === "nothing" && value === "warn" ? "ignore" : value;
  return <div role="radiogroup" aria-label={label} className="flex shrink-0 rounded-[10px] bg-chip p-[3px]">
    {segments.map(([option, text]) => <button key={option} type="button" role="radio" aria-checked={shown === option} disabled={locked || disabled} onClick={(event) => { event.stopPropagation(); onPick(option); }} className={`rounded-lg px-[11px] py-1.5 font-mono text-[11px] uppercase tracking-[0.036em] ${locked ? "opacity-40" : ""} ${shown === option ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>{text}</button>)}
  </div>;
}

function WhyEntry({ reason, labels, onDone }: { reason: ModerationReason; labels?: PostLabel[]; onDone: () => void }) {
  const text = useLabelText(reason, labels);
  const pod = useContentLabelSettings();
  const value = reason.label ?? "";
  const setting = pod.settings ? labelSetting(pod.settings, value, text.labeler, text.definition ?? (reason.adultOnly ? { adultOnly: true } : null)) : null;
  const locked = setting?.locked ?? reason.adultOnly === true;
  const inform = text.severity === "inform";
  const kicker = reason.kind === "account-label" ? t`Account label` : inform ? t`Informational label` : t`Warning label`;
  // System labels (!hide, !warn) are the labeler's moderators' and can't be changed.
  const fixed = value.startsWith("!");
  return <div className="border-t border-hair first:border-t-0">
    <div className="flex items-center gap-2 px-[18px] pb-1.5 pt-3.5">
      <Icon name={inform ? "info" : "warning"} size={15} filled className={inform ? "text-ink2" : "text-[#a2571f] dark:text-[#d98a4e]"}/>
      <span className="font-mono text-[11px] uppercase tracking-[0.045em] text-ink2">{kicker}</span>
    </div>
    <div className="px-[18px] pb-1.5 text-[15px] font-semibold tracking-[-0.01em] text-ink">{text.name}</div>
    {text.description && <div className="px-[18px] pb-[13px] text-[11.5px] leading-[1.5] text-ink2 [text-wrap:pretty]">{text.description}</div>}
    {text.labeler ? <button type="button" onClick={() => { onDone(); go(`/labelers/?did=${encodeURIComponent(text.labeler ?? "")}`); }} className="flex w-full items-center gap-[11px] border-t border-hair px-[18px] py-[11px] text-left">
      <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold text-ink">{text.by}</span><span className="mt-[3px] block truncate font-mono text-[11px] tracking-[0.023em] text-ink2">{text.labeler}</span></span>
      <Icon name="arrow-right" size={14} className="text-ink2"/>
    </button> : <div className="border-t border-hair px-[18px] py-[11px] text-[12.5px] text-ink2">{reason.kind === "self-label" ? t`The author labeled this post themselves.` : ""}</div>}
    {pod.signedIn && !fixed && <>
      <div className="flex items-center gap-3.5 border-t border-hair px-[18px] pb-1 pt-3">
        <div className="min-w-0 flex-1 text-[13.5px] font-medium text-ink"><Trans>What this does for you</Trans></div>
        <LabelSegments value={setting?.value ?? "warn"} locked={locked} disabled={!pod.settings || pod.saving} label={t`${text.name}: what this does for you`} definition={text.definition} onPick={(next) => { if (pod.settings) void pod.change(labelChange(pod.settings, text.labeler, value, next, text.definition ?? (reason.adultOnly ? { adultOnly: true } : null))); }}/>
      </div>
      {locked && <div className="px-[18px] pt-1.5 text-[11px] leading-[1.45] text-ink2"><Trans>Adult content is off, so this label stays hidden.</Trans></div>}
      {locked && <AdultContentWebNote className="px-[18px] pt-1.5 !text-[11px]"/>}
    </>}
    <div className="h-3"/>
  </div>;
}

/** Why a post is labeled: each label with what it means, who applied it (opens its labeler) and your setting. */
export function LabelWhySheet({ reasons, labels, unavailable, onClose }: { reasons: ModerationReason[]; labels?: PostLabel[]; unavailable?: boolean; onClose: () => void }) {
  const { error } = useContentLabelSettings();
  // On the page itself it would sit under the tab bar, which covered Done.
  return createPortal(<div className="fixed inset-0 z-[10000] flex items-end justify-center bg-[rgba(12,11,9,.42)] p-3.5 backdrop-blur-[3px]" onClick={(event) => { event.stopPropagation(); onClose(); }}>
    <section role="dialog" aria-modal="true" aria-label={t`Why this post is labeled`} onClick={stop} className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-[28px] border border-rule bg-surface shadow-2xl">
      {reasons.map((reason, index) => <WhyEntry key={`${reason.kind}:${reason.labeler ?? ""}:${reason.label ?? index}`} reason={reason} labels={labels} onDone={onClose}/>)}
      {unavailable && <p className="border-t border-hair px-[18px] py-2.5 text-[11.5px] leading-[1.5] text-ink2"><Trans>Some of your labelers couldn’t be reached just now, so this post may have more labels.</Trans></p>}
      {error && <p role="alert" className="border-t border-hair px-[18px] py-2.5 text-[11.5px] leading-[1.5] text-ink2">{error}</p>}
      <div className="border-t border-hair px-[18px] pb-4 pt-3.5">
        <button type="button" onClick={onClose} className="text-[12.5px] font-semibold text-accent-ico"><Trans>Done</Trans></button>
      </div>
      <div className="h-[env(safe-area-inset-bottom)]"/>
    </section>
  </div>, document.body);
}

/** The design's "Reveal all · N hidden" / "Hide all spoilers" line under a post with inline spoilers. */
function SpoilerAllButton({ hidden, total, onClick, inset }: { hidden: number; total: number; onClick: () => void; inset: string }) {
  if (total === 0) return null;
  return <HideAgain inset={inset} label={hidden === 0 ? t`Hide all spoilers` : t`Reveal all · ${hidden} hidden`} onClick={onClick}/>;
}

/**
 * A post body with ||inline spoilers||: each hidden behind an ink bar until tapped, and tapped again to hide.
 * `html` is already sanitized; only its text between tags is touched. Hashtags and mentions open in Paper; `links` are those the
 * network gave with a plain text.
 */
export function SpoilerBody({ text, html, links, lang, className, inset = "mx-5" }: { text: string; html?: string; links?: TextLink[]; lang?: string; className: string; inset?: string }) {
  const revealSpoilers = useSettingEnabled("reveal-spoilers");
  const [toggled, setToggled] = useState<Record<number, boolean>>({});
  const isOpen = (index: number) => toggled[index] ?? revealSpoilers;
  const runs = useMemo(() => (html ? null : spoilerRuns(text)), [html, text]);
  const htmlCount = useMemo(() => (html ? spoilerHtml(html, new Set())?.count ?? 0 : 0), [html]);
  const total = html ? htmlCount : runs?.filter((run) => run.index !== null).length ?? 0;
  const open = new Set(Array.from({ length: total }, (_, index) => index).filter(isOpen));
  const flip = (index: number) => setToggled((current) => ({ ...current, [index]: !(current[index] ?? revealSpoilers) }));
  const all = () => {
    const show = open.size < total;
    setToggled(Object.fromEntries(Array.from({ length: total }, (_, index) => [index, show])));
  };

  const linked = useMemo(() => (html ? linkedHtml(html) : ""), [html]);
  if (html) {
    const marked = total > 0 ? spoilerHtml(linked, open) : null;
    const onPress = (event: MouseEvent<HTMLDivElement> | KeyboardEvent<HTMLDivElement>) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>("[data-spoiler]");
      if (!target) return openTapped(event);
      if ("key" in event && event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      flip(Number(target.dataset.spoiler));
    };
    return <>
      {/* Sanitized by sanitizePostHtml before it reaches here; linkedHtml and spoilerHtml only wrap text runs. */}
      <div lang={lang} className={className} onClick={onPress} onKeyDown={onPress} dangerouslySetInnerHTML={{ __html: marked?.html ?? linked }}/>
      <SpoilerAllButton hidden={total - open.size} total={total} onClick={all} inset={inset}/>
    </>;
  }
  if (!runs) return text ? <div lang={lang} className={className}><PostText text={text} links={links}/></div> : null;
  // Where each run starts in the text, the || marks included, to move the links with it.
  const starts = runs.map((_, position) => runs.slice(0, position).reduce((at, run) => at + run.text.length + (run.index === null ? 0 : 4), 0));
  return <>
    <div className={className}>{runs.map((run, position) => {
      if (run.index === null) return <span key={position}><PostText text={run.text} links={links?.map((link) => ({ ...link, start: link.start - starts[position], end: link.end - starts[position] }))}/></span>;
      const mine = run.index;
      const shown = open.has(mine);
      return <span key={position} role="button" tabIndex={0} aria-label={shown ? t`Hide spoiler` : t`Show spoiler`} onClick={(event) => { event.stopPropagation(); flip(mine); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); flip(mine); } }} className={`paper-spoiler${shown ? " paper-spoiler-open" : ""}`}>{run.text}</span>;
    })}</div>
    <SpoilerAllButton hidden={total - open.size} total={total} onClick={all} inset={inset}/>
  </>;
}
