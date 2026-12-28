import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { AiServiceId, HarmKind } from "../../lib/ai/service";

export type SecondLook = { service: AiServiceId; kinds: HarmKind[] };

const MAIN = "flex h-[38px] w-full max-w-[210px] items-center justify-center rounded-full bg-accent text-[13px] font-bold text-white";
const OTHER = "h-[38px] w-full max-w-[210px] rounded-full border border-rule bg-surface text-[13px] font-semibold";

/**
 * What the person's own AI saw in a post, before it goes out: a private hint, with posting it as it is always one tap
 * away. A post about self-harm gets an offer of someone to talk to, and no judgement.
 */
export default function SecondLookDialog({ look, onChange, onPost }: { look: SecondLook; onChange: () => void; onPost: () => void }) {
  const dialog = useRef<HTMLElement>(null);
  const change = useRef(onChange);
  useEffect(() => { change.current = onChange; });
  useEffect(() => {
    const before = document.activeElement;
    dialog.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") change.current();
      if (event.key !== "Tab" || !dialog.current) return;
      // Tab stays in the dialog: the page under it has a Post button of its own.
      const stops = [...dialog.current.querySelectorAll<HTMLElement>("a[href], button")];
      const at = stops.indexOf(document.activeElement as HTMLElement);
      const next = at < 0 ? (event.shiftKey ? stops.length - 1 : 0) : (at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length;
      event.preventDefault();
      stops[next].focus();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  const hurting = look.kinds.includes("self-harm");
  const reader = look.service === "openai" ? "OpenAI" : t`Your AI server`;
  const seen = look.kinds.includes("threat")
    ? t`${reader} thinks this may read as a threat. It can be wrong, and only you see this.`
    : look.kinds.includes("hate")
      ? t`${reader} thinks this may read as hateful. It can be wrong, and only you see this.`
      : t`${reader} thinks this may come across as rude. It can be wrong, and only you see this.`;

  return <div className="fixed inset-0 z-[11000] flex items-center justify-center bg-black/45 px-[34px]" role="presentation" onClick={onChange}>
    <section ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="second-look-title" aria-describedby="second-look-words" onClick={(event) => event.stopPropagation()} className="w-full max-w-[300px] rounded-[24px] border border-rule bg-surface p-3 shadow-2xl outline-none">
      <div className="px-2 py-2 text-center">
        <h2 id="second-look-title" className="font-serif text-[19px] font-semibold">{hurting ? t`Before you post` : t`Post it as it is?`}</h2>
        <p id="second-look-words" className="mt-1 text-[12.5px] leading-relaxed text-ink2">{hurting ? t`If this is about you and things are heavy right now, you don’t have to carry it alone. There are people you can talk to, at any hour. Only you see this.` : seen}</p>
      </div>
      <div className="flex flex-col items-center gap-1.5 rounded-[18px] bg-tint p-2">
        {hurting ? <a href="https://findahelpline.com/" target="_blank" rel="noopener noreferrer" className={MAIN}><Trans>Find someone to talk to</Trans></a> : <button type="button" onClick={onChange} className={MAIN}><Trans>Change it</Trans></button>}
        <button type="button" onClick={onPost} className={OTHER}>{hurting ? t`Post` : t`Post anyway`}</button>
        {hurting && <button type="button" onClick={onChange} className="h-[34px] w-full max-w-[210px] rounded-full text-[13px] font-semibold"><Trans>Keep writing</Trans></button>}
      </div>
    </section>
  </div>;
}
