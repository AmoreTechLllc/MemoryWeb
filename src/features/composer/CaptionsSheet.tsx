import { msg, t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { useMemo, useRef } from "react";
import Icon from "../../components/ui/Icon";
import { formatLocale } from "../../lib/i18n/format";
import { languageName } from "../../lib/i18n/postLanguage";
import { clockTime } from "../../lib/webvtt";
import type { AttachmentKind } from "./attachments";
import { CAPTION_LANGUAGES, tooLongForBluesky, type ClipCaptions, type WrittenCaptions } from "./clipCaptions";
import { claimPlayback } from "../../lib/videoSource";

const MAX_CUE = 500;
const STEPS = { sending: msg`Sending the file to your Pod…`, waiting: msg`Waiting for its turn…`, working: msg`Listening…` } as const;

type Props = {
  clip: { url: string; name: string; kind: AttachmentKind };
  captions: ClipCaptions;
  /** The spoken language the person chose; empty lets the server tell. */
  spoken: string;
  onSpoken: (language: string) => void;
  /** The post also goes to Bluesky, as this video. */
  onBluesky: boolean;
  onMake: () => void;
  onStop: () => void;
  onChange: (next: Partial<WrittenCaptions>) => void;
  onRemove: () => void;
  onClose: () => void;
};

/** Captions of a video or a voice note: made on the person's own server, and theirs to check before they go out. */
export function CaptionsSheet({ clip, captions, spoken, onSpoken, onBluesky, onMake, onStop, onChange, onRemove, onClose }: Props) {
  const { i18n } = useLingui();
  const player = useRef<HTMLMediaElement>(null);
  const { making, problem, written } = captions;
  const languages = useMemo(() => CAPTION_LANGUAGES.map((tag) => ({ tag, name: languageName(tag) })).sort((a, b) => a.name.localeCompare(b.name, formatLocale())), []);
  const playFrom = (start: number) => {
    const target = player.current;
    if (!target) return;
    target.currentTime = start;
    void target.play().catch(() => undefined);
  };
  const changeCue = (index: number, text: string) => onChange({ cues: written!.cues.map((cue, at) => (at === index ? { ...cue, text } : cue)), automatic: false, added: false });
  const pick = (value: string, onPick: (tag: string) => void, label: string, automatic: boolean) => <select value={value} onChange={(event) => onPick(event.target.value)} aria-label={label} className="min-w-0 max-w-[60%] rounded-full border border-rule bg-surface px-3 py-1.5 text-[13px] text-ink">
    {automatic && <option value=""><Trans>Tell by itself</Trans></option>}
    {value && !CAPTION_LANGUAGES.includes(value) && <option value={value}>{languageName(value)}</option>}
    {languages.map(({ tag, name }) => <option key={tag} value={tag}>{name}</option>)}
  </select>;

  return <div className="fixed inset-0 z-[10000] flex items-end justify-center">
    <button type="button" aria-label={t`Close captions`} onClick={onClose} className="absolute inset-0 bg-black/40"/>
    <section role="dialog" aria-modal="true" aria-label={t`Captions`} className="relative flex max-h-[88dvh] w-full max-w-[480px] flex-col rounded-t-[22px] border-t border-rule bg-surface pb-[calc(env(safe-area-inset-bottom)+12px)] pt-2 shadow-2xl">
      <div className="mx-auto mb-3 h-1 w-[38px] shrink-0 rounded-full bg-rule"/>
      <div className="shrink-0 px-[18px] pb-3">
        <h2 className="flex items-center gap-2 font-serif text-[19px] font-semibold tracking-[-0.015em]"><Icon name="closed-captioning" size={19}/><Trans>Captions</Trans></h2>
        <p className="mt-1 text-[12px] leading-relaxed text-ink2">{written && !making ? t`Check the words. Nothing goes out until you add them to the post.` : t`Your own server listens and writes down what is said. You check it before it goes out.`}</p>
        {clip.kind === "video"
          ? <video ref={player as React.RefObject<HTMLVideoElement>} src={`${clip.url}#t=0.001`} controls playsInline onPlay={(event) => claimPlayback(event.currentTarget)} preload="metadata" aria-label={clip.name} className="mt-3 max-h-[26dvh] w-full rounded-[14px] bg-black object-contain"/>
          : <audio ref={player as React.RefObject<HTMLAudioElement>} src={clip.url} controls onPlay={(event) => claimPlayback(event.currentTarget)} preload="metadata" aria-label={clip.name} className="mt-3 h-10 w-full"/>}
      </div>
      {making ? <div className="shrink-0 border-t border-hair px-[18px] py-4">
        <div role="status" className="flex items-center justify-between text-[13px]"><span>{i18n._(STEPS[making.step])}</span>{making.step === "working" && <span className="font-mono text-[11px] text-ink2">{Math.round(making.progress * 100)}%</span>}</div>
        <div role="progressbar" aria-label={t`Making captions`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={making.step === "working" ? Math.round(making.progress * 100) : undefined} className="mt-2.5 h-1 overflow-hidden rounded-full bg-chip"><span className={`block h-full rounded-full bg-accent transition-[width] duration-500 ${making.step === "working" ? "" : "animate-pulse"}`} style={{ width: making.step === "working" ? `${Math.max(4, making.progress * 100)}%` : "100%", opacity: making.step === "working" ? 1 : 0.35 }}/></div>
        <p className="mt-2.5 text-[11.5px] text-ink2"><Trans>You can close this and keep writing.</Trans></p>
        <button type="button" onClick={onStop} className="mt-3 h-[38px] w-full rounded-full border border-rule text-[13px] font-semibold"><Trans>Stop</Trans></button>
      </div> : <>
        {problem && <p role="alert" className="mx-[18px] mb-3 shrink-0 rounded-[12px] bg-tint px-3 py-2.5 text-[13px]">{problem}</p>}
        {written ? <>
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-hair px-[18px] py-2.5 text-[13px]"><span className="font-semibold"><Trans>Language</Trans></span>{pick(written.language, (language) => onChange({ language, added: false }), t`Language of the captions`, false)}</div>
          <ol className="min-h-0 flex-1 overflow-y-auto border-t border-hair px-[18px] py-1">
            {written.cues.map((cue, index) => <li key={`${cue.start}:${index}`} className="flex items-start gap-2 border-b border-hair py-2 [contain-intrinsic-size:auto_52px] [content-visibility:auto]">
              <button type="button" onClick={() => playFrom(cue.start)} aria-label={t`Play from ${clockTime(cue.start)}`} className="mt-1 shrink-0 rounded-[6px] bg-chip px-1.5 py-1 font-mono text-[11px] text-ink2">{clockTime(cue.start)}</button>
              <textarea value={cue.text} maxLength={MAX_CUE} rows={Math.max(1, cue.text.split("\n").length)} onChange={(event) => changeCue(index, event.target.value)} aria-label={t`Words at ${clockTime(cue.start)}`} className="min-w-0 flex-1 resize-none bg-transparent py-0.5 text-[16px] leading-[1.4] outline-none [field-sizing:content]"/>
              <button type="button" onClick={() => onChange({ cues: written.cues.filter((_, at) => at !== index), automatic: false, added: false })} aria-label={t`Remove the line at ${clockTime(cue.start)}`} className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center text-ink2"><Icon name="x" size={13}/></button>
            </li>)}
          </ol>
          <div className="shrink-0 border-t border-hair px-[18px] pt-3">
            {onBluesky && tooLongForBluesky(written.cues) && <p className="mb-2.5 text-[11.5px] text-ink2"><Trans>Bluesky takes shorter captions than these, so there the video goes out without them.</Trans></p>}
            <button type="button" disabled={!written.cues.some((cue) => cue.text.trim())} onClick={() => { onChange({ added: true }); onClose(); }} className="h-[42px] w-full rounded-full bg-accent text-[14px] font-bold text-white disabled:opacity-50">{written.added ? t`Done` : t`Add to post`}</button>
            <div className="mt-1 flex justify-center gap-6"><button type="button" onClick={onMake} className="h-[36px] text-[13px] font-semibold"><Trans>Make them again</Trans></button><button type="button" onClick={onRemove} className="h-[36px] text-[13px] font-semibold text-[#c8412a]"><Trans>Remove</Trans></button></div>
          </div>
        </> : <div className="shrink-0 border-t border-hair px-[18px] pt-2.5">
          <div className="flex items-center justify-between gap-3 pb-3 text-[13px]"><span className="font-semibold"><Trans>Spoken language</Trans></span>{pick(spoken, onSpoken, t`Spoken language`, true)}</div>
          <button type="button" onClick={onMake} className="h-[42px] w-full rounded-full bg-accent text-[14px] font-bold text-white">{problem ? t`Try again` : t`Make captions`}</button>
          <p className="mt-2 text-center text-[11px] text-ink2"><Trans>Made with the open models NVIDIA Parakeet and OpenAI Whisper</Trans></p>
        </div>}
      </>}
    </section>
  </div>;
}
