/** Reads WebVTT, the captions format, as far as Paper needs it: when each line is said, and its words. */
export type Cue = { start: number; end: number; text: string };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", nbsp: "\u00a0", lrm: "\u200e", rlm: "\u200f" };

/** A cue's words, without the markup it may carry. */
export const cueWords = (text: string) => text
  .replace(/<[^>]*>/g, "")
  .replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, name: string) => ENTITIES[name])
  .trim();

const TIMING = /^(?:(\d+):)?(\d{2}):(\d{2})[.,](\d{3})[ \t]+-->[ \t]+(?:(\d+):)?(\d{2}):(\d{2})[.,](\d{3})/;
const seconds = (hours: string | undefined, minutes: string, rest: string, ms: string) => Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(rest) + Number(ms) / 1000;

export function parseVtt(vtt: string): Cue[] {
  return vtt.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split(/\n{2,}/).flatMap((block) => {
    const lines = block.split("\n");
    const at = lines.findIndex((line) => TIMING.test(line));
    const [, h1, m1, s1, ms1, h2, m2, s2, ms2] = TIMING.exec(lines[at] ?? "") ?? [];
    const text = cueWords(lines.slice(at + 1).join("\n"));
    if (at < 0 || !text) return [];
    return [{ start: seconds(h1, m1, s1, ms1), end: seconds(h2, m2, s2, ms2), text }];
  });
}

/** 75.4 as "1:15". */
export function clockTime(value: number): string {
  const whole = Math.max(0, Math.floor(value));
  const [hours, minutes, rest] = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, String(whole % 60).padStart(2, "0")];
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

/** A language's name, as English says it; the tag itself when there is none. */
export function languageName(tag: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}
