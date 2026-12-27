import type { ReactNode } from "react";

/** Slides side by side with number `at` on screen: a new number moves them sideways. The ones beside it are there already, so their pictures load ahead. */
export default function Slides({ at, children }: { at: number; children: (index: number) => ReactNode }) {
  return (
    <span className="pointer-events-none absolute inset-0 block overflow-hidden">
      {[at - 1, at, at + 1].map((index) => (
        <span key={index} inert={index !== at} className="absolute inset-0 block transition-transform duration-500 ease-out motion-reduce:transition-none" style={{ transform: `translateX(${(index - at) * 100}%)` }}>{children(index)}</span>
      ))}
    </span>
  );
}
