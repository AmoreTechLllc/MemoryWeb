import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { toast } from "../lib/toast";
import { follow, takeBack, useChangedElsewhere } from "../lib/switchAccount";
import ChoiceDialog from "./ui/ChoiceDialog";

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
    <ChoiceDialog
      title={<Trans>You changed accounts</Trans>}
      text={<Trans>Paper is open as {name} in another tab. Anything unfinished here belongs to the account before it.</Trans>}
      choices={[
        { label: <Trans>Continue as {name}</Trans>, onPick: follow, look: "main" },
        { label: <Trans>Go back to the account before</Trans>, onPick: back },
      ]}
    />
  );
}
