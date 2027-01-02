import { MemoryApiRequestError } from "../api/client";
import { translateTexts, type TranslationService, type TranslationStatus } from "../api/translation";
import type { TextLink } from "../textLinks";
import { deviceAvailability, deviceTranslates, fetchLanguage, translateOnDevice } from "./device";
import type { TranslationChoice } from "./settings";
import { joinPieces, piecesOf, relink } from "./text";

export type Translated = { text: string; links: TextLink[]; source: string | null; target: string; by: TranslationService | "device"; /** A better one may be had soon. */ passing?: boolean };

/** Whether a translation says anything the original doesn't: a text already in the asked language comes back as it was. */
export const saysMore = (made: Translated, text: string): boolean => made.text.trim() !== text.trim();

/** The person asked for this device alone, and it doesn't have the language. */
export class DeviceCannotError extends Error {}

/** The service was too busy for it just now, or away: a little later it may do it. */
export class NotNowError extends Error {}

export type Way = "device" | "service";

/** Who can translate, in the order they are tried. */
export function waysOf(using: TranslationChoice["using"], status: TranslationStatus | null, device = deviceTranslates()): Way[] {
  const service = status?.available === true;
  // Asked for this device: a post goes nowhere else without a yes, also where the browser has no translator (any more).
  if (using === "device") return device || service ? ["device"] : [];
  // Someone who set their own service wants its translations.
  const serviceFirst = using === "service" || Boolean(status?.own);
  const ways: Way[] = serviceFirst ? ["service", "device"] : ["device", "service"];
  return ways.filter((way) => (way === "device" ? device : service));
}

/** Whether a text is still near the screen, and whether it is on it: those go first. */
export type Wanted = (() => boolean) & { now?: () => boolean };

type Request = {
  text: string;
  links?: TextLink[];
  source: string | null;
  target: string;
  ways: Way[];
  /** A tap: only then may the browser download a language. */
  tapped: boolean;
  /** For a text nobody tapped: whether it is still near the screen. Such texts go to the service together. */
  wanted?: Wanted;
  onProgress?: (done: number) => void;
};

const MOST_KEPT = 500;
/** As long as the Pod keeps one that a better one may soon take the place of. */
const PASSING_MS = 10 * 60_000;
const kept = new Map<string, Promise<Translated>>();
const made = new Map<string, Translated>();

/** The reader scrolled past before its turn came. */
export class PassedError extends Error {}

type Sent = Awaited<ReturnType<typeof translateTexts>>;
type Waiting = { texts: string[]; target: string; source: string | null; wanted: Wanted; done: (sent: Sent) => void; fail: (error: unknown) => void };

const TOGETHER_MS = 40;
/** Few, so that the first ones needn't wait for the last: a model on the Pod's own server does 40 to 90 letters a second. */
const MOST_TEXTS = 8;
const MOST_LETTERS = 400;
/** One of these is as much work as three others. */
const DENSE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Khmer}\p{Script=Myanmar}]/gu;
const lettersIn = (texts: string[]): number => texts.reduce((sum, text) => sum + text.length + 2 * (text.match(DENSE)?.length ?? 0), 0);
const REST_MS = 60_000;
let waiting: Waiting[] = [];
let sending = false;
let restUntil = 0;
/** What those who come while it rests are told. */
let restReason: unknown = null;

/** One request at a time: what comes up while it is under way goes out together in the next. */
async function sendWaiting() {
  sending = true;
  await new Promise((resolve) => setTimeout(resolve, TOGETHER_MS));
  while (waiting.length) {
    for (const each of waiting) if (!each.wanted()) each.fail(new PassedError());
    waiting = waiting.filter((each) => each.wanted());
    // What is on the screen first, in its order.
    const now = new Set(waiting.filter((each) => each.wanted.now?.()));
    waiting = [...now, ...waiting.filter((each) => !now.has(each))];
    const [first] = waiting;
    if (!first) break;
    const batch: Waiting[] = [];
    let count = 0;
    let letters = 0;
    for (const each of waiting) {
      if (each.target !== first.target || each.source !== first.source || (batch.length && (count + each.texts.length > MOST_TEXTS || letters + lettersIn(each.texts) > MOST_LETTERS))) continue;
      batch.push(each);
      count += each.texts.length;
      letters += lettersIn(each.texts);
    }
    waiting = waiting.filter((each) => !batch.includes(each));
    if (Date.now() < restUntil) {
      for (const each of batch) each.fail(restReason);
      continue;
    }
    try {
      const { service, translations } = await translateTexts(batch.flatMap((each) => each.texts), first.target, first.source);
      let at = 0;
      for (const each of batch) each.done({ service, translations: translations.slice(at, at += each.texts.length) });
    } catch (error) {
      // Busy, out of its daily amount or away, or it doesn't take the key: nobody asked for these, so it is left alone for a while.
      if (error instanceof MemoryApiRequestError && (error.status === 0 || error.status === 429 || error.status >= 500 || /KEY_(?:REFUSED|USED_UP)$/u.test(error.code))) {
        restUntil = Date.now() + REST_MS;
        // Too many requests, or away. What is used up for the day, or a key it doesn't take, is no better a minute later.
        restReason = /(?:_LIMIT|KEY_(?:REFUSED|USED_UP))$/u.test(error.code) ? error : new NotNowError();
        for (const each of batch) each.fail(restReason);
      } else for (const each of batch) each.fail(error);
    }
  }
  sending = false;
}

