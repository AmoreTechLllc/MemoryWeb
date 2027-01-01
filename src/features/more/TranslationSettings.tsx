import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Icon from "../../components/ui/Icon";
import { MemoryApiRequestError } from "../../lib/api/client";
import { fetchTranslationLanguages, readTranslationStatus, removeFromPod, removeOwnService, saveOwnService, useTranslationStatus, type TranslationStatus } from "../../lib/api/translation";
import { languageName, postLanguages } from "../../lib/i18n/postLanguage";
import { deviceTranslates } from "../../lib/translation/device";
import { sameLanguage } from "../../lib/translation/languages";
import { TRANSLATION_SERVICES, type TranslationServiceId } from "../../lib/translation/ownService";
import { byItself, useTranslationChoice } from "../../lib/translation/settings";
import { forgetTranslations, waysOf } from "../../lib/translation/translate";

const SELECT = "h-10 max-w-[45%] shrink-0 rounded-xl border border-rule bg-bg px-3 text-[13px] text-ink disabled:opacity-50";
const INPUT = "h-10 w-full min-w-0 rounded-[10px] border border-rule bg-bg px-3 text-[16px] text-ink outline-none focus:border-accent";
const ROW = "flex items-center gap-4 border-t border-hair px-5 py-3.5 first:border-t-0";

function Words({ title, hint }: { title: string; hint: string }) {
  return <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{title}</span><span className="mt-0.75 block text-[11.5px] leading-[1.45] text-ink2">{hint}</span></span>;
}

