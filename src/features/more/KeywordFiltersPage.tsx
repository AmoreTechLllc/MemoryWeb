import { t } from "@lingui/core/macro";
import { Plural, Trans } from "@lingui/react/macro";
import { useState } from "react";
import { createPortal } from "react-dom";
import Icon from "../../components/ui/Icon";
import PageHeader from "../../components/Pageheader";
import Screen from "../../components/Screen";
import { broaderKeywordTerms, relatedKeywordTerms } from "../../lib/keywordFilters";
import { useKeywordFilterList, type FilterAction as SyncFilterAction, type FilterPrivacy, type PaperKeywordFilter } from "../../lib/api/keywordFilterSync";
import { filterCount, groupCount } from "../../lib/i18n/counts";
import { named } from "../../lib/i18n/named";

type FilterAction = SyncFilterAction;
type KeywordFilter = PaperKeywordFilter;
const CONTEXTS = ["Home feed", "Discover", "Subscribed feeds", "Replies and threads", "Profiles", "Search results", "Messages", "Notifications"];
const REACH_NAMES = ["Exact wording", "Related wording", "Broader meaning"];
/** Examples for the design without an account. They speak of mutes and blocks nobody made, so a real account never sees them. */
const sampleSuggestions = [
  ["#S4Finale", "Close to your Spoilers filter, and rising in feeds you follow"],
  ["pump and dump", "Used by 4 accounts you muted"],
  ["the yard sale", "Means the same as takeover bid, which you already filter"],
  ["claw machine", "Used by 2 accounts you blocked"],
];
const suggestedTerms = (word: string) => {
  const key = word.toLowerCase();
  if (key.includes("spoiler") || key.includes("season") || key.includes("finale")) return ["ending", "plot reveal", "finale"];
  if (key.includes("gore") || key.includes("injury")) return ["graphic injury", "blood", "graphic violence"];
  if (key.includes("crypto")) return ["cryptocurrency", "bitcoin", "blockchain", "token"];
  if (key.includes("takeover")) return ["acquisition offer", "buyout bid"];
  return [];
};
const ACTIONS: { id: FilterAction; label: string; detail: string }[] = [
  { id: "drop", label: t`Hide completely`, detail: t`The post is removed before the feed is drawn.` },
  { id: "warn", label: t`Show a warning`, detail: t`The post stays behind a warning you can open.` },
  { id: "dim", label: t`Dim the post`, detail: t`The post remains visible with less emphasis.` },
  { id: "blur", label: t`Blur media`, detail: t`Text stays visible; attached media is blurred.` },
  { id: "tag", label: t`Mark the post`, detail: t`Add a filter label without hiding anything.` },
];
const seedFilters: KeywordFilter[] = [
  { id: "kw1", word: "finale twist", group: "Spoilers", action: "drop", reach: 2, terms: ["ending", "plot reveal", "finale"], scope: "Text and tags", expires: "7 days", paused: false, whole: true, contexts: ["Home feed", "Discover", "Subscribed feeds", "Replies and threads", "Search results"] },
  { id: "kw2", word: "season 4", group: "Spoilers", action: "drop", reach: 2, terms: ["ending", "plot reveal", "finale"], scope: "Text and tags", expires: "7 days", paused: false, whole: true, contexts: ["Home feed", "Discover", "Subscribed feeds", "Replies and threads", "Search results"] },
  { id: "kw3", word: "#StopDropAndRoll", group: "", action: "warn", reach: 0, terms: [], scope: "Tags only", expires: "Never", paused: false, whole: true, contexts: ["Home feed", "Discover", "Subscribed feeds", "Replies and threads"] },
  { id: "kw4", word: "takeover bid", group: "Harbour", action: "dim", reach: 1, terms: ["acquisition offer", "buyout bid"], scope: "Text and tags", expires: "Never", paused: false, whole: true, contexts: ["Home feed", "Discover", "Subscribed feeds"] },
  { id: "kw5", word: "gore", group: "", action: "blur", reach: 1, terms: ["graphic injury", "blood", "graphic violence"], scope: "Text and tags", expires: "Never", paused: false, whole: true, contexts: ["Home feed", "Discover", "Subscribed feeds", "Replies and threads"] },
  { id: "kw6", word: "crypto", group: "", action: "tag", reach: 2, terms: ["cryptocurrency", "bitcoin", "blockchain", "token"], scope: "Text and tags", expires: "30 days", paused: false, whole: true, contexts: ["Home feed", "Discover", "Subscribed feeds", "Search results"] },
];