const translateTogether = (texts: string[], target: string, source: string | null, wanted: Wanted) =>
  new Promise<Sent>((done, fail) => {
    waiting.push({ texts, target, source, wanted, done, fail });
    if (!sending) void sendWaiting();
  });

async function run({ text, links, source, target, ways, tapped, wanted, onProgress }: Request): Promise<Translated> {
  const pieces = piecesOf(text);
  const finish = (translated: string[], from: string | null, by: Translated["by"], passing = false): Translated => ({ ...relink(text, links, joinPieces(text, translated)), source: from, target, by, ...(passing ? { passing } : {}) });
  let failure: unknown = null;
  for (const [position, way] of ways.entries()) {
    const last = position === ways.length - 1;
    try {
      if (way === "device") {
        const has = source ? await deviceAvailability(source, target) : "unavailable";
        // A download takes a while: a service that is there answers sooner, and this device has the language later.
        if (!last && (has === "downloadable" || has === "downloading")) fetchLanguage(source!, target, tapped);
        if (has !== "available" && (has === "unavailable" || !tapped || !last)) throw new DeviceCannotError();
        return finish(await translateOnDevice(pieces, source!, target, onProgress), source, "device");
      }
      const sent = pieces.flatMap((piece, index) => (/\p{L}/u.test(piece) ? [index] : []));
      const { service, translations } = await (wanted ? translateTogether(sent.map((index) => pieces[index]), target, source, wanted) : translateTexts(sent.map((index) => pieces[index]), target, source));
      const all = [...pieces];
      sent.forEach((index, at) => { all[index] = translations[at]?.text ?? all[index]; });
      if (source && translations.every((each, at) => each.passing && each.text.trim() === pieces[sent[at]].trim())) throw new NotNowError();
      // Who made it: for a text in pieces, the one that stood in for a part is the one to know of.
      const by = translations.find((each) => each.service)?.service ?? service;
      return finish(all, source ?? translations.find((each) => each.source)?.source ?? null, by, translations.some((each) => each.passing));
    } catch (error) {
      if (error instanceof PassedError) throw error;
      // What the service said tells more than that this device lacks the language.
      if (!failure || !(error instanceof DeviceCannotError)) failure = error;
    }
  }
  throw failure ?? new DeviceCannotError();
}

type Asked = Pick<Request, "text" | "links" | "source" | "target" | "ways">;

/** With its links: the same words may name someone else in another post. */
const keyOf = ({ text, links = [], source, target, ways }: Asked) => JSON.stringify([text, links, source, target, ways]);

/** Translates a post, or answers the translation made before while the app is open. */
export function translate(request: Request): Promise<Translated> {
  const key = keyOf(request);
  let making = kept.get(key);
  if (!making) {
    making = run(request);
    kept.set(key, making);
    const mine = making;
    // After a change of service, what was under way is not kept.
    mine.then((done) => {
      if (kept.get(key) !== mine) return;
      made.set(key, done);
      if (done.passing) setTimeout(() => { if (kept.get(key) === mine) { kept.delete(key); made.delete(key); } }, PASSING_MS);
    }, () => { if (kept.get(key) === mine) kept.delete(key); });
    if (kept.size > MOST_KEPT) {
      const oldest = kept.keys().next().value!;
      kept.delete(oldest);
      made.delete(oldest);
    }
  }
  return making;
}

/** A translation made before, at once: a post that comes back on screen has it from its first moment. */
export const translatedBefore = (request: Asked): Translated | null => made.get(keyOf(request)) ?? null;

/** After a change of service, posts are translated afresh. */
export function forgetTranslations() {
  kept.clear();
  made.clear();
  restUntil = 0;
}
