import type { ReactNode } from "react";
import LinkPreviewImage from "./LinkPreviewImage";

/** The part of a card under its picture, tinted at the top with the picture's own colours. `as`: a span where it is inside a button. */
export default function TintedPart({ as: Part = "div", picture, className = "", children }: { as?: "div" | "span"; picture: string | null; className?: string; children: ReactNode }) {
  return (
    <Part className={`relative block overflow-hidden ${className}`}>
      {picture && <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 block h-[220px] overflow-hidden opacity-30 [mask-image:linear-gradient(to_bottom,black,transparent)]">
        <LinkPreviewImage src={picture} className="h-full w-full scale-150 object-cover blur-[40px]"/>
      </span>}
      {children}
    </Part>
  );
}
