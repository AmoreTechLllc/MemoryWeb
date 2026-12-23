import { useEffect, useState } from "react";
import { fetchAlerts, fetchAlertSettings, saveAlertSettings, setAlert, type AlertAllow, type AlertEntry } from "../../lib/api/alerts";

/**
 * Settings' Activity alerts, live: who may turn on the bell for this account (published as its Bluesky choice
 * too, so both networks honour it), and the people this account gets alerts from, each with its own switch.
 */
export default function AlertsSettings() {
  const [allow, setAllow] = useState<AlertAllow | null>(null);
  const [entries, setEntries] = useState<AlertEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // The last choice other than nobody, so turning the switch back on restores it.
  const [audience, setAudience] = useState<"followers" | "mutuals">("followers");

  useEffect(() => {
    let stopped = false;
    Promise.all([fetchAlertSettings(), fetchAlerts()])
      .then(([settings, list]) => {
        if (stopped) return;
        setAllow(settings.allow);
        if (settings.allow !== "none") setAudience(settings.allow);
        setEntries(list);
      })
      .catch(() => { if (!stopped) setError("Your Pod didn't answer, so alerts can't be changed right now."); });
    return () => { stopped = true; };
  }, []);

  const choose = (next: AlertAllow) => {
    if (saving || next === allow) return;
    const before = allow;
    setAllow(next);
    if (next !== "none") setAudience(next);
    setSaving(true);
    saveAlertSettings({ allow: next })
      .then((settings) => setAllow(settings.allow))
      .catch(() => { setAllow(before); setError("That wasn't saved. Try again."); })
      .finally(() => setSaving(false));
  };

  const turnOff = (entry: AlertEntry) => {
    const key = entry.uri ?? entry.did;
    setEntries((current) => current?.filter((e) => (e.uri ?? e.did) !== key) ?? current);
    setAlert({ uri: entry.uri, did: entry.did }, { posts: false, replies: false }).catch(() => {
      setEntries((current) => (current ? [entry, ...current] : current));
      setError("That wasn't saved. Try again.");
    });
  };

  const on = allow !== null && allow !== "none";
  const row = "flex items-center gap-4 border-t border-hair px-5 py-3.5";
  const toggle = (checked: boolean, label: string, onClick: () => void, disabled = false) => (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={onClick} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] disabled:opacity-40 ${checked ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button>
  );

  return <>
    <section className="mt-[18px]">
      <h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">Activity alerts</h2>
      <div className="border-y border-rule bg-surface">
        {error && <div role="alert" className="px-5 py-3 text-[12px] text-ink2">{error}</div>}
        <div className={row}>
          <div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">Let others get alerts about me</div><div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2">People who follow you can switch on a bell for your posts and replies, on the fediverse and Bluesky. Off hides the bell on your profile.</div></div>
          {toggle(on, "Let others get alerts about me", () => choose(on ? "none" : audience), allow === null || saving)}
        </div>
        <div className={row}>
          <div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">Who can</div>{!on && <div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2">Nobody, while alerts about you are off</div>}</div>
          <div role="radiogroup" aria-label="Who can" className={`flex shrink-0 rounded-[10px] bg-chip p-[3px] ${on ? "" : "opacity-40"}`}>
            {([["followers", "Your followers"], ["mutuals", "People you follow back"]] as const).map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={on && allow === id} disabled={!on || saving} onClick={() => choose(id)} className={`rounded-lg px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.036em] ${on && allow === id ? "bg-surface text-ink shadow-sm" : "text-ink2"}`}>{label}</button>)}
          </div>
        </div>
      </div>
    </section>
    <section className="mt-[18px]">
      <h2 className="px-5 pb-[9px] font-mono text-[11px] uppercase tracking-[0.054em] text-ink2">Accounts you get alerts from</h2>
      <div className="border-y border-rule bg-surface">
        {entries === null && !error && <div className="px-5 py-3.5 text-[12px] text-ink2">Loading…</div>}
        {entries?.length === 0 && <div className="px-5 py-3.5 text-[12px] leading-[1.45] text-ink2">Nobody yet. Turn on the bell for someone you follow to hear when they post.</div>}
        {entries?.map((entry) => <div key={entry.uri ?? entry.did} className={row}>
          <div className="min-w-0 flex-1"><div className="truncate text-[14.5px] font-medium">{entry.person.name}</div><div className="mt-0.75 truncate text-[11.5px] text-ink2">{entry.person.handle ?? entry.uri ?? entry.did}{entry.replies ? " · posts and replies" : ""}</div></div>
          {toggle(true, `${entry.person.name} alerts`, () => turnOff(entry))}
        </div>)}
      </div>
    </section>
  </>;
}
