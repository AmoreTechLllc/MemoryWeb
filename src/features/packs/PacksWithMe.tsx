import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import Icon from "../../components/ui/Icon";
import { cssImage } from "../../lib/cssImage";
import { answerPackRequest, fetchPackApproval, fetchPacksWithMe, setPackApproval, viewStarterPack, type OwnStarterPack, type PackOfMine } from "../../lib/api/starterPacks";

/** Packs from elsewhere whose name is read from their own server; each one opened counts against a limit. */
const NAMES_READ = 8;
const HEADING = "mt-5 px-5 pb-2 font-mono text-[11px] uppercase tracking-[0.054em] text-ink2";

const hostOf = (uri: string) => { try { return new URL(uri).hostname; } catch { return uri; } };

/** Packs of others the account is asked to be in, or is in, and whether it wants to be asked. */
export default function PacksWithMe({ onOpen, own }: { onOpen: (uri: string) => void; /** The account is in its own packs too; those have their own list. */ own: OwnStarterPack[] | null }) {
  const [all, setPacks] = useState<PackOfMine[]>([]);
  const [ask, setAsk] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [savingAsk, setSavingAsk] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let live = true;
    // Without them the page still lists packs to follow.
    fetchPackApproval().then((manual) => { if (live) setAsk(manual); }).catch(() => undefined);
    fetchPacksWithMe().then((mine) => {
      if (!live) return;
      setPacks(mine);
      for (const { uri } of mine.filter((pack) => !pack.name).slice(0, NAMES_READ)) {
        viewStarterPack(uri)
          .then(({ name, avatar }) => { if (live) setPacks((now) => now.map((pack) => (pack.uri === uri ? { ...pack, name, avatar } : pack))); })
          .catch(() => undefined);
      }
    }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  const answer = async (uri: string, choice: "accept" | "decline") => {
    // Each pack on its own: a second answer doesn't free the first one's buttons while it is on its way.
    setBusy((now) => new Set(now).add(uri));
    setProblem("");
    try {
      await answerPackRequest(uri, choice);
      setPacks((now) => now.flatMap((pack) => (pack.uri !== uri ? [pack] : choice === "accept" ? [{ ...pack, state: "accepted" }] : [])));
    } catch {
      setProblem(t`Your answer didn’t go through. Try again.`);
    } finally {
      setBusy((now) => new Set([...now].filter((other) => other !== uri)));
    }
  };
  const flip = async () => {
    const before = ask;
    // One change at a time: two on their way could arrive in the other order.
    setSavingAsk(true);
    setAsk(!before);
    setProblem("");
    try {
      await setPackApproval(!before);
    } catch {
      setAsk(before);
      setProblem(t`That didn’t save. Try again.`);
    } finally {
      setSavingAsk(false);
    }
  };

  const row = (pack: PackOfMine) => (
    <button type="button" onClick={() => onOpen(pack.uri)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
      {pack.avatar
        ? <span className="h-10 w-10 flex-none rounded-[11px] border border-rule bg-cover bg-center" style={{ backgroundImage: cssImage(pack.avatar) }} />
        : <span className="grid h-10 w-10 flex-none place-items-center rounded-[11px] border border-rule bg-chip text-ink2"><Icon name="users-three" size={18} /></span>}
      <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{pack.name ?? t`Starter pack`}</span><span className="block truncate text-[12px] text-ink2">{hostOf(pack.uri)}</span></span>
    </button>
  );
  const packs = all.filter(({ uri, state }) => state === "pending" || (own !== null && !own.some((pack) => pack.uri === uri)));
  const asked = packs.filter(({ state }) => state === "pending");
  const inside = packs.filter(({ state }) => state === "accepted");
  return (
    <>
      {asked.length > 0 && <>
        <h2 className={HEADING}><Trans>You’re asked to join</Trans></h2>
        {asked.map((pack) => (
          <div key={pack.uri} className="border-b border-rule px-5 py-3">
            <div className="flex">{row(pack)}</div>
            <div className="mt-2.5 flex gap-2">
              <button type="button" disabled={busy.has(pack.uri)} onClick={() => void answer(pack.uri, "accept")} className="min-h-10 flex-1 rounded-full bg-accent text-[13px] font-semibold text-white disabled:opacity-60"><Trans>Join</Trans></button>
              <button type="button" disabled={busy.has(pack.uri)} onClick={() => void answer(pack.uri, "decline")} className="min-h-10 flex-1 rounded-full border border-rule text-[13px] font-semibold disabled:opacity-60"><Trans>No thanks</Trans></button>
            </div>
          </div>
        ))}
      </>}
      {inside.length > 0 && <>
        <h2 className={HEADING}><Trans>Packs you’re in</Trans></h2>
        {inside.map((pack) => <div key={pack.uri} className="flex border-b border-rule px-5 py-3">{row(pack)}</div>)}
      </>}
      {problem && <p role="alert" className="px-5 pt-3 text-[12.5px] text-danger">{problem}</p>}
      {ask !== null && (
        <div className="mt-5 flex items-center gap-3 border-y border-rule bg-surface px-5 py-3.5">
          <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium"><Trans>Ask me before adding me to a pack</Trans></span><span className="mt-0.5 block text-[12px] leading-[1.45] text-ink2"><Trans>On Bluesky anyone can add you without asking. You can leave a pack there after you open it.</Trans></span></span>
          <button type="button" role="switch" aria-checked={ask} disabled={savingAsk} aria-label={t`Ask me before adding me to a pack`} onClick={() => void flip()} className={`flex h-[26px] w-11 shrink-0 items-center rounded-full p-[3px] transition-colors ${ask ? "justify-end bg-accent" : "justify-start bg-rule"}`}><span className="h-5 w-5 rounded-full bg-white shadow-sm" /></button>
        </div>
      )}
    </>
  );
}
