import { useMemo, useState } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import Icon from "./ui/Icon";
import { go } from "../lib/nav";
import { useSettingEnabled } from "../lib/settings";
import { labelChange, labelSetting, useContentLabelSettings, type LabelVisibility } from "../lib/api/contentLabels";
import { useLabelText } from "../lib/contentLabelHooks";
import type { ModerationReason, PostLabel } from "../lib/api/types";
import { spoilerHtml, spoilerRuns, type LabelView } from "../lib/moderationView";

// The label cover, label chip, label media veil and "Why?" sheet of the Paper design (Post.dc.html; the
// "MODERATION LABEL" sheet in Paper v3.dc.html), and inline ||spoilers|| (Sensitive & Alt.dc.html).

const stop = (event: MouseEvent) => event.stopPropagation();

/** Adult content can't be turned on here: a line with the Pod's own page for it. */
export function AdultContentWebNote({ className = "", tone = "page" }: { className?: string; tone?: "page" | "veil" }) {
  const { settings } = useContentLabelSettings();
  const url = settings?.settingsUrl ?? null;
  const host = url ? new URL(url).host : null;
  const colors = tone === "veil" ? ["text-[rgba(255,254,251,.72)]", "text-[#fffefb] underline underline-offset-2"] : ["text-ink2", "text-accent-ico"];
  return <p className={`text-[12.5px] leading-[1.45] ${colors[0]} [text-wrap:pretty] ${className}`}>
    Adult content can only be turned on from the web{host ? <> at <a href={url ?? undefined} target="_blank" rel="noopener noreferrer" onClick={stop} className={`font-medium ${colors[1]}`}>{host}</a></> : ", on your Pod’s settings page"}. Once it’s on, it applies here too.
  </p>;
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
    <div className="font-mono text-[11px] uppercase tracking-[0.041em] text-ink2">Labeled by {text.by}</div>
    {view.adultLocked && <AdultContentWebNote className="!text-[11.5px]"/>}
    <div className="flex items-center gap-2">
      {!view.noOverride && <button type="button" onClick={(event) => { event.stopPropagation(); onShow(); }} className="rounded-full border border-rule bg-surface px-[13px] py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.036em] text-ink">Show post</button>}
      <button type="button" onClick={(event) => { event.stopPropagation(); onWhy(); }} className="p-0 text-[11.5px] font-semibold text-accent-ico">Why?</button>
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

/**
 * The design's media veil for a label that blurs media: the label and who applied it; tap to reveal. Locked (it
 * can't be revealed here), it shows the lock, and for adult content the design's lock note and the Pod's page.
 */
export function LabelMediaVeil({ view, labels, onReveal }: { view: LabelView; labels?: PostLabel[]; onReveal: () => void }) {
  const text = useLabelText(view.reason, labels);
  const body = <>
    <span className="flex items-center gap-[7px] rounded-full border border-white/[.22] bg-[rgba(12,11,9,.62)] px-[13px] py-[7px] font-mono text-[11px] font-semibold uppercase tracking-[0.036em] text-[#fffefb]">
      <Icon name={view.noOverride ? "lock" : "eye-slash"} size={13}/>{text.name}
    </span>
    <span className="font-mono text-[11px] tracking-[0.027em] text-[rgba(255,254,251,.72)]">{view.adultLocked ? "Adult content is off, so this label stays hidden." : `Labeled by ${text.by}`}</span>
    {view.adultLocked && <AdultContentWebNote tone="veil" className="max-w-[300px] !text-[11.5px]"/>}
  </>;
  const cls = "absolute inset-0 z-[5] flex flex-col items-center justify-center gap-[9px] border-0 bg-[rgba(12,11,9,.18)] px-4 py-0 text-center backdrop-blur-[22px] backdrop-saturate-[.8]";
  return view.noOverride
    ? <div onClick={stop} className={cls}>{body}</div>
    : <button type="button" onClick={(event) => { event.stopPropagation(); onReveal(); }} className={`${cls} cursor-pointer`}>{body}</button>;
}

/** The round "Hide media again" button over revealed media (design: reVeilStyle). */
export function HideMediaAgain({ onClick }: { onClick: () => void }) {
  return <button type="button" aria-label="Hide media again" onClick={(event) => { event.stopPropagation(); onClick(); }} className="absolute left-[10px] top-[9px] z-[4] flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-full border border-white/[.24] bg-[rgba(12,11,9,.6)] p-0 text-[#fffefb] backdrop-blur-[8px]">
    <Icon name="eye-slash" size={15}/>
  </button>;
}

/** The design's "Hide post again" line under an opened cover. */
export function HideAgain({ label, onClick, inset = "mx-5" }: { label: string; onClick: () => void; inset?: string }) {
  return <button type="button" onClick={(event) => { event.stopPropagation(); onClick(); }} className={`${inset} mt-[11px] flex cursor-pointer items-center gap-1.5 self-start border-0 bg-transparent p-0 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2`}>
    <Icon name="eye-slash" size={12}/>{label}
  </button>;
}

const SEGMENTS: [LabelVisibility, string][] = [["ignore", "Off"], ["warn", "Warn"], ["hide", "Hide"]];

export function LabelSegments({ value, locked, disabled, label, onPick }: { value: LabelVisibility; locked: boolean; disabled?: boolean; label: string; onPick: (value: LabelVisibility) => void }) {
  return <div role="radiogroup" aria-label={label} className="flex shrink-0 rounded-[10px] bg-chip p-[3px]">
    {SEGMENTS.map(([option, text]) => <button key={option} type="button" role="radio" aria-checked={value === option} disabled={locked || disabled} onClick={(event) => { event.stopPropagation(); onPick(option); }} className={`rounded-lg px-[11px] py-1.5 font-mono text-[11px] uppercase tracking-[0.036em] ${locked ? "opacity-40" : ""} ${value === option ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>{text}</button>)}
  </div>;
}

function WhyEntry({ reason, labels, onDone }: { reason: ModerationReason; labels?: PostLabel[]; onDone: () => void }) {
  const text = useLabelText(reason, labels);
  const pod = useContentLabelSettings();
  const value = reason.label ?? "";
  const setting = pod.settings ? labelSetting(pod.settings, value, text.labeler, text.definition ?? (reason.adultOnly ? { adultOnly: true } : null)) : null;
  const locked = setting?.locked ?? reason.adultOnly === true;
  const inform = text.severity === "inform";
  const kicker = reason.kind === "account-label" ? "Account label" : inform ? "Informational label" : "Warning label";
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
    </button> : <div className="border-t border-hair px-[18px] py-[11px] text-[12.5px] text-ink2">{reason.kind === "self-label" ? "The author labeled this post themselves." : ""}</div>}
    {pod.signedIn && !fixed && <>
      <div className="flex items-center gap-3.5 border-t border-hair px-[18px] pb-1 pt-3">
        <div className="min-w-0 flex-1 text-[13.5px] font-medium text-ink">What this does for you</div>
        <LabelSegments value={setting?.value ?? "warn"} locked={locked} disabled={!pod.settings || pod.saving} label={`${text.name}: what this does for you`} onPick={(next) => { if (pod.settings) void pod.change(labelChange(pod.settings, text.labeler, value, next, text.definition ?? (reason.adultOnly ? { adultOnly: true } : null))); }}/>
      </div>
      {locked && <div className="px-[18px] pt-1.5 text-[11px] leading-[1.45] text-ink2">Adult content is off, so this label stays hidden.</div>}
      {locked && <AdultContentWebNote className="px-[18px] pt-1.5 !text-[11px]"/>}
    </>}
    <div className="h-3"/>
  </div>;
}

/** Why a post is labeled: each label with what it means, who applied it (opens its labeler) and your setting. */
export function LabelWhySheet({ reasons, labels, unavailable, onClose }: { reasons: ModerationReason[]; labels?: PostLabel[]; unavailable?: boolean; onClose: () => void }) {
  const { error } = useContentLabelSettings();
  return <div className="fixed inset-0 z-[10000] flex items-end justify-center bg-[rgba(12,11,9,.42)] p-3.5 backdrop-blur-[3px]" onClick={(event) => { event.stopPropagation(); onClose(); }}>
    <section role="dialog" aria-modal="true" aria-label="Why this post is labeled" onClick={stop} className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-[28px] border border-rule bg-surface shadow-2xl">
      {reasons.map((reason, index) => <WhyEntry key={`${reason.kind}:${reason.labeler ?? ""}:${reason.label ?? index}`} reason={reason} labels={labels} onDone={onClose}/>)}
      {unavailable && <p className="border-t border-hair px-[18px] py-2.5 text-[11.5px] leading-[1.5] text-ink2">Some of your labelers couldn’t be reached just now, so this post may have more labels.</p>}
      {error && <p role="alert" className="border-t border-hair px-[18px] py-2.5 text-[11.5px] leading-[1.5] text-ink2">{error}</p>}
      <div className="border-t border-hair px-[18px] pb-4 pt-3.5">
        <button type="button" onClick={onClose} className="text-[12.5px] font-semibold text-accent-ico">Done</button>
      </div>
      <div className="h-[env(safe-area-inset-bottom)]"/>
    </section>
  </div>;
}

/** The design's "Reveal all · N hidden" / "Hide all spoilers" line under a post with inline spoilers. */
function SpoilerAllButton({ hidden, total, onClick, inset }: { hidden: number; total: number; onClick: () => void; inset: string }) {
  if (total === 0) return null;
  return <HideAgain inset={inset} label={hidden === 0 ? "Hide all spoilers" : `Reveal all · ${hidden} hidden`} onClick={onClick}/>;
}

/**
 * A post body with ||inline spoilers||: each hidden behind an ink bar until tapped, and tapped again to hide.
 * `html` is already sanitized; only its text between tags is touched.
 */
export function SpoilerBody({ text, html, className, inset = "mx-5" }: { text: string; html?: string; className: string; inset?: string }) {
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

  if (html) {
    const marked = total > 0 ? spoilerHtml(html, open) : null;
    const onSpoiler = (event: MouseEvent<HTMLDivElement> | KeyboardEvent<HTMLDivElement>) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>("[data-spoiler]");
      if (!target) return;
      if ("key" in event && event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      flip(Number(target.dataset.spoiler));
    };
    return <>
      {/* Sanitized by sanitizePostHtml before it reaches here; spoilerHtml only wraps text runs in spans. */}
      <div className={className} onClick={marked ? onSpoiler : undefined} onKeyDown={marked ? onSpoiler : undefined} dangerouslySetInnerHTML={{ __html: marked?.html ?? html }}/>
      <SpoilerAllButton hidden={total - open.size} total={total} onClick={all} inset={inset}/>
    </>;
  }
  if (!runs) return text ? <div className={className}>{text}</div> : null;
  return <>
    <div className={className}>{runs.map((run, position) => {
      if (run.index === null) return <span key={position}>{run.text}</span>;
      const mine = run.index;
      const shown = open.has(mine);
      return <span key={position} role="button" tabIndex={0} aria-label={shown ? "Hide spoiler" : "Show spoiler"} onClick={(event) => { event.stopPropagation(); flip(mine); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); flip(mine); } }} className={`paper-spoiler${shown ? " paper-spoiler-open" : ""}`}>{run.text}</span>;
    })}</div>
    <SpoilerAllButton hidden={total - open.size} total={total} onClick={all} inset={inset}/>
  </>;
}
