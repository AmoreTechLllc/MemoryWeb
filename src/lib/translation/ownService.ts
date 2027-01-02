import { t } from "@lingui/core/macro";
import { MemoryApiRequestError } from "../api/client";
import { ownKeyStore } from "../ownKey";
import { tunnelFetch } from "../tunnel";
import { wordsOf } from "./languages";

/**
 * A person's own translation service: their key for DeepL or Proton Translate, or a LibreTranslate server. This device
 * asks it itself, so neither the Pod nor Memory sees the key, or what is translated with it (../ownKey.ts keeps it).
 * DeepL and Proton refuse web pages, so they are asked through a tunnel that only this device and they can read
 * (../tunnel.ts); LibreTranslate allows every page.
 */

export type TranslationServiceId = "deepl" | "proton" | "libretranslate";
export type OwnTranslation = {
  service: TranslationServiceId;
  /** Null only for a LibreTranslate server that asks for none. */
  key: string | null;
  /** The LibreTranslate server, without a trailing slash; null for the others. */
  url: string | null;
};
export type OwnTranslationInUse = {
  service: TranslationServiceId;
  url: string | null;
  /** DeepL's free plan, whose terms let DeepL keep what it translates. */
  free: boolean;
};

/** Shown beside a translation. DeepL's terms ask for its name. */
export const TRANSLATION_SERVICES: Record<TranslationServiceId, { id: TranslationServiceId; name: string; url: string }> = {
  deepl: { id: "deepl", name: "DeepL", url: "https://www.deepl.com" },
  proton: { id: "proton", name: "Proton Translate", url: "https://translate.proton.me" },
  libretranslate: { id: "libretranslate", name: "LibreTranslate", url: "https://libretranslate.com" },
};

/** DeepL's keys for its free plan end this way, and work only on its own address. */
const isFree = ({ service, key }: OwnTranslation) => service === "deepl" && Boolean(key?.endsWith(":fx"));

export const translationKeys = ownKeyStore<OwnTranslation, OwnTranslationInUse>({
  database: "paper-translation",
  label: "own-translation",
  item: "settings:translation",
  inUse: (own) => ({ service: own.service, url: own.url, free: isFree(own) }),
});

export type OwnTranslationProblem = "INPUT" | "KEY_REFUSED" | "KEY_USED_UP" | "TOO_LONG" | "LANGUAGE" | "BUSY" | "UNREACHABLE" | "FAILED";

/** What went wrong, in words for the person: never the service's own, which can repeat the text or the key. */
export class OwnTranslationError extends MemoryApiRequestError {
  constructor(problem: OwnTranslationProblem, message?: string) {
    const [status, words] = ({
      INPUT: [400, t`That doesn’t look right. Check it and try again.`],
      KEY_REFUSED: [422, t`Your translation service didn’t accept your key.`],
      KEY_USED_UP: [422, t`The credit of your translation key is used up.`],
      TOO_LONG: [413, t`This is too long to translate.`],
      LANGUAGE: [422, t`Your translation service can’t translate this language.`],
      BUSY: [429, t`Your translation service is busy. Try again in a moment.`],
      UNREACHABLE: [503, t`This device couldn’t reach your translation service.`],
      FAILED: [502, t`Your translation service didn’t answer as expected.`],
    } satisfies Record<OwnTranslationProblem, [number, string]>)[problem];
    super(message ?? words, status, `OWN_TRANSLATION_${problem}`);
    this.name = "OwnTranslationError";
  }
}

/** What was typed, checked. */
export function readOwnTranslation({ service, key = "", url = "" }: { service: TranslationServiceId; key?: string; url?: string }): OwnTranslation {
  const word = key.trim();
  // It goes into a header: one word of visible ASCII.
  if ((word && !/^[\x21-\x7e]{1,512}$/u.test(word)) || (service !== "libretranslate" && !word)) throw new OwnTranslationError("INPUT", t`That doesn’t look like a key. It’s one word, without spaces.`);
  if (service !== "libretranslate") return { service, key: word, url: null };
  const typed = url.trim();
  const whole = /^[a-z][a-z0-9+.-]*:\/\//iu.test(typed) ? typed : `https://${typed}`;
  const address = typed && typed.length <= 2048 && URL.canParse(whole) ? new URL(whole) : null;
  if (!address || address.protocol !== "https:" || address.username || address.password) throw new OwnTranslationError("INPUT", t`Enter the https address of your server.`);
  return { service, key: word || null, url: `${address.origin}${address.pathname}`.replace(/\/+$/u, "") };
}

// ---- Languages ----

/** Other names services have for one language, tried when the tag itself isn't offered. */
const SAME: Record<string, string[]> = {
  no: ["nb"], nb: ["no"], tl: ["fil"], fil: ["tl"],
  // LibreTranslate's older codes for simplified and traditional Chinese are zh and zt.
  "zh-hans": ["zh"], "zh-hant": ["zt"], zh: ["zh-hans"],
  // Where only variants are offered.
  en: ["en-us", "en-gb"], pt: ["pt-pt", "pt-br"],
};

