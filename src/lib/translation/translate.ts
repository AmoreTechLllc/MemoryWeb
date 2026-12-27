import { translateTexts, type TranslationService, type TranslationStatus } from "../api/translation";
import type { TextLink } from "../textLinks";
import { deviceAvailability, deviceTranslates, translateOnDevice } from "./device";
import type { TranslationChoice } from "./settings";
import { joinPieces, piecesOf, relink } from "./text";

export type Translated = { text: string; links: TextLink[]; source: string | null; target: string; by: TranslationService | "device" };

/** The person asked for this device alone, and it doesn't have the language. */
export class DeviceCannotError extends Error {}

export type Way = "device" | "service";

/** Who can translate, in the order they are tried. */
export function waysOf(using: TranslationChoice["using"], status: TranslationStatus | null, device = deviceTranslates()): Way[] {
  const service = status?.available === true;
  // Asked for this device: a post goes nowhere else without a yes.
  if (using === "device" && device) return ["device"];
  // Someone who set their own service wants its translations.
  const serviceFirst = using === "service" || Boolean(status?.own);
  const ways: Way[] = serviceFirst ? ["service", "device"] : ["device", "service"];
  return ways.filter((way) => (way === "device" ? device : service));
}

type Request = {
  text: string;
  links?: TextLink[];
  source: string | null;
  target: string;
  ways: Way[];
  /** A tap: only then may the browser download a language. */
  tapped: boolean;
  onProgress?: (done: number) => void;
};

const MOST_KEPT = 200;
const kept = new Map<string, Promise<Translated>>();

async function run({ text, links, source, target, ways, tapped, onProgress }: Request): Promise<Translated> {
  const pieces = piecesOf(text);
  const finish = (translated: string[], from: string | null, by: Translated["by"]): Translated => ({ ...relink(text, links, joinPieces(text, translated)), source: from, target, by });
  let failure: unknown = null;
  for (const [position, way] of ways.entries()) {
    const last = position === ways.length - 1;
    try {
      if (way === "device") {
        const has = source ? await deviceAvailability(source, target) : "unavailable";
        // A download takes a while: a service that is there answers sooner.
        if (has !== "available" && (has === "unavailable" || !tapped || !last)) throw new DeviceCannotError();
        return finish(await translateOnDevice(pieces, source!, target, onProgress), source, "device");
      }
      const sent = pieces.flatMap((piece, index) => (/\p{L}/u.test(piece) ? [index] : []));
      const { service, translations } = await translateTexts(sent.map((index) => pieces[index]), target, source);
      const all = [...pieces];
      sent.forEach((index, at) => { all[index] = translations[at]?.text ?? all[index]; });
      return finish(all, source ?? translations.find((each) => each.source)?.source ?? null, service);
    } catch (error) {
      // What the service said tells more than that this device lacks the language.
      if (!failure || !(error instanceof DeviceCannotError)) failure = error;
    }
  }
  throw failure ?? new DeviceCannotError();
}

/** Translates a post, or answers the translation made before while the app is open. */
export function translate(request: Request): Promise<Translated> {
  const key = JSON.stringify([request.text, request.source, request.target, request.ways]);
  let made = kept.get(key);
  if (!made) {
    made = run(request);
    kept.set(key, made);
    made.catch(() => kept.delete(key));
    if (kept.size > MOST_KEPT) kept.delete(kept.keys().next().value!);
  }
  return made;
}

/** After a change of service, posts are translated afresh. */
export const forgetTranslations = () => kept.clear();

let turn: Promise<unknown> = Promise.resolve();
/** One at a time, for posts nobody tapped. */
export function translateInTurn(request: Request, stillWanted: () => boolean): Promise<Translated | null> {
  const mine = turn.then(() => (stillWanted() ? translate(request) : null));
  turn = mine.catch(() => undefined);
  return mine;
}
