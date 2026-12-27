import { plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { MemoryApiRequestError } from "../../lib/api/client";
import { readApiSession } from "../../lib/api/session";
import { wipe } from "../../lib/e2ee/bytes";
import { chatFor, type ChatState } from "../../lib/e2ee/client";
import { refreshChat } from "../../lib/e2ee/conversations";
import {
  addRecoveryPasskey,
  isValidPhrase,
  makeRecoveryPhrase,
  passkeysAvailable,
  phraseFile,
  recoverWithPasskey,
  recoverWithPhrase,
  recoveryMethods,
} from "../../lib/e2ee/recovery";

/**
 * Settings > Chat encryption: turning encrypted Chat on for the account (its first device), unlocking it on another
 * device, and the ways back in: a recovery passkey and the downloadable 24-word phrase. Nothing here leaves the
 * device unencrypted; the Pod only ever gets sealed copies.
 */

type Methods = { passkeys: number; phrase: boolean };
type View = ChatState | { state: "loading" } | { state: "access" };

function message(error: unknown): string {
  if (error instanceof MemoryApiRequestError && error.code === "CHAT_ACCESS_REQUIRED") {
    return t`Memory needs your Pod's Chat permission. Open your Pod's Settings, go to Apps, and allow Chat for Memory.`;
  }
  const code = String((error as Error)?.message ?? "");
  if (code === "WRONG_RECOVERY_KEY") return t`That key belongs to another setup of this account, so it can't unlock these chats.`;
  if (code === "ALREADY_SET_UP") return t`Another device already turned on encrypted Chat for this account. Unlock this one instead.`;
  if (code === "INVALID_PHRASE") return t`That isn't a recovery phrase. Check that all 24 words are there, in order.`;
  if (error instanceof Error && /open/i.test(error.name)) return t`That phrase or passkey doesn't open these chats.`;
  return error instanceof Error && error.message ? error.message : t`Something went wrong. Try again.`;
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export default function ChatEncryptionSettings({ section }: { section: (title: string, rows: ReactNode[]) => ReactNode }) {
  const session = readApiSession();
  const actor = session?.user.webId ?? null;
  const handle = session?.user.atprotoHandle ?? session?.user.name ?? t`Paper account`;
  const [view, setView] = useState<View>({ state: "loading" });
  const [methods, setMethods] = useState<Methods | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [phraseInput, setPhraseInput] = useState("");

  const refresh = useCallback(async () => {
    if (!actor) return setView({ state: "signed-out" });
    try {
      const state = await chatFor(actor).status();
      setView(state);
      if (state.state === "ready") {
        const m = await recoveryMethods();
        setMethods({ passkeys: m.passkeys, phrase: m.phrase });
      }
    } catch (e) {
      if (e instanceof MemoryApiRequestError && e.code === "CHAT_ACCESS_REQUIRED") setView({ state: "access" });
      else setView({ state: "error", code: message(e) });
    }
  }, [actor]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const act = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await task();
      await refresh();
      refreshChat();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const withRecoveryKey = async (task: (rk: Uint8Array) => Promise<void>) => {
    const rk = await chatFor(actor!).recoveryKey();
    try {
      await task(rk);
    } finally {
      wipe(rk);
    }
  };

  const savePhrase = (rk: Uint8Array) =>
    makeRecoveryPhrase(rk).then(phrase => {
      download(phraseFile(phrase, handle), "paper-chat-recovery-phrase.txt");
      setNote(t`Your recovery phrase was downloaded. Keep the file somewhere safe and private, such as your password manager.`);
    });

  const addPasskey = (rk: Uint8Array) =>
    addRecoveryPasskey(rk, { actor: actor!, handle }).then(result => {
      if (result.ok) setNote(t`Your recovery passkey is saved. Signing in on another device with it unlocks your chats.`);
      else if (result.reason === "no_prf") setNote(t`Your password manager made the passkey but can't unlock chats with it. Use the recovery phrase instead.`);
      else if (result.reason === "unavailable") setNote(t`This browser can't make passkeys. Use the recovery phrase instead.`);
    });

  const button = (label: string, onClick: () => void, primary = false, disabled = false) => (
    <button
      key={label}
      type="button"
      disabled={busy || disabled}
      onClick={onClick}
      className={`min-h-[36px] rounded-full border px-4 text-[12.5px] font-semibold disabled:opacity-50 ${primary ? "border-accent bg-accent text-white" : "border-rule bg-transparent text-ink"}`}
    >
      {label}
    </button>
  );
  const textRow = (key: string, title: string, hint: string, actions?: ReactNode) => (
    <div key={key} className="border-t border-hair px-5 py-3.5">
      <div className="text-[14.5px] font-medium">{title}</div>
      <div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2">{hint}</div>
      {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
  const feedback = (error || note) && (
    <p role={error ? "alert" : "status"} className={`px-5 pt-3 text-[12px] leading-[1.5] ${error ? "text-danger" : "text-ink2"}`}>
      {error ?? note}
    </p>
  );

  if (view.state === "signed-out") return section(t`Chat encryption`, [textRow("signed-out", t`Sign in to use encrypted Chat`, t`Encrypted Chat keeps its keys on your devices, so it needs your account.`)]);
  if (view.state === "loading") return section(t`Chat encryption`, [textRow("loading", t`Checking this device`, t`One moment.`)]);
  if (view.state === "access")
    return section(t`Chat encryption`, [
      textRow("access", t`Allow Chat for Memory on your Pod`, t`Open your Pod's Settings, go to Apps, and turn on Chat for Memory. Memory only passes encrypted messages along and never sees what they say.`, button(t`Check again`, () => void act(async () => {}))),
    ]);
  if (view.state === "error") return section(t`Chat encryption`, [textRow("error", t`Chat encryption isn't available right now`, view.code, button(t`Try again`, () => void act(async () => {})))]);

  if (view.state === "new")
    return (
      <>
        {section(t`Chat encryption`, [
          textRow(
            "new",
            t`Turn on encrypted Chat`,
            t`Your messages are encrypted on this device and only the people in each conversation can read them. Your Pod and its host store them but can't read them. After this you'll save a way to get back in, in case you lose this device.`,
            button(t`Turn on`, () => void act(async () => {
              const rk = await chatFor(actor!).setUp();
              wipe(rk);
            }), true),
          ),
        ])}
        {feedback}
      </>
    );

  if (view.state === "locked") {
    const m = view.methods;
    return (
      <>
        {section(t`Unlock your chats`, [
          textRow(
            "locked",
            t`Encrypted Chat is on for this account`,
            t`This device doesn't have your chat key yet. Unlock it with your recovery passkey or your recovery phrase.`,
            m.passkeys > 0 && passkeysAvailable()
              ? button(t`Use my passkey`, () => void act(async () => {
                  const rk = await recoverWithPasskey();
                  if (!rk) throw new Error(t`That passkey couldn't unlock your chats. Try your recovery phrase.`);
                  try {
                    await chatFor(actor!).unlock(rk);
                  } finally {
                    wipe(rk);
                  }
                }), true)
              : undefined,
          ),
          ...(m.phrase
            ? [
                <div key="phrase" className="border-t border-hair px-5 py-3.5">
                  <label htmlFor="chat-phrase" className="text-[14.5px] font-medium"><Trans>Recovery phrase</Trans></label>
                  <div className="mt-0.75 text-[11.5px] leading-[1.45] text-ink2"><Trans>The 24 words from the file you downloaded, in order.</Trans></div>
                  <textarea
                    id="chat-phrase"
                    value={phraseInput}
                    onChange={e => setPhraseInput(e.target.value)}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    rows={3}
                    className="mt-3 w-full rounded-[11px] border border-rule bg-bg p-3 font-mono text-[12.5px]"
                  />
                  <div className="mt-3">
                    {button(t`Unlock`, () => void act(async () => {
                      const rk = await recoverWithPhrase(phraseInput);
                      try {
                        await chatFor(actor!).unlock(rk);
                        setPhraseInput("");
                      } finally {
                        wipe(rk);
                      }
                    }), true, !isValidPhrase(phraseInput))}
                  </div>
                </div>,
              ]
            : []),
          ...(!m.phrase && m.passkeys === 0
            ? [textRow("none", t`No way back in was saved`, t`This account has encrypted Chat but no recovery passkey or phrase. Open Chat encryption on the device where you turned it on and save one there.`)]
            : []),
        ])}
        {feedback}
      </>
    );
  }

  // Ready on this device.
  return (
    <>
      {section(t`Chat encryption`, [
        textRow("ready", t`Encrypted Chat is on for this device`, t`Messages are encrypted here and only people in each conversation can read them. Your chat key's name is ${view.keyId}.`),
      ])}
      {section(t`Ways back in`, [
        textRow(
          "passkey",
          methods?.passkeys ? plural(methods.passkeys, { one: "Recovery passkey saved", other: "Recovery passkeys saved (#)" }) : t`Save a recovery passkey`,
          t`Your password manager keeps it and syncs it to your other devices, so signing in there unlocks your chats with no extra step.`,
          passkeysAvailable() ? button(methods?.passkeys ? t`Add another passkey` : t`Save a passkey`, () => void act(() => withRecoveryKey(addPasskey)), !methods?.passkeys) : undefined,
        ),
        textRow(
          "phrase",
          methods?.phrase ? t`Recovery phrase saved` : t`Download a recovery phrase`,
          methods?.phrase
            ? t`Making a new phrase replaces the old one, which then stops working.`
            : t`24 random words you keep somewhere safe. Use them only if your passkeys and devices can't unlock your chats.`,
          button(methods?.phrase ? t`Make a new phrase` : t`Download phrase`, () => void act(() => withRecoveryKey(savePhrase)), !methods?.phrase),
        ),
      ])}
      {feedback}
      <p className="px-5 pb-8 pt-4 font-mono text-[10px] leading-[1.5] text-ink2">
        <Trans>There's no short PIN: whoever hosts your Pod could try every PIN until one fits, but can't guess a passkey or 24 random words.</Trans>
      </p>
    </>
  );
}
