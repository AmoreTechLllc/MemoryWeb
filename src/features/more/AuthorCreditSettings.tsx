import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import Icon from "../../components/ui/Icon";
import { MemoryApiRequestError } from "../../lib/api/client";
import { creatorTag, readAuthorCredit, saveAuthorCredit, siteOf, type AuthorCredit } from "../../lib/api/pageAuthors";

/** Settings > Author credit: the tag a site puts in its pages to name this account, and the sites allowed to. */
export default function AuthorCreditSettings({ section }: { section: (title: string, rows: ReactNode[]) => ReactNode }) {
  const [credit, setCredit] = useState<AuthorCredit | null>(null);
  const [unread, setUnread] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const stop = new AbortController();
    readAuthorCredit(stop.signal).then(setCredit, () => { if (!stop.signal.aborted) setUnread(true); });
    return () => stop.abort();
  }, [attempt]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  const save = async (domains: string[]) => {
    setBusy(true);
    setError(null);
    try {
      setCredit(await saveAuthorCredit(domains));
      return true;
    } catch (failure) {
      setError(failure instanceof MemoryApiRequestError && failure.status === 400 ? failure.message : t`That wasn't saved. Try again.`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!credit) return;
    const site = siteOf(typed);
    if (!site) return setError(t`Enter a site's address, such as example.com.`);
    if (credit.domains.includes(site)) return setError(t`${site} is already on the list.`);
    if (await save([...credit.domains, site])) setTyped("");
  };

  const copy = async (tag: string) => {
    try {
      await navigator.clipboard.writeText(tag);
      setCopied(true);
    } catch {
      setError(t`Copying was blocked. Select the tag and copy it by hand.`);
    }
  };

  if (!credit) {
    return unread
      ? <div className="px-5 py-8 text-[13px] text-ink2"><Trans>Your sites couldn't be read.</Trans> <button type="button" onClick={() => { setUnread(false); setAttempt((count) => count + 1); }} className="font-semibold text-accent"><Trans>Try again</Trans></button></div>
      : <p role="status" className="px-5 py-8 text-[13px] text-ink2"><Trans>Reading your sites…</Trans></p>;
  }
  const tag = creatorTag(credit.handle);
  return <>
    <p className="px-5 pb-1 pt-[15px] text-[12.5px] leading-[1.5] text-ink2"><Trans>When someone shares a page you made, the link can show your name, a follow button, and an Author tag on your replies. It takes both steps, so nobody can put your name on their page without you.</Trans></p>
    {section(t`1. Put this in the page's head`, [
      <div key="tag" className="px-5 py-3.5">
        <code className="block select-all break-all rounded-[10px] bg-chip px-3 py-2.5 font-mono text-[11.5px] leading-[1.5] text-ink">{tag}</code>
        <button type="button" onClick={() => void copy(tag)} className={`mt-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 font-mono text-[11px] font-semibold uppercase tracking-[0.041em] ${copied ? "bg-accent text-white" : "bg-ink text-bg"}`}>{copied && <Icon name="check" size={12} />}{copied ? t`Copied` : t`Copy tag`}</button>
      </div>,
    ])}
    {section(t`2. Sites that may credit you`, [
      ...credit.domains.map((site) => (
        <div key={site} className="flex items-center gap-3 border-t border-hair py-2 pl-5 pr-3 first:border-t-0">
          <Icon name="globe-simple" size={15} className="flex-none text-ink2" />
          <span className="min-w-0 flex-1 truncate text-[14.5px] font-medium">{site}</span>
          <button type="button" aria-label={t`Remove ${site}`} disabled={busy} onClick={() => void save(credit.domains.filter((one) => one !== site))} className="grid h-9 w-9 flex-none place-items-center rounded-full text-ink2 disabled:opacity-50"><Icon name="trash" size={16} /></button>
        </div>
      )),
      <form key="add" onSubmit={(event) => void add(event)} className="flex items-center gap-2.5 border-t border-hair px-5 py-3 first:border-t-0">
        <input value={typed} onChange={(event) => { setTyped(event.target.value); setError(null); }} aria-label={t`Site to add`} placeholder="example.com" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="h-10 min-w-0 flex-1 rounded-[10px] border border-rule bg-bg px-3 text-[16px] text-ink outline-none focus:border-accent" />
        <button type="submit" disabled={busy || !typed.trim()} className="h-10 flex-none rounded-full bg-ink px-4 text-[13px] font-semibold text-bg disabled:opacity-40"><Trans>Add</Trans></button>
      </form>,
    ])}
    {error && <p role="alert" className="px-5 pt-2.5 text-[12.5px] text-[#a2571f] dark:text-[#d9a468]">{error}</p>}
    <p className="px-5 pb-10 pt-3 text-[12px] leading-[1.5] text-ink2"><Trans>Each site covers its subdomains too. Up to 10 sites. Mastodon and other fediverse apps that support author credit use this list as well. Pages published through Standard.site credit your Bluesky account on their own.</Trans></p>
  </>;
}
