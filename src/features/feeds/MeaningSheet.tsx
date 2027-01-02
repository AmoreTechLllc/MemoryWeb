import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useId } from "react";
import { findMeanings } from "../../lib/api/ownFeeds";
import { besideWord, type FeedRules, type WordEntry } from "../../lib/feedRules";
import { useLoaded } from "../../lib/useKept";
import { Note } from "./FeedParts";
import Sheet, { SHEET_BUTTON } from "./Sheet";

/** Which of the things called so a word of the feed means: "Cloud" the character, or what is in the sky. */
export default function MeaningSheet({ entry, rules, onChoose, onClose }: { entry: WordEntry; rules: FeedRules; onChoose: (about: WordEntry["about"]) => void; onClose: () => void }) {
  const id = useId();
  const beside = besideWord(rules, entry);
  const { value, error, retry } = useLoaded(JSON.stringify([entry.value, beside]), (signal) => findMeanings(entry.value, beside, signal));
  // The chosen one stays in the list, also when it isn't found this time.
  const found = value ?? [];
  const chosen = entry.about;
  const meanings = chosen && !found.some((one) => one.id === chosen.id) ? [{ ...chosen, description: null }, ...found] : found;
  // Tapping the one that is chosen already is a choice too, which a radio button doesn't report as a change.
  const option = (key: string, title: string, detail: string | null, about: WordEntry["about"]) => (
    <label key={key} className="flex min-h-[60px] cursor-pointer items-center gap-3 border-t border-rule py-2">
      <input type="radio" name={id} checked={chosen?.id === about?.id} onChange={() => onChoose(about)} onClick={() => { if (chosen?.id === about?.id) onChoose(about); }} className="h-5 w-5 shrink-0 appearance-none rounded-full border-[1.5px] border-ink2 bg-surface outline-offset-2 checked:border-[6px] checked:border-ink focus-visible:outline-2 focus-visible:outline-accent"/>
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{title}</span>{detail && <span className="line-clamp-2 text-[13px] leading-[1.4] text-ink2">{detail}</span>}</span>
    </label>
  );
  return (
    <Sheet title={t`Which ${entry.value}?`} detail={t`Posts that aren’t clearly about it go to Left out.`} onClose={onClose} foot={<button type="button" onClick={onClose} className={SHEET_BUTTON}><Trans>Done</Trans></button>}>
      {error ? <Note onRetry={retry}>{error}</Note> : !value ? <p role="status" className="py-3 text-[15px] text-ink2"><Trans>Looking up what it can mean…</Trans></p> : !found.length && <p role="status" className="pb-3 text-[15px] leading-[1.45] text-ink2"><Trans>Nothing well known is called that, so every post with the word is in.</Trans></p>}
      {(value || chosen) && <fieldset>
        <legend className="sr-only">{t`What ${entry.value} means in this feed`}</legend>
        {meanings.map(({ id: item, name, description }) => option(item, name, description, { id: item, name }))}
        {option("any", t`Any post with the word`, t`Whatever it means there`, undefined)}
      </fieldset>}
    </Sheet>
  );
}
