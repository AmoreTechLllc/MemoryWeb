import { useEffect, useState } from "react";
import { useSignedInUserId } from "../../lib/api/session";
import {
  disablePush,
  enablePush,
  fetchNotificationChoices,
  saveNotificationChoices,
  usePushState,
  type NotificationChoices,
} from "../../lib/push";

const CHOICES: { id: keyof NotificationChoices; title: string; hint: string }[] = [
  { id: "replies", title: "Replies and mentions", hint: "Quotes and messages too" },
  { id: "followers", title: "New followers", hint: "And when a follow request you sent is accepted" },
  { id: "requests", title: "Follow requests", hint: "Starts once follow requests reach Activity" },
  { id: "likes", title: "Likes and reposts", hint: "Reactions too" },
];
const DEFAULTS: NotificationChoices = { replies: true, followers: true, requests: false, likes: false };

function Switch({ title, hint, on, disabled, onToggle }: { title: string; hint: string; on: boolean; disabled?: boolean; onToggle: () => void }) {
  return <div className="flex items-center gap-4 border-t border-hair px-5 py-3.5"><div className="min-w-0 flex-1"><div className="text-[14.5px] font-medium">{title}</div><div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2">{hint}</div></div><button type="button" role="switch" aria-checked={on} aria-label={title} disabled={disabled} onClick={onToggle} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors disabled:opacity-40 ${on ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button></div>;
}

/** Push on this device, and what the account wants to hear about (the onboarding step's choices). */
export default function NotificationRows() {
  const signedIn = useSignedInUserId() !== null;
  const push = usePushState();
  const [choices, setChoices] = useState<NotificationChoices>(DEFAULTS);
  const [busy, setBusy] = useState(false);
  // Signed in, the switches wait for the saved choices: a save sends all four, so defaults must never stand in.
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState("");

  const load = (isCurrent: () => boolean = () => true) =>
    fetchNotificationChoices()
      .then((saved) => { if (isCurrent()) { setChoices(saved); setLoaded(true); setLoadFailed(false); } })
      .catch(() => { if (isCurrent()) setLoadFailed(true); });
  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    void load(() => current);
    return () => { current = false; };
  }, [signedIn]);

  const pushHint = !signedIn
    ? "Sign in to get notifications on this device."
    : push === "on" ? "This device gets them for what you pick below."
    : push === "off" ? "Get them on this device for what you pick below."
    : push === "denied" ? "Blocked for Paper in this browser. You can allow them in its settings."
    : push === "home-screen" ? "On iPhone and iPad, add Paper to your Home Screen and open it from there first."
    : "This browser can’t show notifications. Activity still lists everything.";

  const togglePush = () => {
    if (busy) return;
    setNotice("");
    setBusy(true);
    // Straight from the tap, so the browser can ask.
    const change = push === "on" ? disablePush() : enablePush().then((result) => {
      if (result === "denied") setNotice("Notifications are blocked for Paper in this browser.");
    });
    void change.catch(() => setNotice("That didn’t work. Try again in a moment.")).finally(() => setBusy(false));
  };

  const toggleChoice = (id: keyof NotificationChoices) => {
    if (signedIn && !loaded) return;
    const next = { ...choices, [id]: !choices[id] };
    setChoices(next);
    setNotice("");
    if (!signedIn) return;
    // Saves run in order; only the newest one's answer is shown, so an older save can't flip a switch back.
    saveNotificationChoices(next)
      .then((saved) => { if (saved) setChoices(saved); })
      .catch(() => {
        fetchNotificationChoices().then(setChoices).catch(() => undefined);
        setNotice("Your choice didn’t save. Try again in a moment.");
      });
  };

  return <>
    <Switch title="Push notifications" hint={pushHint} on={push === "on"} disabled={!signedIn || busy || (push !== "on" && push !== "off")} onToggle={togglePush} />
    {CHOICES.map((choice) => <Switch key={choice.id} title={choice.title} hint={choice.hint} on={choices[choice.id]} disabled={signedIn && !loaded} onToggle={() => toggleChoice(choice.id)} />)}
    {signedIn && loadFailed && <button type="button" onClick={() => { setLoadFailed(false); void load(); }} className="w-full border-t border-hair px-5 py-3 text-left text-[12px] text-accent">Your choices didn’t load. Try again</button>}
    {notice && <p role="status" className="border-t border-hair px-5 py-3 text-[12px] text-ink2">{notice}</p>}
  </>;
}
