import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { MemoryApiRequestError } from "../lib/api/client";
import { useTranslationStatus } from "../lib/api/translation";
import { languageName, postLanguages } from "../lib/i18n/postLanguage";
import { enoughToTranslate, guessedBefore, guessLanguage, saidLanguage, sameLanguage } from "../lib/translation/languages";
import { whenNear } from "../lib/translation/near";
import { byItself as startsByItself, useTranslationChoice } from "../lib/translation/settings";
import { DeviceCannotError, NotNowError, PassedError, saysMore, translate, translatedBefore, waysOf, type Translated } from "../lib/translation/translate";
import { spoilerRuns } from "../lib/moderationView";
import { htmlToLinkedText } from "../lib/textLinks";
import { SpoilerBody } from "./ContentLabels";
import Reveal from "./Reveal";
import Icon from "./ui/Icon";

type BodyProps = ComponentProps<typeof SpoilerBody>;

const LINE = "flex flex-wrap items-center gap-x-1.5 gap-y-1 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2";
const TAP = "min-h-6 cursor-pointer border-0 bg-transparent p-0 font-mono text-[11px] uppercase tracking-[0.054em]";
/** Longer posts are not translated by themselves. */
const LONGEST = 500;
/** How long a post on screen may still change its words: after that someone is reading it, and the translation goes under it. */
const UNREAD_MS = 2000;
/** A service that was too busy is asked again after this, while the post is on screen, and so many times. */
const LATER_MS = 60_000;
const MOST_LATER = 2;
/** Translations put away with Hide, which don't come back by themselves. */
const putAway = new Set<string>();

/**
 * A post's words, with a translation for who doesn't read its language: in their place when it was made by itself before
 * anyone read them, else under them. `translatable` is for posts from the
 * networks; `brief` says that no warning comes with the words, so a short one may be translated by itself.
 */
export default function PostBody({ translatable, brief = false, ...body }: BodyProps & { translatable: boolean; brief?: boolean }) {
  // Emoji and numbers need no translation.
  return translatable && /\p{L}/u.test(body.text) ? <TextTranslation key={body.text} {...body} brief={brief} whole/> : <SpoilerBody {...body}/>;
}

/**
 * The translation of a text that stands above it. `lang` is what its author said; with `unsure` that is the language of
 * something else, such as the post a picture is in, and only counts when the text itself doesn't tell.
 */
export function Translation(props: BodyProps & { brief?: boolean; unsure?: boolean }) {
  // Emoji and numbers need no translation.
  return !/\p{L}/u.test(props.text) ? null : <TextTranslation key={props.text} {...props}/>;
}