function Switch({ title, hint, on, onChange }: { title: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
  return <div className={ROW}><Words title={title} hint={hint}/><button type="button" role="switch" aria-checked={on} aria-label={title} onClick={() => onChange(!on)} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors ${on ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button></div>;
}

/** Settings > Translation: when posts are translated, into what, by whom, and the account's own translation key. */
export default function TranslationSettings({ section, signedIn }: { section: (title: string, rows: ReactNode[]) => ReactNode; signedIn: boolean }) {
  const choice = useTranslationChoice();
  const status = useTranslationStatus();
  const [unread, setUnread] = useState(false);
  const [offered, setOffered] = useState<{ by: string; tags: string[] } | null>(null);
  const device = deviceTranslates();
  const service = status?.available ? status.service : null;
  const by = service ? `${service.id}:${status?.own?.kept === "pod"}:${status?.own?.url ?? ""}` : null;

  useEffect(() => {
    if (!signedIn) return;
    let here = true;
    readTranslationStatus().then(() => { if (here) setUnread(false); }, () => { if (here) setUnread(true); });
    return () => { here = false; };
  }, [signedIn]);
  useEffect(() => {
    if (!by) return;
    let here = true;
    // Without the list, every language can be picked.
    fetchTranslationLanguages().then((languages) => { if (here) setOffered({ by, tags: languages.filter((each) => each.target).map((each) => each.tag) }); }, () => undefined);
    return () => { here = false; };
  }, [by]);

  const first = waysOf(choice.using, status)[0];
  const everyLanguage = postLanguages(choice.into);
  const targets = first === "service" && offered?.by === by ? everyLanguage.filter(({ tag }) => sameLanguage(tag, choice.into) || offered.tags.some((each) => sameLanguage(each, tag))) : everyLanguage;

  return <>
    {!device && !service && !status?.held && <p className="px-5 pb-1 pt-[15px] text-[12.5px] leading-[1.5] text-ink2">{unread ? t`Your Pod’s translation service couldn’t be reached. Try again later.` : signedIn ? t`Neither this browser nor your Pod can translate yet. Your own key, below, turns it on.` : t`This browser can’t translate by itself. Sign in to translate through your Pod.`}</p>}
    {section(t`Posts`, [
      <Switch key="on" title={t`Translate posts`} hint={t`Shows Translate under posts in languages you don’t read`} on={choice.on} onChange={(on) => choice.change({ on })}/>,
      <Switch key="auto" title={t`Translate posts by themselves`} hint={t`Up to 500 characters, without a warning. Longer ones wait for a tap.`} on={byItself(choice.auto, status)} onChange={(auto) => choice.change({ auto })}/>,
      <label key="into" className={ROW}>
        <Words title={t`Translate into`} hint={t`Follows Paper’s language until you pick another`}/>
        <select value={targets.find(({ tag }) => sameLanguage(tag, choice.into))?.tag ?? choice.into} onChange={(event) => choice.change({ target: event.target.value })} className={SELECT}>
          {targets.map(({ tag, name }) => <option key={tag} value={tag}>{name}</option>)}
        </select>
      </label>,
    ])}
    {section(t`Languages you read`, [
      ...choice.reading.map((tag) => {
        const name = languageName(tag);
        return <div key={tag} className="flex items-center gap-3 border-t border-hair py-2 pl-5 pr-3 first:border-t-0">
          <span className="min-w-0 flex-1 truncate text-[14.5px] font-medium">{name}</span>
          <button type="button" aria-label={t`Remove ${name}`} onClick={() => choice.change({ reads: choice.reading.filter((each) => each !== tag) })} className="grid h-9 w-9 flex-none place-items-center rounded-full text-ink2"><Icon name="trash" size={16}/></button>
        </div>;
      }),
      <label key="add" className={ROW}>
        <Words title={t`Add a language`} hint={t`Posts in these stay as they are, with no Translate`}/>
        <select value="" onChange={(event) => choice.change({ reads: [...choice.reading, event.target.value] })} className={SELECT}>
          <option value="" disabled>{t`Choose`}</option>
          {postLanguages(null).filter(({ tag }) => !choice.reading.some((each) => sameLanguage(each, tag))).map(({ tag, name }) => <option key={tag} value={tag}>{name}</option>)}
        </select>
      </label>,
    ])}
    {(device || service) && section(t`Who translates`, [
      (device || choice.using === "device") && service ? <div key="using" role="radiogroup" aria-label={t`Who translates`}>
        {([[null, t`Automatic`, status?.own ? t`${service.name} first, and this device when that fails` : t`This device when it has the language, otherwise ${service.name}`], ["device", t`This device`, t`Nothing you read leaves it. Each language downloads once. Paper asks before it uses anything else.`], ["service", service.name, status?.own ? t`Through your own key` : t`Through your Pod`]] as const).map(([id, title, hint]) => {
          const on = choice.using === id;
          return <button key={title} type="button" role="radio" aria-checked={on} onClick={() => choice.change({ using: id })} className={`${ROW} w-full text-left`}><Words title={title} hint={hint}/>{on && <Icon name="check" size={16} className="shrink-0 text-accent-ico"/>}</button>;
        })}
      </div> : <div key="only" className={ROW}><Words title={service?.name ?? t`This device`} hint={service ? status?.own ? t`Through your own key` : t`Through your Pod. This browser has no translator of its own.` : t`Nothing you read leaves it. Each language downloads once.`}/></div>,
    ])}
    {signedIn && <OwnKey status={status} section={section}/>}
    <div className="h-10"/>
  </>;
}

const KEY_PAGES: Partial<Record<TranslationServiceId, string>> = {
  deepl: "https://www.deepl.com/your-account/keys",
  proton: "https://developer.proton.me/translate-api/guides/get-started",
};

function OwnKey({ status, section }: { status: TranslationStatus | null; section: (title: string, rows: ReactNode[]) => ReactNode }) {
  const choice = useTranslationChoice();
  const [service, setService] = useState<TranslationServiceId>("deepl");
  const [key, setKey] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const own = status?.own?.kept === "pod" ? null : (status?.own ?? null);
  const { onPod = null, held = null } = status ?? {};
  const libre = service === "libretranslate";
  const { name } = TRANSLATION_SERVICES[service];

  const attempt = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      forgetTranslations();
      setKey("");
      setUrl("");
    } catch (failure) {
      setError(failure instanceof MemoryApiRequestError && failure.code === "OWN_TRANSLATION_UNREACHABLE" && libre ? t`This device couldn’t reach your server. It has to be on, and allow requests from ${window.location.origin}.` : failure instanceof MemoryApiRequestError && failure.status > 0 ? failure.message : t`That wasn't saved. Try again.`);
    } finally {
      setBusy(false);
    }
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    void attempt(async () => {
      await saveOwnService({ service, key, ...(libre ? { url } : {}) });
      // Whoever enters a key wants it used, also after they once picked this device alone.
      if (choice.using === "device") choice.change({ using: null });
    });
  };
  const place = own && {
    everywhere: t`Locked on your devices, with a sealed copy on your Pod for your other ones`,
    device: t`Only on this device. Turn on Chat encryption to have it on your others too.`,
    later: t`On this device. Your Pod couldn’t be reached, so your other devices get it later.`,
    asking: t`On this device. Checking your Pod…`,
    sealed: null,
    pod: null,
  }[own.kept];
  const row = (id: string, title: string, lines: (string | null)[], remove: () => Promise<unknown>, label = t`Remove your ${title} key`) => <div key={id} className="flex items-center gap-3 border-t border-hair py-2.5 pl-5 pr-3 first:border-t-0">
    <Icon name="lock-key" size={15} className="flex-none text-ink2"/>
    <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{title}</span>{lines.map((line) => line && <span key={line} className="mt-0.75 block break-words text-[11.5px] leading-[1.45] text-ink2">{line}</span>)}</span>
    <button type="button" aria-label={label} disabled={busy} onClick={() => void attempt(remove)} className="grid h-9 w-9 flex-none place-items-center rounded-full text-ink2 disabled:opacity-50"><Icon name="trash" size={16}/></button>
  </div>;

  return <>
    {held === "later" && <p className="px-5 pb-1 pt-[15px] text-[12.5px] leading-[1.5] text-ink2">{t`Your Pod couldn’t be reached to see whether you use your own key. Until then, nothing is sent to be translated.`}</p>}
    {section(t`Your own translation key`, [
      own && row("own", own.service.name, [own.url, own.free ? t`This is a key for DeepL’s free plan: DeepL may keep what you translate.` : null, place], removeOwnService),
      held === "sealed" && row("sealed", t`Set on another device`, [t`This device can’t open the key you use there. Remove it, or enter it again below.`], removeOwnService, t`Remove the key from your other device`),
      onPod && row("pod", onPod.service.name, [!onPod.readable ? t`Your Pod can’t read this key any more. Remove it and enter it again.` : own ? t`An old key is still on your Pod, where whoever runs it could open it. Your other devices use it until you remove it.` : t`This key is on your Pod, where whoever runs it could open it. Enter it again below to lock it on your devices instead.`], removeFromPod),
      !own && <form key="add" onSubmit={save} autoComplete="off" className="flex flex-col gap-2.5 border-t border-hair px-5 py-3.5 first:border-t-0">
        <label className="flex items-center gap-4"><span className="min-w-0 flex-1 text-[14.5px] font-medium"><Trans>Service</Trans></span>
          <select value={service} disabled={busy} onChange={(event) => { setService(event.target.value as TranslationServiceId); setKey(""); setError(null); }} className={SELECT}>{Object.values(TRANSLATION_SERVICES).map((each) => <option key={each.id} value={each.id}>{each.name}</option>)}</select>
        </label>
        {libre && <input value={url} onChange={(event) => setUrl(event.target.value)} aria-label={t`Address of the LibreTranslate server`} placeholder="https://translate.example.com" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={INPUT}/>}
        <input type="password" value={key} onChange={(event) => setKey(event.target.value)} aria-label={t`Key for ${name}`} placeholder={libre ? t`Key, if the server asks for one` : t`Key`} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={INPUT}/>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={busy || (libre ? !url.trim() : !key.trim())} className="h-10 flex-none rounded-full bg-ink px-4 text-[13px] font-semibold text-bg disabled:opacity-40">{busy ? t`Checking…` : t`Save`}</button>
          {KEY_PAGES[service] && <a href={KEY_PAGES[service]} target="_blank" rel="noopener noreferrer" className="text-[12.5px] font-semibold text-accent-ico"><Trans>Get a {name} key</Trans></a>}
        </div>
      </form>,
    ].filter(Boolean))}
    {error && <p role="alert" className="px-5 pt-2.5 text-[12.5px] text-[#a2571f] dark:text-[#d9a468]">{error}</p>}
    <p className="px-5 pt-3 text-[12px] leading-[1.5] text-ink2">
      {status?.providerService && !own ? t`Optional: your Pod already translates with ${status.providerService.name}.` : null}{" "}
      <Trans>Your own service comes first. Posts go to it from this device and count on your account there, also those that are translated by themselves, unless you turn that off above. Whoever runs your Pod can’t open the key, and neither can Paper’s server.</Trans>{" "}
      <Trans>Signing out removes the key from this device.</Trans>
    </p>
  </>;
}
