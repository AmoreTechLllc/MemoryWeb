import { useEffect, useState, type RefObject } from "react";
import { readCaptions } from "./api/clipCaptions";
import type { MediaCaptions } from "./api/types";
import { formatLocale } from "./i18n/format";
import { languageName } from "./i18n/postLanguage";
import { storeSetting, useStoredSetting } from "./settings";
import { cueWords } from "./webvtt";

/** The reader's own choice, once they made one; until then captions go with a muted video. */
export const CAPTIONS_KEY = "paper-video-captions";

type Track = Pick<TextTrack, "kind" | "language" | "label">;

export const isCaption = (track: Pick<Track, "kind">) => track.kind === "captions" || track.kind === "subtitles";

/** The captions to show: in the reader's language when there are any, else the first (the video's own, as a rule). */
export function pickCaptions<T extends Track>(tracks: readonly T[], languages: readonly string[]): T | undefined {
  const captions = tracks.filter(isCaption);
  const base = (language: string) => language.toLowerCase().split("-")[0];
  for (const wanted of languages) {
    const match = captions.find((track) => track.language.toLowerCase() === wanted.toLowerCase())
      ?? captions.find((track) => track.language && base(track.language) === base(wanted));
    if (match) return match;
  }
  return captions[0];
}

export const captionsOn = (choice: string, muted: boolean) => (choice === "on" ? true : choice === "off" ? false : muted);

/** The app's language, then the ones that the browser names. */
const spoken = () => [formatLocale(), ...navigator.languages];

/** The one of a post's captions that this reader gets. */
export const captionsFor = (captions: readonly MediaCaptions[] | undefined, languages = spoken()) =>
  pickCaptions((captions ?? []).map((entry) => ({ ...entry, kind: "captions" as const, label: languageName(entry.language) })), languages);

/** Captions that came with the post, as a file for the player's <track>. Fetched once the video plays. */
export function useGivenCaptions(captions: readonly MediaCaptions[] | undefined, playing: boolean) {
  const given = captionsFor(captions);
  const path = playing ? given?.url : undefined;
  const [file, setFile] = useState<{ path: string; src: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    let src: string | undefined;
    let gone = false;
    readCaptions(path).then((vtt) => {
      if (gone) return;
      src = URL.createObjectURL(new Blob([vtt], { type: "text/vtt" }));
      setFile({ path, src });
    }).catch(() => undefined);
    return () => {
      gone = true;
      if (src) URL.revokeObjectURL(src);
    };
  }, [path]);
  return given && file && file.path === path ? { src: file.src, language: given.language, label: given.label } : null;
}

/** The words of the cues on screen, without their markup. */
function wordsOf(track: TextTrack): string {
  return Array.from(track.activeCues ?? [], (cue) => ("text" in cue ? String((cue as VTTCue).text) : ""))
    .map(cueWords)
    .filter(Boolean)
    .join("\n");
}

/**
 * The captions a video brings (Bluesky's come in its playlist; the player adds them as it reads it). Paper draws the
 * words itself, so they sit clear of what is on top of the video. `playing` is false until the element has its video.
 */
export function useCaptions(video: RefObject<HTMLVideoElement | null>, playing: boolean, muted: boolean) {
  const choice = useStoredSetting(CAPTIONS_KEY, "");
  // Turned on in the browser's own controls, or by the device's setting for captions.
  const [asked, setAsked] = useState(false);
  const [available, setAvailable] = useState(false);
  const [words, setWords] = useState("");
  const on = captionsOn(choice, muted) || (asked && choice !== "off");

  useEffect(() => {
    const tracks = video.current?.textTracks;
    if (!playing || !tracks) return;
    let current: TextTrack | undefined;
    const show = () => setWords(current ? wordsOf(current) : "");
    const settle = () => {
      const next = pickCaptions(Array.from(tracks), spoken());
      setAvailable(next !== undefined);
      for (const track of Array.from(tracks)) {
        if (!isCaption(track)) continue;
        // "hidden" reads the words without the browser drawing them; "disabled" doesn't fetch them at all.
        const mode = on && track === next ? "hidden" : "disabled";
        if (track.mode !== mode) track.mode = mode;
      }
      const reading = on ? next : undefined;
      if (reading === current) return;
      current?.removeEventListener("cuechange", show);
      current = reading;
      current?.addEventListener("cuechange", show);
      show();
    };
    const change = () => {
      if (!Array.from(tracks).some((track) => isCaption(track) && track.mode === "showing")) return;
      setAsked(true);
      settle();
    };
    settle();
    tracks.addEventListener("change", change);
    tracks.addEventListener("addtrack", settle);
    tracks.addEventListener("removetrack", settle);
    return () => {
      tracks.removeEventListener("change", change);
      tracks.removeEventListener("addtrack", settle);
      tracks.removeEventListener("removetrack", settle);
      current?.removeEventListener("cuechange", show);
      setWords("");
    };
  }, [video, playing, on]);

  return { available, on, words: on ? words : "", toggle: () => { setAsked(false); storeSetting(CAPTIONS_KEY, on ? "off" : "on"); } };
}