/** A service's code as a tag; null when it is none. */
export function tagOf(code: unknown): string | null {
  if (typeof code !== "string" || !code || code.length > 35) return null;
  if (code.toLowerCase() === "zt") return "zh-Hant";
  try {
    return Intl.getCanonicalLocales(code.replaceAll("_", "-"))[0] ?? null;
  } catch {
    return null;
  }
}

/** The offered code for a tag, or null: the tag itself, then ever wider ones. */
export function codeFor(tag: string, codes: readonly string[]): string | null {
  const canonical = tagOf(tag);
  if (!canonical) return null;
  const offered = new Map(codes.map((code) => [code.toLowerCase(), code]));
  const locale = new Intl.Locale(canonical);
  // Never the other Chinese characters: "zh" alone is simplified everywhere.
  const wide = locale.language === "zh" ? `zh-${(locale.maximize().script ?? "Hans").toLowerCase()}` : locale.language;
  for (const each of [canonical.toLowerCase(), wide]) {
    for (const name of [each, ...(SAME[each] ?? [])]) if (offered.has(name)) return offered.get(name)!;
  }
  return null;
}

// ---- Asking ----

const MAX_CHARACTERS = 20_000;
const MAX_ANSWER = 1_000_000;
const ASK_MS = 30_000;
/** Services ask to be asked again a little later after these, and charge for none of them. */
const RETRIED = new Set([429, 500, 503, 529]);
const RETRY_MS = [400, 1_200];
/** /detect requests to LibreTranslate at the same time. */
const DETECTED_AT_ONCE = 6;

type Json = Record<string, unknown>;
type Language = { code: string; source: boolean; target: boolean; /** Only these, from this one. */ targets?: string[] };
export type OwnTranslated = { text: string; source: string | null };

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null;
const listOf = (value: unknown): Json[] => {
  if (!Array.isArray(value)) throw new OwnTranslationError("FAILED");
  return value.filter(isObject);
};

function addressOf(own: OwnTranslation): string {
  if (own.service === "libretranslate") return own.url!;
  return own.service === "proton" ? "https://translate-api.proton.me" : isFree(own) ? "https://api-free.deepl.com" : "https://api.deepl.com";
}

