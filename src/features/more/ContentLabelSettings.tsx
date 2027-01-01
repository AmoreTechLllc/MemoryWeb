import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import type { Router } from "framework7/types";
import Icon from "../../components/ui/Icon";
import Screen from "../../components/Screen";
import { AdultContentWebNote, LabelSegments } from "../../components/ContentLabels";
import { goBack } from "../../lib/nav";
import { getPlatform } from "../../lib/platform";
import {
  GLOBAL_LABEL_DEFAULTS,
  MAX_LABELERS,
  isLabelerDid, labelerByHandle, labelerTyped,
  labelDescription,
  labelChange,
  labelName,
  labelSetting,
  shortDid,
  useContentLabelSettings,
  useLabelerDefinitions,
  type LabelDefinition,
  type LabelerDefinitions,
  type PodLabeler,
} from "../../lib/api/contentLabels";
import { labelCount } from "../../lib/i18n/counts";
import { ExploreLabelers } from "./ExploreLabelers";
import { LabelerFace } from "./LabelerFace";

// The Labelers page and labeler sheet, and the Content filters and Warnings & media rows of Settings, from the
// account's Pod (Paper v3.dc.html: LABELERS, LABELER, "Content filters", "Warnings & media"). Paper only shows
// adult content's state: the owner turns it on or off on the Pod's own website.

type Pod = ReturnType<typeof useContentLabelSettings>;

