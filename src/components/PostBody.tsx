import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { MemoryApiRequestError } from "../lib/api/client";
import { useTranslationStatus } from "../lib/api/translation";
import { languageName, postLanguages } from "../lib/i18n/postLanguage";
import { guessedBefore, guessLanguage, sameLanguage } from "../lib/translation/languages";
import { useTranslationChoice } from "../lib/translation/settings";
import { DeviceCannotError, PassedError, translate, translatedBefore, waysOf, type Translated } from "../lib/translation/translate";
import { spoilerRuns } from "../lib/moderationView";
import { htmlToLinkedText } from "../lib/textLinks";
import { SpoilerBody } from "./ContentLabels";
import Reveal from "./Reveal";
import Icon from "./ui/Icon";

type BodyProps = ComponentProps<typeof SpoilerBody>;

const LINE = "flex flex-wrap items-center gap-x-1.5 gap-y-1 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2";
const TAP = "min-h-6 cursor-pointer border-0 bg-transparent p-0 font-mono text-[11px] uppercase tracking-[0.054em]";
/** Longer posts are not translated by themselves. */
const SHORT = 140;
/** How far ahead short posts are translated, so that they are ready when they come on screen. */
const AHEAD = "200% 0px 600% 0px";
/** Translations put away with Hide, which don't come back by themselves. */
const putAway = new Set<string>();

/**
 * A post's words, with a translation under them for who doesn't read its language. `translatable` is for posts from the
 * networks; `brief` says that no warning comes with the words, so a short one may be translated by itself.
 */
export default function PostBody({ translatable, brief = false, ...body }: BodyProps & { translatable: boolean; brief?: boolean }) {
  return <>
    <SpoilerBody {...body}/>
    {translatable && <Translation {...body} brief={brief}/>}
  </>;
}

/**
 * The translation of a text that stands above it. `lang` is what its author said; with `unsure` that is the language of
 * something else, such as the post a picture is in, and only counts when the text itself doesn't tell.
 */
export function Translation(props: BodyProps & { brief?: boolean; unsure?: boolean }) {
  // Emoji and numbers need no translation.
  return !/\p{L}/u.test(props.text) ? null : <TextTranslation key={props.text} {...props}/>;
}