async function ask(own: OwnTranslation, path: string, signal: AbortSignal, body?: Json, attempt = 0): Promise<unknown> {
  const libre = own.service === "libretranslate";
  let status = 0;
  let said: unknown = null;
  try {
    const response = await (libre ? fetch : tunnelFetch)(`${addressOf(own)}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(libre ? {} : { Authorization: `${own.service === "deepl" ? "DeepL-Auth-Key" : "Bearer"} ${own.key}` }),
      },
      ...(body ? { body: JSON.stringify(libre && own.key ? { ...body, api_key: own.key } : body) } : {}),
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal,
    });
    status = response.status;
    const text = await response.text();
    if (text.length <= MAX_ANSWER) said = JSON.parse(text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw new OwnTranslationError("UNREACHABLE");
  }
  if (status >= 200 && status < 300 && said !== null) return said;
  if (RETRIED.has(status) && attempt < RETRY_MS.length) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS[attempt] * (0.75 + Math.random() / 2)));
    return ask(own, path, signal, body, attempt + 1);
  }
  if (status === 401 || status === 403) throw new OwnTranslationError("KEY_REFUSED");
  if (status === 402 || status === 456) throw new OwnTranslationError("KEY_USED_UP");
  if (status === 413) throw new OwnTranslationError("TOO_LONG");
  throw new OwnTranslationError(status === 429 || status === 503 || status === 529 ? "BUSY" : "FAILED");
}

async function languagesOf(own: OwnTranslation): Promise<Language[]> {
  const signal = AbortSignal.timeout(ASK_MS);
  if (own.service === "deepl") {
    return listOf(await ask(own, "/v3/languages?resource=translate_text", signal))
      .filter((each) => typeof each.lang === "string")
      .map((each) => ({ code: each.lang as string, source: each.usable_as_source === true, target: each.usable_as_target === true }));
  }
  if (own.service === "proton") {
    const said = await ask(own, "/v1/languages", signal);
    return listOf(isObject(said) ? said.languages : null).filter((each) => typeof each.code === "string").map((each) => ({ code: each.code as string, source: true, target: true }));
  }
  const listed = listOf(await ask(own, "/languages", signal)).filter((each) => typeof each.code === "string");
  const reached = new Set(listed.flatMap((each) => (Array.isArray(each.targets) ? each.targets : [each.code])));
  return listed.map((each) => ({ code: each.code as string, source: true, target: reached.has(each.code), ...(Array.isArray(each.targets) ? { targets: each.targets.map(String) } : {}) }));
}

/** The languages of the service in use, asked for once while the app is open. */
let offered: { of: string; languages: Promise<Language[]> } | null = null;
function offeredBy(own: OwnTranslation): Promise<Language[]> {
  const of = JSON.stringify([own.service, own.key, own.url]);
  if (offered?.of !== of) {
    const mine = { of, languages: languagesOf(own) };
    offered = mine;
    mine.languages.catch(() => { if (offered === mine) offered = null; });
  }
  return offered!.languages;
}

/** On signing out: the key is in there too. */
export async function forgetOwnTranslation(actor?: string): Promise<void> {
  offered = null;
  await translationKeys.forget(actor);
}

export const ownTranslationLanguages = async (own: OwnTranslation): Promise<{ tag: string; target: boolean }[]> =>
  (await offeredBy(own)).map(({ code, target }) => ({ tag: tagOf(code) ?? code, target }));

function answers(items: unknown, count: number, sourceKey: string): OwnTranslated[] {
  const listed = listOf(items);
  if (listed.length !== count) throw new OwnTranslationError("FAILED");
  return listed.map((each) => {
    if (typeof each.text !== "string") throw new OwnTranslationError("FAILED");
    return { text: each.text, source: tagOf(each[sourceKey]) };
  });
}

/** LibreTranslate tells one language for a whole request, so each text's is asked for, and those of one go together. */
async function byLibre(own: OwnTranslation, texts: string[], source: string | null, target: string, languages: readonly Language[], signal: AbortSignal): Promise<OwnTranslated[]> {
  const detect = async (text: string): Promise<string | null> => {
    const words = wordsOf(text);
    if (!words) return null;
    const [best] = listOf(await ask(own, "/detect", signal, { q: words }));
    // It answers English with a confidence of 0 when it can't tell.
    return typeof best?.language === "string" && Number(best.confidence) > 0 ? best.language : null;
  };
  const sources: (string | null)[] = [];
  for (let start = 0; start < texts.length; start += DETECTED_AT_ONCE) {
    sources.push(...(await Promise.all(texts.slice(start, start + DETECTED_AT_ONCE).map((text) => source ?? detect(text)))));
  }
  const results = texts.map((text, index) => ({ text, source: tagOf(sources[index]) }));
  for (const from of new Set(sources)) {
    // A text in no language it can tell, in the asked one already, or in one it can't translate from stays as it is.
    if (from === null || from === target || languages.find((each) => each.code === from)?.targets?.includes(target) === false) continue;
    const group = texts.flatMap((_, index) => (sources[index] === from ? [index] : []));
    const said = await ask(own, "/translate", signal, { q: group.map((index) => texts[index]), source: from, target, format: "text" });
    const translated = isObject(said) ? said.translatedText : null;
    if (!Array.isArray(translated) || translated.length !== group.length || !translated.every((text) => typeof text === "string")) throw new OwnTranslationError("FAILED");
    group.forEach((index, at) => { results[index] = { text: translated[at] as string, source: tagOf(from) }; });
  }
  return results;
}

/** Texts translated by the person's own service, asked from this device. */
export async function translateByOwn(own: OwnTranslation, texts: string[], target: string, source: string | null): Promise<OwnTranslated[]> {
  if (texts.length === 0) return [];
  if (texts.reduce((sum, text) => sum + text.length, 0) > MAX_CHARACTERS) throw new OwnTranslationError("TOO_LONG");
  const languages = await offeredBy(own);
  const to = codeFor(target, languages.filter((each) => each.target).map((each) => each.code));
  if (!to) throw new OwnTranslationError("LANGUAGE");
  // A language the service doesn't know by that name: it tells it by itself.
  const from = source && codeFor(source, languages.filter((each) => each.source).map((each) => each.code));
  if (from === to) return texts.map((text) => ({ text, source: tagOf(from) }));
  const pairs = from ? languages.find((each) => each.code === from)?.targets : undefined;
  if (pairs && !pairs.includes(to)) throw new OwnTranslationError("LANGUAGE");
  const signal = AbortSignal.timeout(ASK_MS);
  if (own.service === "libretranslate") return byLibre(own, texts, from, to, languages, signal);
  if (own.service === "deepl") {
    const said = await ask(own, "/v2/translate", signal, { text: texts, target_lang: to.toUpperCase(), ...(from ? { source_lang: from.toUpperCase() } : {}) });
    return answers(isObject(said) ? said.translations : null, texts.length, "detected_source_language");
  }
  const said = await ask(own, "/v1/translate", signal, {
    texts,
    target: to,
    ...(from ? { source: from } : {}),
    format: "text",
    // Each on its own: they are different people's posts.
    related: false,
  });
  return answers(isObject(said) ? said.translations : null, texts.length, "source");
}

/** Tries a service before it is kept, so that a mistyped key is told at once. */
export async function tryOwnTranslation(own: OwnTranslation): Promise<OwnTranslation> {
  const languages = await offeredBy(own);
  if (own.service === "libretranslate") {
    // Its languages are open to anyone: only a translation tells whether it takes the key.
    const from = languages.find((each) => each.targets?.some((target) => target !== each.code));
    const to = from?.targets?.find((target) => target !== from.code);
    if (!from || !to) throw new OwnTranslationError("FAILED");
    await byLibre(own, ["OK"], from.code, to, languages, AbortSignal.timeout(ASK_MS));
  }
  return own;
}
