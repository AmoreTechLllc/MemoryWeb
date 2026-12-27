import { readingOf } from "./languages";

/**
 * The browser's own translator (the Translator API, in Chrome and Edge on computers and newer Chrome on some Android
 * phones). It runs on the device, so nothing is sent anywhere. Safari and Firefox don't offer theirs to web apps.
 */
type Pair = { sourceLanguage: string; targetLanguage: string };
type Availability = "available" | "downloadable" | "downloading" | "unavailable";
type DeviceTranslator = { translate: (text: string) => Promise<string>; destroy?: () => void };
type TranslatorApi = {
  availability: (pair: Pair) => Promise<Availability>;
  create: (options: Pair & { monitor?: (target: EventTarget) => void }) => Promise<DeviceTranslator>;
};

const api = (): TranslatorApi | null => (globalThis as { Translator?: TranslatorApi }).Translator ?? null;

export const deviceTranslates = (): boolean => api() !== null;

/** The API's own tags: the language alone, but for Chinese in traditional characters. */
export function deviceTag(tag: string): string {
  const reading = readingOf(tag) ?? tag;
  return reading === "zh-Hans" ? "zh" : reading;
}

const pairOf = (source: string, target: string): Pair => ({ sourceLanguage: deviceTag(source), targetLanguage: deviceTag(target) });

const nameOf = (pair: Pair) => `${pair.sourceLanguage}>${pair.targetLanguage}`;

export async function deviceAvailability(source: string, target: string): Promise<Availability> {
  try {
    return (await api()?.availability(pairOf(source, target))) ?? "unavailable";
  } catch {
    return "unavailable";
  }
}

const MOST_READY = 4;
const ready = new Map<string, Promise<DeviceTranslator>>();

function translatorOf(pair: Pair, onProgress?: (done: number) => void): Promise<DeviceTranslator> {
  const name = nameOf(pair);
  let made = ready.get(name);
  if (!made) {
    made = api()!.create({ ...pair, monitor: (target) => target.addEventListener("downloadprogress", (event) => onProgress?.((event as ProgressEvent).loaded)) });
    ready.set(name, made);
    made.catch(() => ready.delete(name));
    if (ready.size > MOST_READY) {
      const [oldest, translator] = ready.entries().next().value!;
      ready.delete(oldest);
      void translator.then((each) => each.destroy?.(), () => undefined);
    }
  }
  return made;
}

/** A language met this often is worth its download without a tap on Translate. */
const OFTEN = 3;
const met = new Map<string, number>();

/**
 * Has the browser download a language while a service translates, so that this device does it from then on. The browser
 * only starts that at a tap: the one on Translate, or for a language that keeps coming up the next one anywhere.
 */
export function fetchLanguage(source: string, target: string, tapped: boolean) {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const pair = pairOf(source, target);
  const name = nameOf(pair);
  if (ready.has(name)) return;
  const start = () => void translatorOf(pair).catch(() => undefined);
  if (tapped) return start();
  const times = (met.get(name) ?? 0) + 1;
  met.set(name, times);
  if (times === OFTEN) document.addEventListener("click", start, { once: true, capture: true });
}

/** `onProgress` hears how much of the language's one-time download is in, from 0 to 1. */
export async function translateOnDevice(texts: string[], source: string, target: string, onProgress?: (done: number) => void): Promise<string[]> {
  const translator = await translatorOf(pairOf(source, target), onProgress);
  const results: string[] = [];
  for (const text of texts) {
    // Line by line, so the post keeps its lines.
    const lines: string[] = [];
    for (const line of text.split("\n")) lines.push(line.trim() ? await translator.translate(line) : line);
    results.push(lines.join("\n"));
  }
  return results;
}