function loadFilters(): KeywordFilter[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem("paper-keyword-filters") ?? "null");
    if (Array.isArray(parsed)) return parsed.filter((item): item is KeywordFilter => !!item && typeof item === "object" && typeof item.word === "string" && typeof item.id === "string").map((item) => ({ ...item, terms: Array.isArray(item.terms) ? item.terms : [] }));
  } catch { /* Use design reference defaults when storage cannot be read. */ }
  return seedFilters.map((filter) => ({ ...filter, createdAt: Date.now() }));
}

function actionLabel(action: FilterAction) { return ACTIONS.find((item) => item.id === action)?.label ?? t`Hide completely`; }

// Where the account's private copy stands on this device, when it isn't simply kept encrypted on the Pod.
const PRIVACY_NOTES: Partial<Record<FilterPrivacy, string>> = {
  new: t`Your filters stay on this device for now. Turn on Chat encryption in Settings to keep them, encrypted, on all your devices.`,
  locked: t`Your filters stay on this device for now. Unlock Chat encryption on this device in Settings to get the filters from your other devices.`,
  access: t`Your filters stay on this device for now. Approve Chat for Paper on your Pod to keep them, encrypted, on all your devices.`,
  unavailable: t`Paper couldn't reach your Pod, so these are the filters on this device.`,
};