function TextTranslation({ brief = false, unsure = false, ...body }: BodyProps & { brief?: boolean; unsure?: boolean }) {
  const { text, html, inset = "mx-5" } = body;
  const links = useMemo(() => body.links ?? (html ? htmlToLinkedText(html).links : undefined), [body.links, html]);
  const choice = useTranslationChoice();
  const status = useTranslationStatus(choice.on);
  const ways = waysOf(choice.using, status);
  const able = choice.on && ways.length > 0;

  const [guessed, setGuessed] = useState<string | null>(() => guessedBefore(text));
  const [asked, setAsked] = useState(guessed !== null);
  const guess = able && (unsure || !body.lang);
  useEffect(() => {
    if (!guess) return;
    let here = true;
    void guessLanguage(text).then((language) => { if (here) { setGuessed(language); setAsked(true); } });
    return () => { here = false; };
  }, [guess, text]);
  const lang = unsure ? guessed ?? (asked ? body.lang : null) : body.lang ?? guessed;

  /** The language the reader says it is, when the author or the guess was wrong. */
  const [corrected, setCorrected] = useState<string | null>(null);
  const [shown, setShown] = useState<Translated | null>(null);
  const [away, setAway] = useState(() => putAway.has(text));
  const [quiet, setQuiet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [failure, setFailure] = useState<{ message: string; offerService: boolean } | null>(null);
  const latest = useRef(0);

  const source = corrected ?? lang ?? null;
  const into = choice.into;
  const foreign = source !== null && !sameLanguage(source, into) && !choice.reading.some((each) => sameLanguage(each, source));
  const auto = able && foreign && choice.auto && brief && !away && text.length <= SHORT && !spoilerRuns(text);
  const before = auto && !shown ? translatedBefore({ text, links, source, target: into, ways }) : null;
  const result = shown && sameLanguage(shown.target, into) ? shown : before;
  /** There from the first moment, so nothing has to make room for it. */
  const [ready] = useState(result !== null);

  const run = async (from: string | null, using = ways) => {
    const mine = ++latest.current;
    putAway.delete(text);
    setAway(false);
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
  const byItself = auto && !result && !quiet && !busy;
  const wayList = ways.join();
  useEffect(() => {
    const element = line.current;
    if (!byItself || !element) return;
    let here = true;
    let near = false;
    let under = false;
    const start = () => {
      if (under) return;
      under = true;
      translate({ text, links, source, target: into, ways: wayList.split(",") as typeof ways, tapped: false, wanted: () => here && near }).then(
        (made) => { if (here) setShown(made); },
        (error) => {
          under = false;
          if (!here) return;
          // Nobody asked, so a failure stays quiet: Translate is there to tap.
          if (!(error instanceof PassedError)) setQuiet(true);
          else if (near) start();
        },
      );
    };
    const watch = new IntersectionObserver((entries) => {
      near = entries.at(-1)!.isIntersecting;
      if (near) start();
    }, { root: element.closest(".page-content"), rootMargin: AHEAD });
    watch.observe(element);
    return () => { here = false; watch.disconnect(); };
  }, [byItself, text, links, source, into, wayList]);

  if (!result && !(able && foreign)) return null;

  // On its way by itself: nothing shows until it is there.
  if (byItself) return <div ref={line}/>;

  const name = source ? languageName(source) : "";
  if (!result) {
    const percent = progress !== null && progress < 1 ? Math.round(progress * 100) : null;
    return <div className={`${inset} mt-[11px]`}>
      <button type="button" disabled={busy} onClick={(event) => { event.stopPropagation(); void run(source ?? null); }} className={`${LINE} min-h-6 cursor-pointer border-0 bg-transparent p-0 text-left`}>
        <Icon name="globe-simple" size={12}/>
        <span role={busy ? "status" : undefined}>{!busy ? t`Translate from ${name}` : percent === null ? t`Translating…` : t`Getting ${name} for this device · ${percent}%`}</span>
      </button>
      {failure && <p role="alert" className="mt-1 text-[12.5px] leading-[1.45] text-[#a2571f] dark:text-[#d9a468]">
        {failure.message}
        {failure.offerService && status?.service && <> <button type="button" onClick={(event) => { event.stopPropagation(); void run(source ?? null, ["service"]); }} className="font-semibold text-accent-ico"><Trans>Use {status.service.name}</Trans></button></>}
      </p>}
    </div>;
  }

  const from = result.source ?? source ?? "";
  const { by } = result;
  const translation = <div role="group" aria-label={t`Translation`}>
    <div className={`${inset} mt-[13px] border-t border-hair pt-[9px] ${LINE}`}>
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
      <button type="button" onClick={(event) => { event.stopPropagation(); latest.current += 1; setBusy(false); setShown(null); setCorrected(null); putAway.add(text); setAway(true); }} className={`${TAP} text-ink2`}><Trans>Hide</Trans></button>
    </div>
    {busy ? <p role="status" className={`${inset} mt-1 text-[12.5px] text-ink2`}><Trans>Translating…</Trans></p>
      : failure ? <p role="alert" className={`${inset} mt-1 text-[12.5px] leading-[1.45] text-[#a2571f] dark:text-[#d9a468]`}>{failure.message}</p>
        : <SpoilerBody text={result.text} links={result.links} lang={into} inset={inset} className={`whitespace-pre-line ${body.className.replace(/\b(?:post-html|whitespace-pre-line|mt-\S+)/g, "")}`}/>}
  </div>;
  return ready ? translation : <Reveal>{translation}</Reveal>;
}