/** `whole`: the text itself is shown here too, rather than above. */
function TextTranslation({ brief = false, unsure = false, whole = false, ...body }: BodyProps & { brief?: boolean; unsure?: boolean; whole?: boolean }) {
  const { text, html, inset = "mx-5" } = body;
  const links = useMemo(() => body.links ?? (html ? htmlToLinkedText(html).links : undefined), [body.links, html]);
  const choice = useTranslationChoice();
  const status = useTranslationStatus(choice.on);
  const ways = waysOf(choice.using, status);
  const able = choice.on && ways.length > 0;

  const [guessed, setGuessed] = useState<string | null>(() => guessedBefore(text));
  const [asked, setAsked] = useState(guessed !== null);
  const said = useMemo(() => saidLanguage(body.lang, text), [body.lang, text]);
  const guess = able && (unsure || !said);
  useEffect(() => {
    if (!guess) return;
    let here = true;
    void guessLanguage(text).then((language) => { if (here) { setGuessed(language); setAsked(true); } });
    return () => { here = false; };
  }, [guess, text]);
  const lang = unsure ? guessed ?? (asked ? said : null) : said ?? guessed;

  /** The language the reader says it is, when the author or the guess was wrong. */
  const [corrected, setCorrected] = useState<string | null>(null);
  const [shown, setShown] = useState<Translated | null>(null);
  const [away, setAway] = useState(() => putAway.has(text));
  /** What was asked for when it failed or came back unchanged: asked for otherwise (another language, another service), it is tried again. */
  const [quiet, setQuiet] = useState<string | null>(null);
  /** How often the service was too busy for it, and whether it is waiting to be asked again. */
  const [later, setLater] = useState({ times: 0, waiting: false });
  useEffect(() => {
    if (!later.waiting) return;
    const timer = setTimeout(() => setLater(({ times }) => ({ times, waiting: false })), LATER_MS);
    return () => clearTimeout(timer);
  }, [later]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [failure, setFailure] = useState<{ message: string; offerService: boolean } | null>(null);
  const latest = useRef(0);

  const source = corrected ?? lang ?? null;
  const into = choice.into;
  const foreign = source !== null && !sameLanguage(source, into) && !choice.reading.some((each) => sameLanguage(each, source));
  const auto = able && foreign && startsByItself(choice.auto, status) && brief && !away && text.length <= LONGEST && enoughToTranslate(text) && !spoilerRuns(text);
  const known = auto && !shown ? translatedBefore({ text, links, source, target: into, ways }) : null;
  const before = known && saysMore(known, text) ? known : null;
  const result = shown && sameLanguage(shown.target, into) ? shown : before;
  /** There from the first moment, so nothing has to make room for it. */
  const [ready] = useState(result !== null);
  /** The translation stands in the post's place. */
  const [instead, setInstead] = useState(whole && result !== null);
  const [since] = useState(() => Date.now());

  const run = async (from: string | null, using = ways) => {
    const mine = ++latest.current;
    putAway.delete(text);
    setAway(false);
    // Asked for by someone who sees the original: it stays.
    if (!result) setInstead(false);
    setBusy(true);
    setFailure(null);
    setProgress(null);
    try {
      const made = await translate({ text, links, source: from, target: into, ways: using, tapped: true, onProgress: (done) => { if (mine === latest.current) setProgress(done); } });
      if (mine === latest.current) setShown(made);
    } catch (error) {
      if (mine !== latest.current) return;
      const cannot = error instanceof DeviceCannotError;
      setFailure({
        message: cannot ? t`This device can’t translate this language.` : error instanceof MemoryApiRequestError && error.status > 0 ? error.message : t`The translation didn’t arrive. Try again.`,
        offerService: cannot && status?.available === true && !using.includes("service"),
      });
    } finally {
      if (mine === latest.current) setBusy(false);
    }
  };

  const line = useRef<HTMLDivElement>(null);
  const wayList = ways.join();
  const asking = [source, into, wayList].join(" ");
  const byItself = auto && !result && quiet !== asking && !later.waiting && !busy;
  useEffect(() => {
    const element = line.current;
    if (!byItself || !element) return;
    let here = true;
    const stop = whenNear(element, (near) => translate({ text, links, source, target: into, ways: wayList.split(",") as typeof ways, tapped: false, wanted: near }).then(
      (made) => {
        if (!here) return true;
        // It was in their language all along, or nobody could tell which it is in: Translate stays there to tap.
        if (!saysMore(made, text)) {
          setQuiet(asking);
          return true;
        }
        const { top } = (element.previousElementSibling ?? element).getBoundingClientRect();
        const view = element.closest(".page-content")?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight };
        // Not above the screen either, where another height would move what is being read.
        setInstead(whole && (top >= view.bottom || (top >= view.top && Date.now() - since < UNREAD_MS)));
        setShown(made);
        return true;
      },
      (error) => {
        if (error instanceof PassedError) return false;
        if (here && error instanceof NotNowError && later.times < MOST_LATER) {
          setLater({ times: later.times + 1, waiting: true });
          return true;
        }
        // Nobody asked, so a failure stays quiet: Translate is there to tap.
        if (here) setQuiet(asking);
        return true;
      },
    ));
    return () => { here = false; stop(); };
  }, [byItself, text, links, source, into, wayList, asking, whole, since, later.times]);

  const original = whole ? <SpoilerBody {...body}/> : null;
  if (!result && !(able && foreign)) return original;

  // On its way by itself: nothing shows until it is there, or until it takes longer and someone may want to ask.
  if (byItself && !later.times) return <>{original}<div ref={line}/></>;

  const name = source ? languageName(source) : "";
  if (!result) {
    const percent = progress !== null && progress < 1 ? Math.round(progress * 100) : null;
    return <>{original}<div className={`${inset} mt-[11px]`}>
      <button type="button" disabled={busy} onClick={(event) => { event.stopPropagation(); void run(source ?? null); }} className={`${LINE} min-h-6 cursor-pointer border-0 bg-transparent p-0 text-left`}>
        <Icon name="globe-simple" size={12}/>
        <span role={busy ? "status" : undefined}>{!busy ? t`Translate from ${name}` : percent === null ? t`Translating…` : t`Getting ${name} for this device · ${percent}%`}</span>
      </button>
      {failure && <p role="alert" className="mt-1 text-[12.5px] leading-[1.45] text-[#a2571f] dark:text-[#d9a468]">
        {failure.message}
        {failure.offerService && status?.service && <> <button type="button" onClick={(event) => { event.stopPropagation(); void run(source ?? null, ["service"]); }} className="font-semibold text-accent-ico"><Trans>Use {status.service.name}</Trans></button></>}
      </p>}
      {byItself && <div ref={line}/>}
    </div></>;
  }

  const from = result.source ?? source ?? "";
  const { by } = result;
  const words = (className: string) => <SpoilerBody text={result.text} links={result.links} lang={into} inset={inset} className={`whitespace-pre-line ${className}`}/>;
  const translation = <div role="group" aria-label={t`Translation`}>
    {instead && words(body.className.replace(/\b(?:post-html|whitespace-pre-line)/g, ""))}
    <div className={`${inset} ${instead ? "mt-[11px]" : "mt-[13px] border-t border-hair pt-[9px]"} ${LINE}`}>
      <Icon name="globe-simple" size={12}/>
      {/* The list lies unseen over the name: on its own it would be as wide as the longest language. */}
      <label className="relative flex min-w-0 cursor-pointer items-center gap-1.5">
        <span><Trans>From</Trans></span>
        <span aria-hidden="true" className="underline decoration-dotted underline-offset-2">{from ? languageName(from) : "?"}</span>
        <select value={from} disabled={busy} aria-label={t`The language of the post`} onClick={(event) => event.stopPropagation()} onChange={(event) => { setCorrected(event.target.value); void run(event.target.value); }} className="absolute inset-0 w-full cursor-pointer appearance-none opacity-0 text-[16px]">
          {!from && <option value=""/>}
          {postLanguages(from || null).map((language) => <option key={language.tag} value={language.tag}>{language.name}</option>)}
        </select>
      </label>
      <span aria-hidden="true">·</span>
      {by === "device" ? <span><Trans>On this device</Trans></span> : <a href={by.url} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()} className="normal-case underline decoration-dotted underline-offset-2">{by.name}</a>}
      <span aria-hidden="true">·</span>
      <button type="button" onClick={(event) => { event.stopPropagation(); latest.current += 1; setBusy(false); setShown(null); setCorrected(null); putAway.add(text); setAway(true); }} className={`${TAP} text-ink2`}>{instead ? t`Show original` : t`Hide`}</button>
    </div>
    {busy ? <p role="status" className={`${inset} mt-1 text-[12.5px] text-ink2`}><Trans>Translating…</Trans></p>
      : failure ? <p role="alert" className={`${inset} mt-1 text-[12.5px] leading-[1.45] text-[#a2571f] dark:text-[#d9a468]`}>{failure.message}</p>
        : !instead && words(body.className.replace(/\b(?:post-html|whitespace-pre-line|mt-\S+)/g, ""))}
  </div>;
  if (instead) return translation;
  return <>{original}{ready ? translation : <Reveal>{translation}</Reveal>}</>;
}