export default function KeywordFiltersPage() {
  const { filters, setFilters, signedIn, status, error, saving, busy, retry, privacy, sharing, canShare, readableLeft, setSharing } = useKeywordFilterList(loadFilters);
  const [editing, setEditing] = useState<KeywordFilter | null>(null);
  const [draftWords, setDraftWords] = useState("");
  const [undo, setUndo] = useState<KeywordFilter[] | null>(null);
  const [suggestions, setSuggestions] = useState(sampleSuggestions);
  const [addedSuggestions, setAddedSuggestions] = useState<string[]>([]);
  const beginCreate = () => { setEditing({ id: crypto.randomUUID(), word: "", group: "", action: "drop", reach: 1, terms: [], scope: "Text and tags", expires: "Never", paused: false, whole: true, contexts: ["Home feed", "Discover", "Subscribed feeds", "Replies and threads", "Search results"] }); setDraftWords(""); };
  const saveFilter = () => {
    if (!editing) return;
    const words = draftWords.split(",").map((word) => word.trim()).filter(Boolean);
    if (!words.length || !editing.contexts.length) return;
    const next = words.map((word, index) => ({ ...editing, id: index === 0 ? editing.id : crypto.randomUUID(), word, terms: editing.terms.length ? editing.terms : suggestedTerms(word), createdAt: editing.createdAt ?? Date.now() }));
    // Keep the sheet open when the change can't be taken yet, so nothing typed is lost.
    if (setFilters((current) => current.some((filter) => filter.id === editing.id) ? current.flatMap((filter) => filter.id === editing.id ? next : [filter]) : [...next, ...current])) setEditing(null);
  };
  const patchDraft = (patch: Partial<KeywordFilter>) => setEditing((current) => current ? { ...current, ...patch } : current);
  const removeFilter = (id: string) => { const item = filters.find((filter) => filter.id === id); if (!item) return; const before = filters; if (!setFilters((current) => current.filter((filter) => filter.id !== id))) return; setUndo(before); window.setTimeout(() => setUndo(null), 5000); };
  const addSuggestion = (term: string) => {
    if (addedSuggestions.includes(term)) return;
    if (!setFilters((current) => [...current, { id: crypto.randomUUID(), word: term, group: "", action: "warn", reach: 1, terms: relatedKeywordTerms(term), scope: "Text and tags", expires: "Never", paused: false, whole: true, contexts: ["Home feed", "Discover", "Subscribed feeds"], createdAt: Date.now() }])) return;
    setAddedSuggestions((current) => [...current, term]);
  };

  return <Screen ownHeader contentClassName="p-0 pb-[calc(84px+env(safe-area-inset-bottom))]">
    <PageHeader title={t`Keyword filters`} />
    <div className="px-5 pb-4 pt-2"><div className="flex items-center justify-between gap-3"><h1 className="font-serif text-[30px] font-semibold tracking-[-0.025em]"><Trans>Keyword filters</Trans></h1><button type="button" onClick={beginCreate} disabled={busy} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[12px] font-semibold text-bg disabled:opacity-50"><Icon name="plus" size={14}/><Trans>New</Trans></button></div><p className="mt-2 text-[13px] leading-[1.5] text-ink2"><Trans>A filter matches what you typed and what it means, so wording you did not think of can still be caught.</Trans> {signedIn ? sharing ? t`Paper keeps your filters encrypted on your Pod and also shares a readable copy with your other apps, which your host can read.` : t`Your filters are encrypted on your Pod, so your host can't read them, and Paper applies them on your devices.` : t`Filters stay on this device and are never sent anywhere.`}</p>{signedIn && privacy && PRIVACY_NOTES[privacy] && <p role="status" className="mt-2 rounded-xl bg-chip px-3 py-2 text-[12px] leading-[1.45] text-ink2">{PRIVACY_NOTES[privacy]}{privacy === "unavailable" && <button type="button" onClick={retry} className="ml-2 font-semibold text-accent"><Trans>Try again</Trans></button>}</p>}{signedIn && readableLeft > 0 && !sharing && <p className="mt-2 text-[12px] leading-[1.45] text-ink2"><Plural value={readableLeft} one="One filter is still readable on your Pod. Paper makes it private once Chat encryption is on here." other="# filters are still readable on your Pod. Paper makes them private once Chat encryption is on here."/></p>}</div>
    <div className="flex items-center justify-between border-y border-rule px-5 py-2.5"><span className="font-mono text-[10px] uppercase tracking-wider text-ink2">{filterCount(filters.length)} · {groupCount(new Set(filters.map((filter) => filter.group).filter(Boolean)).size)}</span><span className="font-mono text-[10px] text-ink2"><Trans>{filters.filter((filter) => !filter.paused).length} active · {filters.filter((filter) => filter.paused).length} paused</Trans></span></div>
    <div className="divide-y divide-hair">{filters.map((filter) => <article key={filter.id} className="bg-surface px-5 py-3.5"><div className="flex items-start gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className={`font-serif text-[18px] font-semibold ${filter.paused ? "text-ink2 line-through" : ""}`}>{filter.word}</h3>{filter.group && <span className="rounded-full bg-chip px-2.5 py-1 text-[10px] font-medium text-ink2">{filter.group}</span>}{filter.paused && <span className="rounded-full bg-chip px-2 py-0.5 font-mono text-[9px] uppercase text-ink2"><Trans>Paused</Trans></span>}</div><p className="mt-1 font-mono text-[10px] uppercase tracking-wide text-ink2">{actionLabel(filter.action)} · {named(filter.scope)} · {named(REACH_NAMES[filter.reach])} · {named(filter.expires)}</p><p className="mt-1.5 line-clamp-1 text-[11px] text-ink2">{filter.contexts.map(named).join(" · ")}</p></div><div className="flex shrink-0 gap-1"><button type="button" aria-label={filter.paused ? t`Resume ${filter.word}` : t`Pause ${filter.word}`} onClick={() => setFilters((current) => current.map((item) => item.id === filter.id ? { ...item, paused: !item.paused } : item))} disabled={busy} className="grid h-9 w-9 place-items-center rounded-full bg-chip disabled:opacity-50"><Icon name={filter.paused ? "play" : "pause"} size={15}/></button><button type="button" aria-label={t`Edit ${filter.word}`} onClick={() => { setEditing(filter); setDraftWords(filter.word); }} disabled={busy} className="grid h-9 w-9 place-items-center rounded-full bg-chip disabled:opacity-50"><Icon name="pencil-simple-line" size={15}/></button><button type="button" aria-label={t`Delete ${filter.word}`} onClick={() => removeFilter(filter.id)} disabled={busy} className="grid h-9 w-9 place-items-center rounded-full bg-chip text-ink2 disabled:opacity-50"><Icon name="trash" size={15}/></button></div></div></article>)}</div>
    {signedIn && status === "loading" && filters.length === 0 && <p className="px-5 py-8 text-center text-[13px] text-ink2"><Trans>Reading your filters…</Trans></p>}
    {signedIn && error && <div role="alert" className="px-5 py-3 text-[12px] text-ink2">{error}<button type="button" disabled={saving} onClick={retry} className="ml-2 font-semibold text-accent disabled:opacity-60"><Trans>Try again</Trans></button></div>}
    {filters.length === 0 && !(signedIn && status !== "ready") && <p className="px-5 py-8 text-center text-[13px] text-ink2"><Trans>No filters yet. Add a word or phrase to get started.</Trans></p>}
    {signedIn && <section className="mx-4 mt-4 overflow-hidden rounded-[18px] border border-rule bg-surface"><div className="flex items-center gap-4 px-4 py-3.5"><div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium"><Trans>Share keyword filters with other apps</Trans></div><div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2">{sharing ? t`On: Bluesky and Mastodon apps use a readable copy on your Pod. Your host can read that copy. Turning this off removes it, and your filters stay encrypted.` : t`Off: only Paper applies your filters. Turning this on keeps a readable copy on your Pod for Bluesky and Mastodon apps, and your host can read that copy too.`}</div>{!canShare && status === "ready" && <div className="mt-1 text-[11px] text-ink2"><Trans>Paper needs your Pod's moderation permission to change this.</Trans></div>}</div><button type="button" role="switch" aria-checked={sharing === true} aria-label={t`Share keyword filters with other apps`} disabled={!canShare || saving || sharing === null} onClick={() => setSharing(!sharing)} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors disabled:opacity-50 ${sharing ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button></div></section>}
    {!signedIn && suggestions.length > 0 && <section className="mx-4 mt-4 overflow-hidden rounded-[18px] border border-rule bg-surface"><div className="px-4 pb-3 pt-4"><h2 className="font-mono text-[10px] uppercase tracking-wider text-ink2"><Trans>Worth filtering too</Trans></h2></div><div className="divide-y divide-hair">{suggestions.map(([term, reason]) => <div key={term} className="flex items-center gap-2.5 px-4 py-2.5"><span className="min-w-0 flex-1"><span className="block text-[14px] font-medium">{term}</span><span className="mt-0.5 block text-[11px] leading-[1.4] text-ink2">{reason}</span></span><button type="button" aria-pressed={addedSuggestions.includes(term)} onClick={() => addSuggestion(term)} disabled={busy && !addedSuggestions.includes(term)} className={`min-h-[38px] disabled:opacity-50 rounded-full border px-4 text-[12px] font-semibold ${addedSuggestions.includes(term) ? "border-rule text-ink2" : "border-accent bg-accent text-white"}`}>{addedSuggestions.includes(term) ? t`Added` : t`Add`}</button><button type="button" aria-label={t`Dismiss suggestion ${term}`} onClick={() => setSuggestions((current) => current.filter(([item]) => item !== term))} className="grid h-10 w-8 place-items-center text-ink2"><Icon name="x" size={14}/></button></div>)}</div><p className="px-4 pb-4 pt-3 text-[11px] leading-[1.5] text-ink2"><Trans>Worked out on this device from filters you keep and the accounts you mute or block. Nothing about this leaves your device.</Trans></p></section>}
    {/* On the page itself, both of these sit under the sidebar on a wide screen. */}
    {undo && createPortal(<div role="status" className="fixed inset-x-4 bottom-[calc(80px+env(safe-area-inset-bottom))] z-[9999] mx-auto flex max-w-xl items-center justify-between rounded-xl bg-ink px-4 py-3 text-[12px] text-bg shadow-xl"><span><Trans>Filter deleted. Posts may come through again.</Trans></span><button type="button" disabled={busy} onClick={() => { if (setFilters(undo)) setUndo(null); }} className="font-semibold text-bg underline disabled:opacity-60">{busy ? t`Saving…` : t`Undo`}</button></div>, document.body)}
    {editing && createPortal(<div className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/45" onClick={() => setEditing(null)}><section role="dialog" aria-modal="true" aria-label={t`Edit keyword filter`} onClick={(event) => event.stopPropagation()} className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-[24px] bg-surface px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-3 text-ink"><div className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-rule"/><div className="flex items-center justify-between"><button type="button" onClick={() => setEditing(null)} className="text-[13px] text-accent"><Trans>Cancel</Trans></button><h2 className="font-serif text-[21px] font-semibold">{filters.some((filter) => filter.id === editing.id) ? t`Edit filter` : t`New filter`}</h2><button type="button" onClick={saveFilter} disabled={busy || !draftWords.trim() || editing.contexts.length === 0} className="text-[13px] font-semibold text-accent disabled:opacity-40"><Trans>Save</Trans></button></div>
      <label className="mt-4 block text-[13px] font-semibold"><Trans>Word or phrase</Trans><input autoFocus value={draftWords} onChange={(event) => { setDraftWords(event.target.value); patchDraft({ word: event.target.value }); }} placeholder={t`Add words, separated by commas`} className="mt-2 h-11 w-full rounded-xl border border-rule bg-bg px-3 text-[14px] outline-none" /></label>
      <label className="mt-3 flex items-center gap-3 border-b border-hair py-3 text-[13px]"><input type="checkbox" checked={editing.whole} onChange={(event) => patchDraft({ whole: event.target.checked })} className="accent-accent"/><span><b><Trans>Whole word only</Trans></b><small className="mt-0.5 block text-[11px] text-ink2"><Trans>On, “cat” won’t catch “category”. Matching ignores case and accents.</Trans></small></span></label>
      <div className="mt-3"><h3 className="text-[13px] font-semibold"><Trans>How far it reaches</Trans></h3><p className="mt-0.5 text-[11px] text-ink2"><Trans>Choose related wording to include alongside the phrase.</Trans></p><div className="mt-2 flex gap-1 rounded-xl bg-chip p-1">{REACH_NAMES.map((name, index) => <button key={name} type="button" aria-pressed={editing.reach === index} onClick={() => patchDraft({ reach: index, terms: index === 0 ? [] : [...new Set([...editing.terms, ...relatedKeywordTerms(editing.word), ...(index > 1 ? broaderKeywordTerms(editing.word) : [])])] })} className={`flex-1 rounded-lg px-1 py-2 text-[10px] font-medium ${editing.reach === index ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>{named(name)}</button>)}</div>{editing.reach > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{editing.terms.map((term) => <button key={term} type="button" aria-label={t`Remove ${term} from related wording`} onClick={() => patchDraft({ terms: editing.terms.filter((item) => item !== term) })} className="rounded-full bg-chip px-2.5 py-1 font-mono text-[10px] text-ink2">{term} ×</button>)}{editing.terms.length === 0 && <p className="text-[10px] text-ink2"><Trans>No related wording selected.</Trans></p>}</div>}</div>
      <label className="mt-4 block text-[13px] font-semibold"><Trans>Group</Trans><input value={editing.group} onChange={(event) => patchDraft({ group: event.target.value })} placeholder={t`Optional group name`} className="mt-2 h-10 w-full rounded-xl border border-rule bg-bg px-3 text-[13px] outline-none" /></label>
      <fieldset className="mt-4"><legend className="text-[13px] font-semibold"><Trans>What happens to a match?</Trans></legend><div className="mt-1 divide-y divide-hair">{ACTIONS.map((action) => <label key={action.id} className="flex items-center gap-3 py-2.5 text-[12px]"><input type="radio" name="filter-action" checked={editing.action === action.id} onChange={() => patchDraft({ action: action.id })} className="accent-accent"/><span><b>{action.label}</b><small className="mt-0.5 block text-[10px] text-ink2">{action.detail}</small></span></label>)}</div></fieldset>
      <fieldset className="mt-4"><legend className="text-[13px] font-semibold"><Trans>Where does it apply?</Trans></legend><p className="mt-0.5 text-[11px] text-ink2"><Trans>Pick at least one place.</Trans></p><div className="mt-2 grid grid-cols-2 gap-y-2">{CONTEXTS.map((context) => <label key={context} className="flex items-center gap-2 text-[11px]"><input type="checkbox" checked={editing.contexts.includes(context)} onChange={() => patchDraft({ contexts: editing.contexts.includes(context) ? editing.contexts.filter((item) => item !== context) : [...editing.contexts, context] })} className="accent-accent"/>{named(context)}</label>)}</div></fieldset>
      <div className="mt-4 flex items-center justify-between"><label className="text-[13px] font-semibold"><Trans>Expires</Trans></label><select value={editing.expires} onChange={(event) => patchDraft({ expires: event.target.value })} className="rounded-lg border border-rule bg-bg px-3 py-2 text-[12px]">{["Never", "1 day", "7 days", "30 days"].map((value) => <option key={value} value={value}>{named(value)}</option>)}</select></div>
      <label className="mt-3 block text-[13px] font-semibold"><Trans>Match on</Trans><select value={editing.scope} onChange={(event) => patchDraft({ scope: event.target.value as KeywordFilter["scope"] })} className="mt-2 block h-10 w-full rounded-xl border border-rule bg-bg px-3 text-[12px]">{(["Text and tags", "Tags only"] as const).map((value) => <option key={value} value={value}>{named(value)}</option>)}</select></label>
    </section></div>, document.body)}
  </Screen>;
}
