import { useState } from "react";
import { Trans } from "@lingui/react/macro";
import { changeLanguage, podKeptItsLanguage } from "../../lib/i18n/accountLanguage";
import { currentLanguage, LANGUAGES, type Language } from "../../lib/i18n/language";

/** Settings: the language Paper and the account's Pod speak. */
export function LanguageRow() {
  const [busy, setBusy] = useState(false);
  const change = async (language: Language) => {
    setBusy(true);
    await changeLanguage(language);
    setBusy(false);
  };
  return (
    <div className="border-t border-hair px-5 py-3.5">
      <label className="flex items-center gap-4">
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-medium"><Trans>Language</Trans></span>
          <span className="mt-0.75 block text-[11.5px] leading-[1.45] text-ink2"><Trans>For Paper’s text, dates and numbers, and for your Pod’s pages and emails. Posts stay in the language they were written in.</Trans></span>
        </span>
        <select value={currentLanguage()} disabled={busy} onChange={(event) => void change(event.target.value as Language)} className="h-10 shrink-0 rounded-xl border border-rule bg-bg px-3 text-[13px] text-ink disabled:opacity-50">
          {LANGUAGES.map(({ code, name }) => <option key={code} value={code} lang={code}>{name}</option>)}
        </select>
      </label>
      {podKeptItsLanguage() && <p role="status" className="mt-2 text-[12px] text-ink2"><Trans>Your Pod didn’t take this language, so its pages and emails stay in the one before.</Trans></p>}
    </div>
  );
}
