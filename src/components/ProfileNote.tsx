import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MAX_NOTE, saveProfileNote } from "../lib/profileNotes";
import { getPlatform } from "../lib/platform";
import Icon from "./ui/Icon";

/** Your note on someone, below their bio; a tap edits it (design: Paper v3). */
export function ProfileNoteCard({ note, onEdit }: { note: string; onEdit: () => void }) {
  return (
    <button type="button" onClick={onEdit} className="mt-3 flex w-full flex-col items-start gap-[5px] rounded-2xl border border-rule bg-tint px-3.5 pb-3 pt-[11px] text-left">
      <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.045em] text-ink2"><Icon name="note-pencil" size={12} /><Trans>Your note · only you see this</Trans></span>
      <span className="max-w-full whitespace-pre-wrap text-[13.5px] leading-[1.45] text-ink [overflow-wrap:anywhere]">{note}</span>
    </button>
  );
}

const BUTTON = "min-h-[42px] rounded-full px-[18px] text-[14px] font-semibold";

export function ProfileNoteSheet({ account, first, note, onClose }: { account: string; first: string; note: string; onClose: () => void }) {
  const ios = getPlatform() === "ios";
  const [draft, setDraft] = useState(note);
  const [failed, setFailed] = useState(false);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const leave = (event: KeyboardEvent) => { if (event.key === "Escape") close.current(); };
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, []);
  // A tap beside the sheet never throws away what was written.
  const beside = () => { if (draft.trim() === note.trim()) onClose(); };
  const save = (text: string) => {
    if (saveProfileNote(account, text)) onClose();
    else setFailed(true);
  };
  const title = note ? t`Edit note on ${first}` : t`Add a note on ${first}`;
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-end bg-black/45" onClick={beside}>
      <form role="dialog" aria-modal="true" aria-label={title} onSubmit={(event) => { event.preventDefault(); save(draft); }} onClick={(event) => event.stopPropagation()}
        className={`mx-auto w-full max-w-[480px] bg-surface px-[18px] pb-[max(18px,env(safe-area-inset-bottom))] pt-5 text-ink ${ios ? "rounded-t-[32px]" : "rounded-t-[28px]"}`}>
        <h2 className="font-serif text-[20px] font-semibold tracking-[-0.015em]">{title}</h2>
        <p className="mb-4 mt-1 text-[13px] leading-[1.45] text-ink2"><Trans>Only you see this. It is kept on this device.</Trans></p>
        <textarea autoFocus value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={MAX_NOTE} rows={4} aria-label={title}
          className="block min-h-28 w-full resize-none rounded-2xl border border-rule bg-bg px-3.5 py-3 text-[16px] leading-[1.45] outline-none focus-visible:border-accent" />
        {failed && <p role="alert" className="mt-2 text-[13px] text-ink2"><Trans>The note couldn’t be saved on this device.</Trans></p>}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {note && <button type="button" onClick={() => save("")} className={`${BUTTON} border border-rule text-red-600 dark:text-red-400`}><Trans>Delete</Trans></button>}
          <span className="flex-1" />
          <button type="button" onClick={onClose} className={`${BUTTON} border border-rule`}><Trans>Cancel</Trans></button>
          <button type="submit" className={`${BUTTON} bg-accent text-white`}><Trans>Save</Trans></button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
