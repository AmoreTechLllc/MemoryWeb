import type { Wanted } from "./translate";

/** How far ahead texts are translated, so that they are ready when they come on screen. */
const AHEAD = "200% 0px 600% 0px";

/**
 * Runs `start` when the element comes near the screen, and again if it was passed before its turn: `start` answers
 * whether it is done. `near` tells it whether the element still is. Gives back what stops it.
 */
export function whenNear(element: HTMLElement, start: (near: Wanted) => Promise<boolean>): () => void {
  let here = true;
  let near = false;
  let under = false;
  const wanted: Wanted = Object.assign(() => here && near, {
    now: () => {
      const { top, bottom } = element.getBoundingClientRect();
      return bottom >= 0 && top <= window.innerHeight;
    },
  });
  const begin = () => {
    if (under) return;
    under = true;
    void start(wanted).then((done) => {
      if (done) return;
      under = false;
      if (here && near) begin();
    });
  };
  const watch = new IntersectionObserver((entries) => {
    near = entries.at(-1)!.isIntersecting;
    if (near) begin();
  }, { root: element.closest(".page-content"), rootMargin: AHEAD });
  watch.observe(element);
  return () => { here = false; watch.disconnect(); };
}
