import type { ReactNode } from "react";

export type Choice = { label: ReactNode; onPick: () => void; look?: "main" | "danger" };

/** A short question over the whole app, in the composer's style. Without `onDismiss` one of the choices has to be made. */
export default function ChoiceDialog({ title, text, choices, onDismiss }: {
  title: ReactNode;
  text?: ReactNode;
  choices: Choice[];
  onDismiss?: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[12500] flex items-center justify-center bg-black/45 px-[34px]"
      role="presentation"
      onClick={onDismiss}
      onKeyDown={(event) => { if (event.key === "Escape") onDismiss?.(); }}
    >
      <section role="alertdialog" aria-modal="true" aria-labelledby="choice-title" aria-describedby={text ? "choice-text" : undefined} onClick={(event) => event.stopPropagation()} className="w-full max-w-[300px] rounded-[24px] border border-rule bg-surface p-3 shadow-2xl">
        <div className="px-2 py-2 text-center">
          <h2 id="choice-title" className="font-serif text-[19px] font-semibold">{title}</h2>
          {text && <p id="choice-text" className="mt-1 text-[12px] leading-relaxed text-ink2">{text}</p>}
        </div>
        <div className="flex flex-col items-center gap-1.5 rounded-[18px] bg-tint p-2">
          {choices.map(({ label, onPick, look }, index) => (
            <button key={index} type="button" autoFocus={index === 0} onClick={onPick} className={`min-h-11 w-full truncate rounded-full px-4 text-[14px] ${look === "main" ? "bg-accent font-semibold text-white" : look === "danger" ? "font-medium text-red-600" : "font-medium text-accent"}`}>{label}</button>
          ))}
        </div>
      </section>
    </div>
  );
}