/** Memory hasn't been allowed the account's moderation settings, the Pod didn't answer, or a change failed. */
export function PodLabelsNotice({ pod, what = t`your labelers and content filters` }: { pod: Pod; what?: string }) {
  if (pod.accessNeeded) {
    return <div role="status" className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-rule bg-surface px-4 py-3">
      <Icon name="shield-check" size={20} className="shrink-0 text-accent"/>
      <p className="min-w-0 flex-1 text-[13px] leading-[1.4]"><Trans>Your Pod needs your OK before Paper can read and change {what}.</Trans></p>
      {pod.accessNeeded.url && <a href={pod.accessNeeded.url} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-white"><Trans>Review on your Pod</Trans></a>}
    </div>;
  }
  if (pod.error || (pod.status === "error" && !pod.settings)) {
    return <div role="alert" className="px-5 pt-3 text-[12px] text-ink2">{pod.error ?? t`Your Pod didn't answer.`}<button type="button" disabled={pod.saving} onClick={() => { void pod.reload(); }} className="ml-2 font-semibold text-accent disabled:opacity-60"><Trans>Try again</Trans></button></div>;
  }
  return null;
}

function Switch({ on, label, disabled, onFlip }: { on: boolean; label: string; disabled?: boolean; onFlip?: () => void }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} aria-disabled={disabled} disabled={disabled} onClick={onFlip} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors ${disabled ? "cursor-not-allowed opacity-55" : ""} ${on ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button>;
}

function Row({ title, hint, children }: { title: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return <div className="flex items-center gap-4 border-t border-hair px-5 py-3.5"><div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">{title}</div>{hint && <div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2">{hint}</div>}</div>{children}</div>;
}

/**
 * Settings > Moderation > Warnings & media: Expand content warnings and Reveal sensitive media are the Pod's
 * (every app reads them there); Reveal hidden text and the alt-text rows stay on this device.
 */
export function WarningsMediaRows({ localSwitch }: { localSwitch: (id: string, title: string, hint: string) => ReactNode }) {
  const pod = useContentLabelSettings();
  if (!pod.signedIn) {
    return <>{[
      localSwitch("expand-cw", t`Expand content warnings by default`, t`Post bodies open on arrival. The caution chip stays.`),
      localSwitch("reveal-media", t`Reveal sensitive media by default`, t`Skips the veil on other people’s photos, GIFs and video.`),
    ]}</>;
  }
  const settings = pod.settings;
  const media = settings?.sensitiveMedia ?? "warn";
  return <>
    <Row title={t`Expand content warnings by default`} hint={t`Post bodies open on arrival. The caution chip stays.`}>
      <Switch on={settings?.expandContentWarnings === true} label={t`Expand content warnings by default`} disabled={!settings} onFlip={() => { if (settings) void pod.change({ expandContentWarnings: !settings.expandContentWarnings }); }}/>
    </Row>
    <Row title={t`Reveal sensitive media by default`} hint={media === "hide" ? t`Posts with media marked sensitive are left out of your feeds. Switch on to show them unveiled.` : t`Skips the veil on other people’s photos, GIFs and video.`}>
      <Switch on={media === "off"} label={t`Reveal sensitive media by default`} disabled={!settings} onFlip={() => { if (settings) void pod.change({ sensitiveMedia: media === "off" ? "warn" : "off" }); }}/>
    </Row>
  </>;
}

/** Settings > Moderation > Content filters: adult content's state on the Pod, then Bluesky's global labels. */
export function ContentFilterRows() {
  const pod = useContentLabelSettings();
  const settings = pod.settings;
  const adultOn = settings?.adultContentEnabled === true;
  const globals = settings?.globalLabels ?? GLOBAL_LABEL_DEFAULTS;
  return <>
    <div className="border-t border-hair px-5 py-3.5">
      <div className="flex items-center gap-4">
        <div className={`min-w-0 flex-1 text-[14.5px] font-medium ${adultOn ? "text-ink" : "text-ink2"}`}><Trans>Adult content</Trans></div>
        <span className="font-mono text-[11px] uppercase tracking-[0.036em] text-ink2">{adultOn ? t`On` : t`Disabled`}</span>
        <Switch on={adultOn} label={t`Adult content`} disabled/>
      </div>
      {adultOn
        ? <p className="mt-2 text-[12.5px] leading-[1.45] text-ink2 [text-wrap:pretty]"><Trans>Adult labels behave like any other: off, warn or hide, your choice. It was turned on from the web, and only goes off there too.</Trans></p>
        : <AdultContentWebNote className="mt-2"/>}
    </div>
    {[...globals].sort((a, b) => Number(b.adultOnly) - Number(a.adultOnly)).map((item) => {
      const locked = item.adultOnly && !adultOn;
      const value = locked ? "hide" : item.visibility ?? item.defaultVisibility;
      const name = labelName(item.label);
      return <div key={item.label} className="border-t border-hair px-5 py-3.5">
        <div className="flex items-start gap-3.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-[7px]"><span className="text-[14.5px] font-medium">{name}</span>{item.adultOnly && <span className="rounded-full border border-rule px-1.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.036em] text-ink2"><Trans>Adult</Trans></span>}</div>
            <div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2 [text-wrap:pretty]">{locked ? t`Hidden while adult content is off.` : labelDescription(item.label)}</div>
          </div>
          <LabelSegments value={value} locked={locked} disabled={!settings || !pod.signedIn} label={name} onPick={(next) => { if (settings) void pod.change(labelChange(settings, null, item.label, next, { adultOnly: item.adultOnly, defaultSetting: item.defaultVisibility })); }}/>
        </div>
      </div>;
    })}
    <p className="border-t border-hair px-5 py-2.5 text-[11.5px] leading-[1.5] text-ink2">{pod.signedIn ? t`Warn keeps the post in place behind a cover you can open. Hide takes it out of the feed entirely.` : t`Sign in to choose these. They’re kept on your Pod, so every app you use follows them.`}</p>
  </>;
}

type LabelerRow = PodLabeler & { on: boolean };
type Profile = LabelerDefinitions["profile"];

function LabelerSheet({ row, profile, pod, gone, full, definitions, status, onClose, onToggle }: { row: LabelerRow; profile: Profile; pod: Pod; gone: boolean; full: boolean; definitions: LabelDefinition[] | null; status: string; onClose: () => void; onToggle: () => void }) {
  const settings = pod.settings;
  const name = row.name ?? profile?.name ?? profile?.handle ?? shortDid(row.did);
  // System labels (!hide, !warn) are the labeler's moderators' and can't be set.
  const values = (definitions ?? []).filter((item) => !item.identifier.startsWith("!"));
  // On the page itself it would sit under the tab bar, which covered Done.
  return createPortal(<div className="fixed inset-0 z-[10000] flex items-end justify-center bg-[rgba(12,11,9,.42)] p-3.5 backdrop-blur-[3px]" onClick={onClose}>
    <section role="dialog" aria-modal="true" aria-label={t`${name} details`} onClick={(event) => event.stopPropagation()} className="max-h-[88dvh] w-full max-w-md overflow-hidden rounded-[28px] border border-rule bg-surface shadow-2xl">
      <div className="px-4.5 pb-1 pt-3.5 font-mono text-[11px] uppercase tracking-[0.045em] text-ink2"><Trans>Labeler</Trans></div>
      <div className="flex items-center gap-3 px-4.5 pb-3">
        <LabelerFace name={name} src={profile?.avatar}/>
        <div className="min-w-0 flex-1"><h2 className="text-[15px] font-semibold tracking-[-0.01em]">{name}</h2><p className="mt-0.75 truncate font-mono text-[11px] tracking-[0.023em] text-ink2">{profile?.handle ?? row.did}</p></div>
        {!row.builtin && <button type="button" disabled={pod.saving || !settings || (full && !row.on)} onClick={onToggle} className={`rounded-full border px-3.5 py-1.75 font-mono text-[11px] font-semibold uppercase tracking-[0.036em] disabled:opacity-60 ${row.on ? "border-rule bg-transparent text-ink2" : "border-accent bg-accent text-white"}`}>{row.on ? t`Subscribed` : t`Subscribe`}</button>}
      </div>
      {profile?.description && <p className="line-clamp-4 whitespace-pre-line px-4.5 pb-3 text-[12.5px] leading-[1.45] text-ink2 [overflow-wrap:anywhere]">{profile.description}</p>}
      {full && !row.on && <p className="px-4.5 pb-3 text-[11.5px] leading-normal text-ink2"><Trans>You can subscribe to {MAX_LABELERS} labelers at most.</Trans></p>}
      {pod.error && <p role="alert" className="px-4.5 pb-3 text-[11.5px] leading-normal text-ink2">{pod.error}</p>}
      {row.builtin && <p className="px-4.5 pb-3 text-[11.5px] leading-normal text-ink2"><Trans>Built in. This one cannot be switched off.</Trans></p>}
      <div className="border-t border-hair px-4.5 pb-0.75 pt-2.75 font-mono text-[11px] uppercase tracking-[0.045em] text-ink2"><Trans>Labels it applies</Trans></div>
      <div className="max-h-[min(44vh,290px)] overflow-y-auto">
        {values.length === 0 && <p className="border-t border-hair px-4.5 py-3 text-[12px] leading-normal text-ink2">{gone ? t`This labeler no longer exists.` : status === "loading" ? t`Reading this labeler’s labels…` : status === "error" || (definitions === null) ? t`This labeler’s labels couldn’t be read just now.` : t`This labeler hasn’t published any labels.`}</p>}
        {values.map((definition) => {
          const setting = settings ? labelSetting(settings, definition.identifier, row.did, definition) : { value: definition.adultOnly ? "hide" as const : definition.defaultSetting, locked: definition.adultOnly };
          const labelTitle = labelName(definition.identifier, definition);
          return <article key={definition.identifier} className="border-t border-hair px-4.5 py-3">
            <div className="flex items-center gap-3.5">
              <div className="min-w-0 flex-1"><h3 className="text-[13.5px] font-semibold">{labelTitle}</h3>{labelDescription(definition.identifier, definition) && <p className="mt-0.75 text-[11px] leading-[1.45] text-ink2 [text-wrap:pretty]">{labelDescription(definition.identifier, definition)}</p>}</div>
              <LabelSegments value={setting.value} locked={setting.locked} disabled={!settings || !row.on || pod.saving} label={labelTitle} definition={definition} onPick={(next) => { if (settings) void pod.change(labelChange(settings, row.did, definition.identifier, next, definition)); }}/>
            </div>
            {setting.locked && <p className="mt-1.75 font-mono text-[11px] uppercase tracking-[0.041em] text-ink2"><Trans>Needs adult content on</Trans></p>}
          </article>;
        })}
        {values.some((item) => item.adultOnly) && settings && !settings.adultContentEnabled && <AdultContentWebNote className="border-t border-hair px-4.5 py-3 !text-[11.5px]"/>}
      </div>
      <div className="border-t border-hair px-4.5 pb-4 pt-3"><button type="button" onClick={onClose} className="text-[12.5px] font-semibold text-accent-ico"><Trans>Done</Trans></button></div>
      <div className="h-[env(safe-area-inset-bottom)]"/>
    </section>
  </div>, document.body);
}

export function LabelersPage({ f7route }: { f7route?: Router.Route }) {
  const ios = getPlatform() === "ios";
  const pod = useContentLabelSettings();
  const settings = pod.settings;
  const asked = typeof f7route?.query?.did === "string" && isLabelerDid(f7route.query.did) ? f7route.query.did : null;
  const [selected, setSelected] = useState<string | null>(asked);
  // A labeler unsubscribed on this screen stays listed, switched off, until the screen is left, so it can be put back.
  const [left, setLeft] = useState<PodLabeler[]>([]);
  const [adding, setAdding] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);

  const subscribed = settings?.labelers ?? [];
  const rows: LabelerRow[] = [
    ...subscribed.map((item) => ({ ...item, on: true })),
    ...left.filter((item) => !subscribed.some((sub) => sub.did === item.did)).map((item) => ({ ...item, on: false })),
  ];
  // A labeler the account doesn't subscribe to, opened from a label ("Why?") or from Explore.
  // It is only looked at, so it isn't in the list, and the list isn't read again for it.
  const looked: LabelerRow | null = selected && !rows.some((row) => row.did === selected) ? { did: selected, name: null, enabled: false, builtin: false, on: false } : null;
  const { byDid, status } = useLabelerDefinitions(rows.map((row) => row.did));
  const other = useLabelerDefinitions(looked ? [looked.did] : []);
  const builtin = subscribed.find((item) => item.builtin);
  // Gone, not just out of reach: its account answered that it has no labeler ("unavailable" and the like may pass).
  const isGone = (did: string) => byDid.get(did)?.status === "not_found";
  const gone = subscribed.filter((item) => !item.builtin && isGone(item.did));
  const open = rows.find((row) => row.did === selected) ?? looked;
  const opened = open ? (looked ? other : { byDid, status }) : null;
  const openInfo = open ? opened?.byDid.get(open.did) : undefined;

  const toggle = (row: LabelerRow) => {
    if (row.on) {
      setLeft((current) => [...current.filter((item) => item.did !== row.did), row]);
      void pod.change({ labelers: { remove: [row.did] } });
    } else {
      void pod.change({ labelers: { add: [row.did] } });
    }
  };
  const add = async () => {
    if (finding || pod.saving || !settings) return;
    const typed = labelerTyped(adding);
    if (!typed) {
      setAddError(t`Enter the labeler’s handle, such as @moderation.bsky.app, or its DID.`);
      return;
    }
    setAddError(null);
    let did: string;
    if ("did" in typed) did = typed.did;
    else {
      setFinding(true);
      const found = await labelerByHandle(typed.handle);
      setFinding(false);
      if (typeof found === "string") {
        const handle = `@${typed.handle}`;
        setAddError(found === "nobody" ? t`Nobody on Bluesky has the handle ${handle}.` : found === "no-labeler" ? t`${handle} is an account, but not a labeler.` : t`Couldn’t look up that handle. Try again in a moment.`);
        return;
      }
      did = found.did;
    }
    if (subscribed.some((item) => item.did === did)) {
      setAddError(t`You already subscribe to this labeler.`);
      return;
    }
    if (subscribed.length >= MAX_LABELERS) {
      setAddError(t`You can subscribe to ${MAX_LABELERS} labelers at most.`);
      return;
    }
    setAddError(null);
    setAdding("");
    void pod.change({ labelers: { add: [did] } }).then((done) => { if (done) setSelected(did); });
  };

  return (
    <Screen ownHeader>
      <div aria-hidden="true" className={ios ? "h-12.5" : "h-8.5"} />
      <header className="border-b border-rule bg-surface px-4.5 pb-3.25 pt-1.5">
        <div className="relative flex h-8 items-center">
          <button type="button" onClick={() => goBack("/settings/")} aria-label={t`Back`} className="grid h-8 w-8 place-items-center rounded-full border border-rule bg-transparent"><Icon name="arrow-left" size={14} /></button>
          <h1 className="pointer-events-none absolute inset-x-12 text-center font-serif text-[23px] font-semibold tracking-[-0.02em]"><Trans>Labelers.</Trans></h1>
        </div>
      </header>
      <p className="px-5 pb-3.5 pt-3.75 text-[12.5px] leading-normal text-ink2"><Trans>Labelers annotate posts and accounts. You choose which ones apply to your feed, and what each of their labels does. Who you subscribe to stays private.</Trans></p>
      <PodLabelsNotice pod={pod} what={t`your labelers`}/>
      {!pod.signedIn ? <p className="px-5 pb-10 pt-2 text-[12.5px] leading-normal text-ink2"><Trans>Sign in to choose your labelers. They’re kept on your Pod, so every app you use follows them.</Trans></p> : !settings && pod.status !== "error" ? <p className="px-5 py-4 text-[12.5px] text-ink2"><Trans>Reading your Pod…</Trans></p> : <>
        {gone.length > 0 && <div role="status" className="mx-4 mb-3 flex items-center gap-3 rounded-2xl border border-rule bg-surface px-4 py-3">
          <Icon name="info" size={20} className="shrink-0 text-ink2"/>
          <p className="min-w-0 flex-1 text-[13px] leading-[1.4]"><Trans>Some labelers in your list no longer exist. They take up slots and label nothing.</Trans></p>
          <button type="button" disabled={pod.saving} onClick={() => { void pod.change({ labelers: { remove: gone.map((item) => item.did) } }); }} className="shrink-0 rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-white disabled:opacity-60"><Trans>Remove</Trans></button>
        </div>}
        <h2 className="px-5 pb-[9px] pt-1 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2"><Trans>Your labelers</Trans></h2>
        {rows.length === 0 && <p className="px-5 text-[12.5px] leading-normal text-ink2"><Trans>None yet. Explore below to find some.</Trans></p>}
        {rows.length > 0 && <div className="border-y border-rule bg-surface">
          {rows.map((row) => {
            const profile = byDid.get(row.did)?.profile ?? null;
            const name = row.name ?? profile?.name ?? profile?.handle ?? shortDid(row.did);
            const count = byDid.get(row.did)?.definitions.filter((item) => !item.identifier.startsWith("!")).length;
            const state = row.builtin ? t`Always on` : isGone(row.did) ? t`Gone` : row.on ? t`Subscribed` : t`Off`;
            return <button key={row.did} type="button" onClick={() => setSelected(row.did)} className="flex w-full items-center gap-3.25 border-t border-hair px-5 py-3.5 text-left first:border-t-0">
              <LabelerFace name={name} src={profile?.avatar}/>
              <span className="min-w-0 flex-1"><span className="block truncate text-[14.5px] font-medium">{name}</span><span className="mt-0.5 block truncate font-mono text-[11px] text-ink2">{profile?.handle ?? shortDid(row.did)}{count !== undefined ? ` · ${labelCount(count)}` : ""}</span></span>
              <span className={`shrink-0 font-mono text-[11px] uppercase tracking-[0.027em] ${row.on && !row.builtin && !isGone(row.did) ? "text-accent" : "text-ink2"}`}>{state}</span>
              <Icon name="arrow-right" size={13} className="shrink-0 text-ink2" />
            </button>;
          })}
        </div>}
        <p className="px-5 pt-3.5 text-[11.5px] leading-normal text-ink2"><Trans>Labeler slots: {subscribed.length} of {MAX_LABELERS} used.</Trans>{builtin ? <> <Trans>Subscribing adds their labels to what you already see from {builtin.name ?? t`your built-in labeler`}.</Trans></> : ""}</p>
        <ExploreLabelers subscribed={subscribed.map((item) => item.did)} onOpen={setSelected}/>
        <section className="mt-[22px]">
          <h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2"><Trans>Add by handle</Trans></h2>
          <div className="border-y border-rule bg-surface px-5 py-3.5">
            <label className="block text-[13px] font-semibold"><Trans>Labeler’s handle</Trans><input value={adding} readOnly={finding} onChange={(event) => { setAdding(event.target.value); setAddError(null); }} onKeyDown={(event) => { if (event.key === "Enter") void add(); }} placeholder="@moderation.bsky.app" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} className="mt-2 h-11 w-full rounded-xl border border-rule bg-bg px-3 font-mono text-[13px] outline-none"/></label>
            {addError && <p role="alert" className="mt-2 text-[12px] text-ink2">{addError}</p>}
            <button type="button" disabled={finding || pod.saving || !adding.trim() || !settings} onClick={() => void add()} className="mt-3 w-full rounded-full border border-accent bg-accent px-4 py-2.5 text-[13px] font-semibold text-white disabled:opacity-50"><Trans>Subscribe</Trans></button>
          </div>
        </section>
        <div className="h-10"/>
      </>}

      {open && pod.signedIn && <LabelerSheet row={open} profile={openInfo?.profile ?? null} pod={pod} gone={openInfo?.status === "not_found"} full={subscribed.length >= MAX_LABELERS} definitions={openInfo?.definitions ?? (opened?.status === "loading" ? [] : null)} status={opened?.status ?? "ready"} onClose={() => setSelected(null)} onToggle={() => toggle(open)}/>}
    </Screen>
  );
}
