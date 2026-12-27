import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * Makes room for something that arrives late without moving what is being read: below the screen it is simply there, on
 * the screen it opens, and above it waits until the reader comes back to it.
 */
export default function Reveal({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const scroller = element.closest<HTMLElement>(".page-content");
    const view = scroller?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight };
    element.style.gridTemplateRows = "0fr";
    const { top } = element.getBoundingClientRect();
    const open = () => { element.style.gridTemplateRows = "1fr"; };
    if (top >= view.bottom || typeof IntersectionObserver === "undefined") {
      element.style.transition = "none";
      open();
      return;
    }
    if (top >= view.top) {
      open();
      return;
    }
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      watch.disconnect();
      open();
    }, { root: scroller });
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  return <div ref={box} className="grid transition-[grid-template-rows] duration-300 ease-in-out motion-reduce:transition-none"><div className="min-h-0 overflow-hidden">{children}</div></div>;
}
