import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import { captionsJob, makeCaptions, type CaptionsJob } from "../../lib/api/clipCaptions";
import { MemoryApiRequestError } from "../../lib/api/client";
import { parseVtt, type Cue } from "../../lib/webvtt";

/** Until the service that makes captions runs, the composer has no button for them. */
export const CAPTIONS_READY: boolean = false;

/** Captions of a clip in the composer. They go out only once their author has added them to the post. */
export type WrittenCaptions = { language: string; cues: Cue[]; automatic: boolean; added: boolean };
export type ClipCaptions = { making?: { step: "sending" | "waiting" | "working"; progress: number }; problem?: string; written?: WrittenCaptions };

/** What Bluesky takes for one video. */
const BLUESKY_BYTES = 20_000;
/** A cue's times and line breaks in the file. */
const CUE_BYTES = 33;
export const tooLongForBluesky = (cues: readonly Cue[]) =>
  cues.reduce((sum, { text }) => sum + new TextEncoder().encode(text).byteLength + CUE_BYTES, 7) > BLUESKY_BYTES;

/** Languages of the speech models, the most spoken first in the list that the browser sorts by name. */
export const CAPTION_LANGUAGES = "ar bg bn ca cs da de el en es et fa fi fr he hi hr hu id is it ja ko lt lv mk ms mt nb nl pl pt ro ru sk sl sr sv sw ta te th tl tr uk ur vi zh".split(" ");

const CHECK_EVERY_MS = 1_500;
/** Checks that may fail in a row: a phone loses its connection for a moment, a server restarts. */
const FAILURES = 6;

const pause = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal.aborted) return reject(signal.reason as Error);
  const timer = setTimeout(resolve, ms);
  signal.addEventListener("abort", () => { clearTimeout(timer); reject(signal.reason as Error); }, { once: true });
});

/** Follows captions until they are there. Throws with words for the person when there will be none. */
export async function followCaptions(uploadId: string, language: string | undefined, signal: AbortSignal, tell: (job: CaptionsJob) => void, every = CHECK_EVERY_MS): Promise<CaptionsJob> {
  let job = await makeCaptions(uploadId, language, signal);
  for (let failures = 0; job.status === "waiting" || job.status === "working";) {
    tell(job);
    await pause(every, signal);
    try {
      job = await captionsJob(uploadId, job.id, signal);
      failures = 0;
    } catch (error) {
      const passing = error instanceof MemoryApiRequestError && (error.status === 0 || error.status >= 500);
      if (signal.aborted || !passing || ++failures >= FAILURES) throw error;
    }
  }
  if (job.status === "failed") throw new Error(t`Captions couldn’t be made from this file. Your post can still go out.`);
  return job;
}

/** The captions of the clips in a post, by the address of the clip's preview. */
export function useClipCaptions() {
  const [clips, setClips] = useState<Record<string, ClipCaptions>>({});
  const runs = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const running = runs.current;
    return () => { for (const run of running.values()) run.abort(); };
  }, []);

  const change = useCallback((url: string, next: (clip: ClipCaptions) => ClipCaptions) => setClips((current) => ({ ...current, [url]: next(current[url] ?? {}) })), []);
  const stop = useCallback((url: string) => {
    runs.current.get(url)?.abort();
    runs.current.delete(url);
    change(url, ({ written }) => ({ written }));
  }, [change]);
  const forget = useCallback((url: string) => {
    runs.current.get(url)?.abort();
    runs.current.delete(url);
    setClips((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== url)));
  }, []);

  /** Uploads the clip if that hasn't happened yet, and has its captions made. What was written before stays until then. */
  const make = useCallback(async (url: string, upload: () => Promise<string>, language: string | undefined) => {
    runs.current.get(url)?.abort();
    const run = new AbortController();
    runs.current.set(url, run);
    const tell = (making: ClipCaptions["making"]) => { if (!run.signal.aborted) change(url, ({ written }) => ({ written, making })); };
    tell({ step: "sending", progress: 0 });
    try {
      const uploadId = await upload();
      if (run.signal.aborted) return;
      const job = await followCaptions(uploadId, language, run.signal, ({ status, progress }) => tell({ step: status === "working" ? "working" : "waiting", progress }));
      const cues = parseVtt(job.vtt ?? "");
      if (run.signal.aborted) return;
      change(url, ({ written }) => cues.length > 0
        ? { written: { language: job.language ?? language ?? "en", cues, automatic: true, added: false } }
        : { written, problem: t`No speech was found in it.` });
    } catch (error) {
      if (!run.signal.aborted) change(url, ({ written }) => ({ written, problem: error instanceof Error && error.message ? error.message : t`Captions couldn’t be made. Try again.` }));
    } finally {
      if (runs.current.get(url) === run) runs.current.delete(url);
    }
  }, [change]);

  const write = useCallback((url: string, next: Partial<WrittenCaptions>) => change(url, (clip) => clip.written ? { ...clip, written: { ...clip.written, ...next } } : clip), [change]);
  return { clips, make, stop, forget, write };
}
