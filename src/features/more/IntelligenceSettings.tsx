import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState, type FormEvent, type ReactNode } from "react";
import Icon from "../../components/ui/Icon";
import { CHECK_OFF, removeOwnAi, saveOwnAi, useOwnAi, type AiState } from "../../lib/ai/ownAi";
import { AiError, type AiProblem, type AiServiceId } from "../../lib/ai/service";
import { setSettingEnabled, useSettingEnabled } from "../../lib/settings";

const SELECT = "h-10 max-w-[55%] shrink-0 rounded-xl border border-rule bg-bg px-3 text-[13px] text-ink disabled:opacity-50";
const INPUT = "h-10 w-full min-w-0 rounded-[10px] border border-rule bg-bg px-3 text-[16px] text-ink outline-none focus:border-accent";

const problems = (server: boolean): Record<AiProblem, string> => ({
  KEY_INVALID: t`That doesn’t look like a key. It’s one word, without spaces.`,
  URL_INVALID: t`Enter the https address of your server.`,
  KEEPS: t`Only a server you run yourself works here. Other companies may keep what they read.`,
  KEY_REFUSED: server ? t`Your server didn’t accept this key, or it needs one.` : t`OpenAI didn’t accept this key.`,
  USED_UP: t`The credit of this key is used up.`,
  BUSY: t`It’s busy right now. Try again in a moment.`,
  MODEL_NEEDED: t`Choose which model to use.`,
  MODEL_UNFIT: t`This model didn’t answer as asked. Try another one.`,
  UNREACHABLE: server ? t`This device couldn’t reach your server. It has to be on, and allow requests from ${window.location.origin}.` : t`This device couldn’t reach OpenAI. Check your connection and try again.`,
  FAILED: t`It didn’t answer as expected. Try again.`,
});

