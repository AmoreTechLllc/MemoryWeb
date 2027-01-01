import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { toast } from "../lib/toast";
import { follow, takeBack, useChangedElsewhere } from "../lib/switchAccount";

/**
 * Another tab changed to another account. What is open here was written as the one before, so nothing more is sent from
 * this tab until the person says which account it should be.
 */
export default function AccountChangedNotice() {
  const now = useChangedElsewhere();
  if (!now) return null;
  const name = now.name;
  const back = () => void takeBack().then((done) => { if (!done) toast(t`That account is signed out here.`); }, () => toast(t`Paper couldn’t change accounts. This device may be out of space.`));
  return (
    <div className="fixed inset-0 z-[12500] flex items-center justify-center bg-black/45 px-[34px]" role="presentation">
      <section role="alertdialog" aria-modal="true" aria-labelledby="account-changed-title" aria-describedby="account-changed-text" className="w-full max-w-[300px] rounded-[24px] border border-rule bg-surface p-3 shadow-2xl">
        <div className="px-2 py-2 text-center">
          <h2 id="account-changed-title" className="font-serif text-[19px] font-semibold"><Trans>You changed accounts</Trans></h2>
          <p id="account-changed-text" className="mt-1 text-[12px] leading-relaxed text-ink2"><Trans>Paper is open as {name} in another tab. Anything unfinished here belongs to the account before it.</Trans></p>
        </div>
        <div className="flex flex-col items-center gap-1.5 rounded-[18px] bg-tint p-2">
          <button type="button" onClick={follow} className="min-h-11 w-full rounded-full bg-accent px-4 text-[14px] font-semibold text-white"><Trans>Continue as {name}</Trans></button>
          <button type="button" onClick={back} className="min-h-11 w-full rounded-full px-4 text-[14px] font-medium text-accent"><Trans>Go back to the account before</Trans></button>
        </div>
      </section>
    </div>
  );
}
