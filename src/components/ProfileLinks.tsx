import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { createPortal } from "react-dom";
import { linkHost, linkIcon, useCheckedLinks, type CheckedLink, type ProfileFact, type ProfileLink } from "../lib/api/profileLinks";
import { getPlatform } from "../lib/platform";
import { lookData } from "../lib/quickLook";
import { isHttpUrl } from "../lib/sanitizeHtml";
import Icon from "./ui/Icon";
import PostText from "./PostText";
import { formatLocale } from "../lib/i18n/format";

const day = (iso: string) => new Date(iso).toLocaleDateString(formatLocale(), { day: "numeric", month: "short", year: "numeric" });

function noteOf(check: CheckedLink | undefined): string {
  if (!check) return t`Not checked yet`;
  if (check.by === "handle") return t`Site of their Bluesky handle · ${day(check.checkedAt)}`;
  return check.verified ? t`Back-link found · ${day(check.checkedAt)}` : t`No rel="me" link back yet`;
}

function LinkVerification({ links, checked, onClose }: { links: ProfileLink[]; checked: Map<string, CheckedLink>; onClose: () => void }) {
  const ios = getPlatform() === "ios";
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-end bg-black/45" onClick={onClose}>
      <section role="dialog" aria-modal="true" aria-label={t`Link verification`} onClick={(event) => event.stopPropagation()} className={`mx-auto max-h-[80dvh] w-full max-w-[480px] overflow-y-auto bg-surface pb-[max(20px,env(safe-area-inset-bottom))] pt-4 text-ink ${ios ? "rounded-t-[30px]" : "rounded-t-[28px]"}`}>
        <div className="flex items-center justify-between px-5">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.045em] text-ink2"><Trans>Link verification</Trans></h2>
          <button type="button" aria-label={t`Close`} onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-chip"><Icon name="x" size={16} /></button>
        </div>
        <p className="px-5 text-[15px] font-semibold tracking-[-0.01em]"><Trans>Links with a check belong to the account</Trans></p>
        <p className="px-5 pb-3.5 pt-1.5 text-[12.5px] leading-[1.5] text-ink2"><Trans>Paper read each page. A checked one links back to this profile with rel=&quot;me&quot;, or is the site their Bluesky handle is made of. It says nothing about who runs the account.</Trans></p>
        <h3 className="border-t border-hair px-5 pb-1 pt-3 font-mono text-[11px] uppercase tracking-[0.045em] text-ink2"><Trans>Links on this profile</Trans></h3>
        {links.map((link) => {
          const check = checked.get(link.url);
          return (
            <div key={link.url} className="flex items-center gap-[11px] px-5 py-2.5">
              <span className={`grid h-[26px] w-[26px] flex-none place-items-center rounded-full ${check?.verified ? "bg-follow text-surface" : "border border-rule text-ink2"}`}><Icon name={check?.verified ? "check" : "hourglass"} size={13} /></span>
              <span className="min-w-0 flex-1">
                <span className={`block break-all text-[13.5px] font-semibold ${check?.verified ? "text-ink" : "text-ink2"}`}>{link.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</span>
                <span className="mt-[3px] block font-mono text-[11px] tracking-[0.023em] text-ink2">{noteOf(check)}</span>
              </span>
            </div>
          );
        })}
      </section>
    </div>,
    document.body,
  );
}

function LinkChip({ link, check, onExplain }: { link: ProfileLink; check: CheckedLink | undefined; onExplain: () => void }) {
  const [broken, setBroken] = useState(false);
  const icon = broken ? null : linkIcon(link);
  const verified = check?.verified === true;
  return (
    <span className={`flex h-9 max-w-full items-center rounded-full text-[14.5px] font-semibold ${link.support ? "bg-follow text-surface" : "bg-chip text-ink"}`}>
      <a href={link.url} title={link.url} data-look={lookData({ kind: "link", url: link.url })} target="_blank" rel="me noopener noreferrer nofollow ugc" aria-label={`${link.title}, ${linkHost(link.url)}`} className={`flex h-full min-w-0 items-center gap-[7px] rounded-full pl-2 text-inherit no-underline ${verified ? "pr-[7px]" : "pr-[13px]"}`}>
        <span className="grid h-5 w-5 flex-none place-items-center overflow-hidden rounded-[5px] bg-[#fffefb] text-[#5a564e]">
          {icon ? <img src={icon} alt="" referrerPolicy="no-referrer" className="h-3.5 w-3.5 object-contain" onError={() => setBroken(true)} /> : <Icon name={link.support ? "hand-heart" : "link"} size={12} />}
        </span>
        <span className="truncate">{link.title}</span>
        {!verified && <Icon name="arrow-up-right" size={12} className={`flex-none ${link.support ? "" : "text-ink2"}`} />}
      </a>
      {verified && (
        <button type="button" aria-label={t`${link.title}: link verified`} aria-haspopup="dialog" onClick={onExplain} className="-ml-1 grid h-full flex-none place-items-center pl-1 pr-3">
          <span className={`grid h-[15px] w-[15px] place-items-center rounded-full ${link.support ? "bg-surface text-follow" : "bg-follow text-surface"}`}><Icon name="check" size={10} /></span>
        </button>
      )}
    </span>
  );
}

/** A profile's links, other fields and joining date, below the bio (design: Profile Links 1i, Paper v3). */
export default function ProfileLinks({ accountId, links: given, facts, joinedAt }: { accountId: string | null; links: ProfileLink[]; facts: ProfileFact[]; joinedAt: string | null }) {
  // Whatever a profile says, only web addresses become links.
  const links = given.filter(({ url }) => isHttpUrl(url));
  const checked = useCheckedLinks(accountId, links);
  const [explaining, setExplaining] = useState(false);
  return (
    <>
      {links.length > 0 && (
        <ul aria-label={t`Links`} className="mt-3.5 flex flex-wrap gap-2">
          {links.map((link, index) => <li key={`${link.url}|${index}`} className="max-w-full"><LinkChip link={link} check={checked.get(link.url)} onExplain={() => setExplaining(true)} /></li>)}
        </ul>
      )}
      {facts.length > 0 && (
        <dl className="mt-3.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
          {facts.map((fact, index) => (
            <div key={index} className="contents">
              <dt className="max-w-[140px] break-words pt-[3px] font-mono text-[11px] uppercase tracking-[0.041em] text-ink2">{fact.label}</dt>
              <dd className="min-w-0 break-words text-[13.5px] font-semibold text-ink"><PostText text={fact.value} /></dd>
            </div>
          ))}
        </dl>
      )}
      {joinedAt && <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.041em] text-ink2"><Trans>Joined {new Date(joinedAt).toLocaleDateString(formatLocale(), { month: "long", year: "numeric" })}</Trans></p>}
      {explaining && <LinkVerification links={links} checked={checked} onClose={() => setExplaining(false)} />}
    </>
  );
}
