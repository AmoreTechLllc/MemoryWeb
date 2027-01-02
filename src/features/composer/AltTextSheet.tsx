import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import Icon from "../../components/ui/Icon";
import { altTextModel, writeAltText, type AltTextModel } from "../../lib/api/altText";
import { MemoryApiRequestError } from "../../lib/api/client";
import { AttachmentPreview } from "./AttachmentPreview";
import type { AttachmentKind } from "./attachments";
import { smallPictures } from "./smallPictures";

/** As Mastodon and Memory take it. */
const MAX_ALT = 1500;

type Props = {
  item: { url: string; name: string; alt: string; kind: AttachmentKind };
  /** It moves and has no sound: a GIF, which the model is told. */
  isGif: boolean;
  /** Its words can be written for the person: it is a file of theirs that can be seen, and they are signed in. */
  canWrite: boolean;
  /** The language of the post. */
  language: string;
  onChange: (alt: string) => void;
  onClose: () => void;
};

/** What a picture, a video or a sound is described with. Its author writes it, or taps to have a first version written. */
export function AltTextSheet({ item, isGif, canWrite, language, onChange, onClose }: Props) {
  const { url, name, alt, kind } = item;
  const [model, setModel] = useState<AltTextModel | null>(null);
  const [writing, setWriting] = useState(false);
  const [problem, setProblem] = useState("");
  /** The words as the model wrote them, and those it replaced. */
  const [written, setWritten] = useState<{ text: string; before: string } | null>(null);
  const run = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!canWrite) return;
    const asking = new AbortController();
    altTextModel(asking.signal).then((found) => { if (!asking.signal.aborted) setModel(found); }, () => undefined);
    return () => asking.abort();
  }, [canWrite]);
  useEffect(() => () => run.current?.abort(), []);

  const write = async () => {
    run.current?.abort();
    const now = new AbortController();
    run.current = now;
    setWriting(true);
    setProblem("");
    try {
      const pictures = await smallPictures(kind === "video" ? "video" : "picture", url, now.signal)
        .catch((error: unknown) => { throw now.signal.aborted ? error : new Error(t`This file can’t be looked at here. Describe it in your own words`); });
      const text = await writeAltText(kind === "video" ? "video" : isGif ? "gif" : "picture", pictures, language, now.signal);
      if (now.signal.aborted) return;
      setWritten({ text, before: alt });
      onChange(text.slice(0, MAX_ALT));
    } catch (error) {
      if (now.signal.aborted) return;
      setProblem(error instanceof MemoryApiRequestError || (error instanceof Error && error.message) ? (error as Error).message : t`Alt text couldn’t be written. Try again`);
    } finally {
      if (run.current === now) {
        run.current = null;
        setWriting(false);
      }
    }
  };
  const stop = () => {
    run.current?.abort();
    run.current = null;
    setWriting(false);
  };
  const modelName = model?.name ?? "";
  const asWritten = written !== null && alt === written.text;

  return <div className="fixed inset-0 z-[10000] flex items-end justify-center">
    <button type="button" aria-label={t`Close alt text`} onClick={onClose} className="absolute inset-0 bg-black/40"/>
    <section role="dialog" aria-modal="true" aria-label={t`Alt text for ${name}`} className="relative flex max-h-[88dvh] w-full max-w-[480px] flex-col overflow-y-auto rounded-t-[22px] border-t border-rule bg-surface px-[18px] pb-[calc(env(safe-area-inset-bottom)+12px)] pt-2 shadow-2xl">
      <div className="mx-auto mb-3 h-1 w-[38px] shrink-0 rounded-full bg-rule"/>
      <h2 className="flex shrink-0 items-center gap-2 font-serif text-[19px] font-semibold tracking-[-0.015em]"><Icon name="text-aa" size={19}/><Trans>Alt text</Trans></h2>
      <p className="mt-1 shrink-0 text-[12px] leading-relaxed text-ink2"><Trans>Read aloud to people who can’t see it, and shown when it doesn’t load.</Trans></p>
      <AttachmentPreview item={item} controls className="mt-3 h-[26dvh] w-full shrink-0 rounded-[14px] bg-tint !object-contain"/>
      <textarea autoFocus={!canWrite} rows={4} maxLength={MAX_ALT} value={alt} readOnly={writing} onChange={(event) => onChange(event.target.value)} aria-label={t`Alt text for ${name}`}
        placeholder={kind === "picture" ? t`Describe this picture…` : kind === "video" ? t`Describe this video…` : t`Describe this audio…`}
        className="mt-3 w-full shrink-0 resize-none rounded-[14px] border border-rule bg-tint px-3 py-2.5 text-[16px] leading-[1.45] outline-none placeholder:text-ink2"/>
      {problem && <p role="alert" className="mt-2.5 shrink-0 rounded-[12px] bg-tint px-3 py-2.5 text-[13px]">{problem}</p>}
      {asWritten && <p role="status" className="mt-2.5 flex shrink-0 items-start justify-between gap-3 text-[12px] leading-relaxed text-ink2"><span><Trans>Check it: it can be wrong. Add the names of people and places, which it doesn’t know.</Trans></span>{written.before.trim() && <button type="button" onClick={() => { onChange(written.before); setWritten(null); }} className="shrink-0 font-semibold text-ink"><Trans>Undo</Trans></button>}</p>}
      {model && <div className="mt-3 shrink-0">
        <button type="button" onClick={writing ? stop : () => void write()} className="flex h-[42px] w-full items-center justify-center gap-2 rounded-full border border-rule text-[14px] font-semibold">
          {writing ? <><span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-rule border-t-accent"/><span role="status"><Trans>Looking at it… Tap to stop</Trans></span></> : <><Icon name="sparkle" size={16}/>{alt.trim() ? t`Write it again` : t`Write it for me`}</>}
        </button>
        <p className="mt-2 text-center text-[11px] text-ink2">{model.own ? t`Your own Pod server looks at a small copy and keeps nothing. Made with ${modelName}` : t`A small copy goes to another company’s server, which keeps nothing: ${modelName}`}</p>
      </div>}
      <button type="button" onClick={onClose} disabled={writing} className="mt-3 h-[42px] w-full shrink-0 rounded-full bg-accent text-[14px] font-bold text-white disabled:opacity-50"><Trans>Done</Trans></button>
    </section>
  </div>;
}