/** Settings > Intelligence: a second look at posts before they go out, and the person's own AI service for it. */
export default function IntelligenceSettings({ section }: { section: (title: string, rows: ReactNode[]) => ReactNode }) {
  const state = useOwnAi();
  const on = !useSettingEnabled(CHECK_OFF);
  const ready = Boolean(state?.own);
  const title = t`A second look before you post`;

  return <>
    {section(t`Your posts`, [
      <div key="check" className="flex items-center gap-4 px-5 py-3.5">
        <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{title}</span><span className="mt-0.75 block text-[11.5px] leading-[1.45] text-ink2">{ready ? t`Tells you when a new public post may come across as hateful, threatening or rude. Only you see it, and you can always post anyway.` : t`Add your own AI below, and it can tell you when a public post may come across as hateful, threatening or rude.`}</span></span>
        <button type="button" role="switch" aria-checked={ready && on} aria-label={title} disabled={!ready} onClick={() => setSettingEnabled(CHECK_OFF, on)} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors disabled:opacity-50 ${ready && on ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm"/></button>
      </div>,
    ])}
    {state && <OwnAiKey state={state} section={section}/>}
    <div className="h-10"/>
  </>;
}

function OwnAiKey({ state, section }: { state: AiState; section: (title: string, rows: ReactNode[]) => ReactNode }) {
  const [service, setService] = useState<AiServiceId>("openai");
  const [key, setKey] = useState("");
  const [url, setUrl] = useState("");
  const [model, setModel] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { own, kept } = state;
  const server = service === "server";
  const names: Record<AiServiceId, string> = { openai: "OpenAI", server: t`A server you run` };

  const attempt = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setKey("");
      setUrl("");
      setModel("");
      setModels([]);
    } catch (failure) {
      if (failure instanceof AiError && failure.code === "MODEL_NEEDED") {
        setModels(failure.models);
        setError(failure.models.length > 0 ? problems(server).MODEL_NEEDED : t`Your server lists no models. Add one there first.`);
      } else setError(failure instanceof AiError ? problems(server)[failure.code] : t`That wasn’t saved. Try again.`);
    } finally {
      setBusy(false);
    }
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    void attempt(() => saveOwnAi({ service, key, ...(server ? { url, model } : {}) }));
  };
  const place = {
    everywhere: t`Locked on your devices, with a sealed copy on your Pod for your other ones`,
    device: t`Only on this device. Turn on Chat encryption to have it on your others too.`,
    later: t`On this device. Your Pod couldn’t be reached, so your other devices get it later.`,
    asking: t`On this device. Checking your Pod…`,
    sealed: null,
  }[kept];

  return <>
    {section(t`Your own AI`, [
      own ? <div key="own" className="flex items-center gap-3 py-2.5 pl-5 pr-3">
        <Icon name="lock-key" size={15} className="flex-none text-ink2"/>
        <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{names[own.service]}</span>{own.url && <span className="mt-0.75 block break-words text-[11.5px] leading-[1.45] text-ink2">{own.url} · {own.model}</span>}<span className="mt-0.75 block text-[11.5px] leading-[1.45] text-ink2">{place}</span></span>
        <button type="button" aria-label={t`Remove ${names[own.service]}`} disabled={busy} onClick={() => void attempt(removeOwnAi)} className="grid h-9 w-9 flex-none place-items-center rounded-full text-ink2 disabled:opacity-50"><Icon name="trash" size={16}/></button>
      </div> : <form key="add" onSubmit={save} autoComplete="off" className="flex flex-col gap-2.5 px-5 py-3.5">
        <label className="flex items-center gap-4"><span className="min-w-0 flex-1 text-[14.5px] font-medium"><Trans>Service</Trans></span>
          <select value={service} disabled={busy} onChange={(event) => { setService(event.target.value as AiServiceId); setKey(""); setModels([]); setError(null); }} className={SELECT}>{(Object.keys(names) as AiServiceId[]).map((id) => <option key={id} value={id}>{names[id]}</option>)}</select>
        </label>
        {server && <input value={url} onChange={(event) => { setUrl(event.target.value); setModels([]); setModel(""); }} aria-label={t`Address of your AI server`} placeholder="https://ai.example.com" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={INPUT}/>}
        <input type="password" value={key} onChange={(event) => setKey(event.target.value)} aria-label={t`Key for ${names[service]}`} placeholder={server ? t`Key, if the server asks for one` : t`Key`} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={INPUT}/>
        {server && models.length > 0 && <label className="flex items-center gap-4"><span className="min-w-0 flex-1 text-[14.5px] font-medium"><Trans>Model</Trans></span>
          <select value={model} onChange={(event) => setModel(event.target.value)} className={SELECT}><option value="" disabled>{t`Choose`}</option>{models.map((name) => <option key={name} value={name}>{name}</option>)}</select>
        </label>}
        <div className="flex items-center gap-3">
          <button type="submit" disabled={busy || (server ? !url.trim() || (models.length > 0 && !model) : !key.trim())} className="h-10 flex-none rounded-full bg-ink px-4 text-[13px] font-semibold text-bg disabled:opacity-40">{busy ? t`Checking…` : t`Save`}</button>
          {!server && <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer" className="text-[12.5px] font-semibold text-accent-ico"><Trans>Get an OpenAI key</Trans></a>}
        </div>
      </form>,
    ])}
    {error && <p role="alert" className="px-5 pt-2.5 text-[12.5px] text-[#a2571f] dark:text-[#d9a468]">{error}</p>}
    <p className="px-5 pt-3 text-[12px] leading-[1.5] text-ink2">
      <Trans>Only your devices and your AI can read this. Whoever runs your Pod can’t open the key, and neither can Paper’s server.</Trans>{" "}
      {server || own?.service === "server" ? t`Your server gets the words of a new public post, without links or names.` : t`OpenAI gets the words of a new public post, without links or names, for its moderation tool only. It says that tool keeps nothing and trains on nothing.`}{" "}
      <Trans>Signing out removes the key from this device.</Trans>
    </p>
  </>;
}
