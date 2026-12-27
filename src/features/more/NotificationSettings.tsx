import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import { readApiSession, useSignedInUserId } from "../../lib/api/session";
import {
  disablePush,
  enablePush,
  fetchNotificationChoices,
  saveNotificationChoices,
  usePushState,
  type NotificationChoices,
} from "../../lib/push";

const CHOICES: { id: keyof NotificationChoices; title: string; hint: string }[] = [
  { id: "replies", title: t`Replies and mentions`, hint: t`Quotes and messages too` },
  { id: "followers", title: t`New followers`, hint: t`And when a follow request you sent is accepted` },
  { id: "requests", title: t`Follow requests`, hint: t`Starts once follow requests reach Activity` },
  { id: "likes", title: t`Likes and reposts`, hint: t`Reactions too` },
];
const DEFAULTS: NotificationChoices = { replies: true, followers: true, requests: false, likes: false };

function Switch({ title, hint, on, disabled, onToggle }: { title: string; hint: string; on: boolean; disabled?: boolean; onToggle: () => void }) {
  return <div className="flex items-center gap-4 border-t border-hair px-5 py-3.5"><div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">{title}</div><div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2">{hint}</div></div><button type="button" role="switch" aria-checked={on} aria-label={title} disabled={disabled} onClick={onToggle} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors disabled:opacity-40 ${on ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button></div>;
}

/** Push on this device, and what the account wants to hear about (the onboarding step's choices). */
export default function NotificationRows() {
  const account = useSignedInUserId();
  const signedIn = account !== null;
  const push = usePushState();
  const [choices, setChoices] = useState<NotificationChoices>(DEFAULTS);
  const [busy, setBusy] = useState(false);
  // Signed in, the switches wait for this account's saved choices: a save sends all four, so neither defaults
  // nor another account's choices may stand in. loadedFor is the account they were loaded for.
  const [loadedFor, setLoadedFor] = useState<number | null>(null);
  const [failedFor, setFailedFor] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  // Counts edits, so a read that started before one can't put older choices back.
  const edits = useRef(0);
  const loaded = signedIn && loadedFor === account;
  const loadFailed = signedIn && failedFor === account && !loaded;

  const load = (forAccount: number, isCurrent: () => boolean = () => true) => {
    const editsAtStart = edits.current;
    return fetchNotificationChoices()
      .then((saved) => {
        if (!isCurrent() || edits.current !== editsAtStart || readApiSession()?.user.id !== forAccount) return;
        setChoices(saved);
        setLoadedFor(forAccount);
        setFailedFor(null);
      })
      .catch(() => { if (isCurrent()) setFailedFor(forAccount); });
  };
  useEffect(() => {
    if (account === null) return;
    let current = true;
    void load(account, () => current);
    return () => { current = false; };
  }, [account]);

  const pushHint = !signedIn
    ? t`Sign in to get notifications on this device.`
    : push === "on" ? t`This device gets them for what you pick below.`
    : push === "off" ? t`Get them on this device for what you pick below.`
    : push === "denied" ? t`Blocked for Paper in this browser. You can allow them in its settings.`
    : push === "home-screen" ? t`On iPhone and iPad, add Paper to your Home Screen and open it from there first.`
    : t`This browser can’t show notifications. Activity still lists everything.`;

  const togglePush = () => {
    if (busy) return;
    setNotice("");
    setBusy(true);
    // Straight from the tap, so the browser can ask.
    const change = push === "on" ? disablePush() : enablePush().then((result) => {
      if (result === "denied") setNotice(t`Notifications are blocked for Paper in this browser.`);
    });
    void change.catch(() => setNotice(t`That didn’t work. Try again in a moment.`)).finally(() => setBusy(false));
  };

  const toggleChoice = (id: keyof NotificationChoices) => {
    if (signedIn && !loaded) return;
    const next = { ...choices, [id]: !choices[id] };
    setChoices(next);
    setNotice("");
    if (account === null) return;
    edits.current += 1;
    const edit = edits.current;
    // Saves run in order; only the newest one's answer is shown, so an older save can't flip a switch back.
    saveNotificationChoices(next)
      .then((saved) => { if (saved && edits.current === edit && readApiSession()?.user.id === account) setChoices(saved); })
      .catch(() => {
        // Show what was saved, unless a newer edit came meanwhile (its own save answers for it).
        if (edits.current === edit) void load(account);
        setNotice(t`Your choice didn’t save. Try again in a moment.`);
      });
  };

  return <>
    <Switch title={t`Push notifications`} hint={pushHint} on={push === "on"} disabled={!signedIn || busy || (push !== "on" && push !== "off")} onToggle={togglePush} />
    {CHOICES.map((choice) => <Switch key={choice.id} title={choice.title} hint={choice.hint} on={choices[choice.id]} disabled={signedIn && !loaded} onToggle={() => toggleChoice(choice.id)} />)}
    {signedIn && loadFailed && <button type="button" onClick={() => { if (account !== null) { setFailedFor(null); void load(account); } }} className="w-full border-t border-hair px-5 py-3 text-left text-[12px] text-accent"><Trans>Your choices didn’t load. Try again</Trans></button>}
    {notice && <p role="status" className="border-t border-hair px-5 py-3 text-[12px] text-ink2">{notice}</p>}
  </>;
}
