import { t } from "@lingui/core/macro";
import { useEffect, useRef, useState } from "react";
import { useTranslationStatus } from "../lib/api/translation";
import { languageName } from "../lib/i18n/postLanguage";
import { guessedBefore, guessLanguage, saidLanguage, sameLanguage } from "../lib/translation/languages";
import { whenNear } from "../lib/translation/near";
import { byItself, useTranslationChoice } from "../lib/translation/settings";
import { PassedError, saysMore, translate, translatedBefore, waysOf, type Translated } from "../lib/translation/translate";
import { spoilerRuns } from "../lib/moderationView";
import type { TextLink } from "../lib/textLinks";
import PostText from "./PostText";
import Icon from "./ui/Icon";

/** A name or a description, not a page of text. */
const LONGEST = 500;

/**
 * A name or line that can't carry a Translate button, such as one inside a row that opens something. With translation by
 * itself on, the translation takes its place and a globe says so; the original is where the row leads. `hint` is a longer
 * text by the same author, to tell the language of a few words by.
 */
export default function InYourLanguage({ text, hint, lang, links }: { text: string; hint?: string | null; /** What its author said. */ lang?: string; links?: TextLink[] }) {
  return <Line key={text} text={text} hint={hint ?? null} lang={lang ?? null} links={links}/>;
}

function Line({ text, hint, lang, links }: { text: string; hint: string | null; lang: string | null; links?: TextLink[] }) {
  const choice = useTranslationChoice();
  const status = useTranslationStatus(choice.on);
  const ways = waysOf(choice.using, status);
  const able = choice.on && byItself(choice.auto, status) && ways.length > 0 && text.length <= LONGEST && /\p{L}/u.test(text) && !spoilerRuns(text);
  const [source, setSource] = useState<string | null>(() => saidLanguage(lang, text) ?? guessedBefore(text) ?? (hint ? guessedBefore(hint) : null));
  const [shown, setShown] = useState<Translated | null>(null);
  const line = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!able || source) return;
    let here = true;
    void guessLanguage(text).then((own) => own ?? (hint ? guessLanguage(hint) : null)).then((found) => { if (here) setSource(found); });
    return () => { here = false; };
  }, [able, source, text, hint]);

  const into = choice.into;
  const foreign = source !== null && !sameLanguage(source, into) && !choice.reading.some((each) => sameLanguage(each, source));
  const wayList = ways.join();
  const before = able && foreign ? translatedBefore({ text, links, source, target: into, ways }) : null;
  const result = able && foreign ? (shown && sameLanguage(shown.target, into) ? shown : before) : null;
  const wanted = able && foreign && !result;

  useEffect(() => {
    if (!wanted || !line.current) return;
    return whenNear(line.current, (near) => translate({ text, links, source, target: into, ways: wayList.split(",") as typeof ways, tapped: false, wanted: near }).then(
      (made) => { setShown(made); return true; },
      // Nobody asked, so a failure stays quiet and the original stays.
      (error) => !(error instanceof PassedError),
    ));
  }, [wanted, text, links, source, into, wayList]);

  if (!result || !saysMore(result, text)) return <span ref={line} lang={source ?? undefined}>{links ? <PostText text={text} links={links}/> : text}</span>;
  const from = languageName(result.source ?? source!);
  return <span lang={into}>{links ? <PostText text={result.text} links={result.links}/> : result.text}{"\u00a0"}<span role="img" aria-label={t`Translated from ${from}`} title={t`Translated from ${from}`} className="inline-block align-[-0.05em] text-ink2"><Icon name="globe-simple" size={12}/></span></span>;
}
