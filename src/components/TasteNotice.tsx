import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { TasteReason } from "../lib/api/taste";
import { useSignedInUserId } from "../lib/api/session";
import { closeSaid, explainTaste, undoTaste, useSaid, type Said } from "../lib/taste";
import QuickSheet from "./QuickSheet";

const SHOWN_MS = 7000;
const ACTION = "min-h-11 px-2.5 text-[12.5px] font-semibold underline-offset-2 hover:underline";

/** After "More like this" or "Less like this": a short line with Undo, and what about the post it was. */
export default function TasteNotice() {
  const said = useSaid();
  const user = useSignedInUserId();
  return said && said.by === user ? <Notice key={`${said.event} ${said.uri}`} said={said} /> : null;
}

function Notice({ said }: { said: Said }) {
  const [asking, setAsking] = useState(false);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (asking || held) return;
    const timer = setTimeout(closeSaid, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [asking, held]);

  if (asking) {
    const reasons: [TasteReason, string, string][] = [
      ["topic", t`What it’s about`, said.event === "more" ? t`More posts on this topic` : t`Fewer posts on this topic`],
      ["person", said.author, said.event === "more" ? t`More from this person` : t`Less from this person. You still see them where you follow them.`],
      ["post", t`Just this post`, t`It says nothing about other posts`],
    ];
    return (
      <QuickSheet label={said.event === "more" ? t`More like this` : t`Less like this`} onClose={closeSaid} open={null}>
        <div className="pb-6 pt-4">
          <h2 className="px-5 pb-3 font-serif text-[22px] font-semibold tracking-[-0.01em]">{said.event === "more" ? t`What do you like about it?` : t`What is it about this post?`}</h2>
          {reasons.map(([reason, name, what]) => (
            <button key={reason} type="button" onClick={() => void explainTaste(said, reason)} className="flex min-h-11 w-full flex-col border-t border-hair px-5 py-3 text-left">
              <span className="max-w-full truncate text-[14.5px] font-semibold">{name}</span>
              <span className="mt-0.5 text-[12.5px] leading-[1.45] text-ink2">{what}</span>
            </button>
          ))}
        </div>
      </QuickSheet>
    );
  }
  return createPortal(
    <div
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHeld(true); }}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      onClick={(event) => event.stopPropagation()}
      className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+92px)] z-[10010] mx-auto flex w-fit max-w-[calc(100%-40px)] items-center rounded-full bg-ink pl-4 pr-1.5 text-[12px] text-bg shadow-[0_12px_28px_rgba(20,16,12,.24)]"
    >
      <span role="status" className="mr-1.5 min-w-0 truncate">{said.event === "more" ? t`Noted: more like this` : t`Noted: less like this`}</span>
      <button type="button" onClick={() => setAsking(true)} className={ACTION}><Trans>Why?</Trans></button>
      <button type="button" onClick={() => void undoTaste(said)} className={ACTION}><Trans>Undo</Trans></button>
    </div>,
    document.body,
  );
}
