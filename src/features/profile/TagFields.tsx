import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import Icon from "../../components/ui/Icon";
import { MAX_FEATURED_TAGS } from "../../lib/api/featured";
import { asTag } from "../../lib/hashtags";

/** The hashtags your profile shows while you edit it, in the order they appear; `suggested` are ones your posts use. */
export default function TagFields({ tags, suggested, onChange, disabled }: { tags: string[]; suggested: string[]; onChange: (tags: string[]) => void; disabled: boolean }) {
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState("");
  const has = (tag: string) => tags.some((other) => other.toLocaleLowerCase() === tag.toLocaleLowerCase());
  const add = (raw: string) => {
    const name = raw.trim().replace(/^[#＃]/, "");
    if (!name) return;
    if (/\s/.test(name) || asTag(name) !== name.toLocaleLowerCase()) setProblem(t`A hashtag is a single word, with letters and numbers.`);
    else {
      setProblem("");
      setDraft("");
      if (!has(name)) onChange([...tags, name]);
    }
  };
  const moveUp = (index: number) => {
    const next = [...tags];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    onChange(next);
  };
  const full = tags.length >= MAX_FEATURED_TAGS;
  const ideas = full ? [] : suggested.filter((tag) => !has(tag)).slice(0, 6);
  return (
    <fieldset disabled={disabled} className="mt-5">
      <legend className="text-xs font-semibold"><Trans>Featured hashtags</Trans></legend>
      {tags.map((tag, index) => (
        <div key={tag.toLocaleLowerCase()} className="mt-2 flex items-center gap-1.5">
          <span className="min-w-0 flex-1 truncate rounded-xl bg-chip px-3 py-2.5 text-sm font-semibold">#{tag}</span>
          <button type="button" aria-label={t`Move #${tag} up`} disabled={index === 0} onClick={() => moveUp(index)} className="grid h-10 w-10 flex-none place-items-center rounded-full bg-chip text-ink disabled:opacity-40"><Icon name="arrow-up" size={15} /></button>
          <button type="button" aria-label={t`Remove #${tag}`} onClick={() => onChange(tags.filter((_, at) => at !== index))} className="grid h-10 w-10 flex-none place-items-center rounded-full bg-chip text-ink"><Icon name="trash" size={15} /></button>
        </div>
      ))}
      {!full && (
        <div className="mt-2 flex items-center gap-1.5">
          <input aria-label={t`Add a hashtag`} placeholder={t`Add a hashtag`} autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={65} value={draft} onChange={(event) => { setDraft(event.target.value); setProblem(""); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(draft); } }} className="h-10 min-w-0 flex-1 rounded-xl border border-rule bg-bg px-3 text-sm outline-none" />
          <button type="button" aria-label={t`Add hashtag`} disabled={!draft.trim()} onClick={() => add(draft)} className="grid h-10 w-10 flex-none place-items-center rounded-full bg-chip text-ink disabled:opacity-40"><Icon name="plus" size={15} /></button>
        </div>
      )}
      {problem && <p role="alert" className="mt-1.5 text-[12px] text-[#c8412a]">{problem}</p>}
      {ideas.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <span className="text-[12px] text-ink2"><Trans>From your posts:</Trans></span>
          {ideas.map((tag) => <button key={tag} type="button" aria-label={t`Add #${tag}`} onClick={() => add(tag)} className="min-h-9 max-w-full truncate rounded-full border border-rule px-3 text-[12.5px] font-semibold text-ink">#{tag}</button>)}
        </div>
      )}
      <p className="mt-2 text-[12px] leading-[1.45] text-ink2"><Trans>Shown on your profile, up to {MAX_FEATURED_TAGS}. People can tap one to see your posts with it.</Trans></p>
    </fieldset>
  );
}
