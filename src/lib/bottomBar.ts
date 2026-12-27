/** How much of the window's bottom each bar on screen takes, such as the composer's tools or a chat's text box. */
const bars = new Map<Element, number>();

function tell() {
  const tallest = Math.max(0, ...bars.values());
  if (tallest) document.documentElement.style.setProperty("--bottom-bar", `${tallest}px`);
  else document.documentElement.style.removeProperty("--bottom-bar");
}

/** A ref for a bar at the bottom of a page: while it is on screen, the mini player keeps above it. */
export function bottomBar(bar: HTMLElement | null) {
  if (!bar) return;
  let shown = false;
  const measure = () => {
    if (shown) bars.set(bar, Math.round(window.innerHeight - bar.getBoundingClientRect().top));
    else bars.delete(bar);
    tell();
  };
  const seen = new IntersectionObserver((entries) => {
    shown = entries.at(-1)?.isIntersecting ?? false;
    measure();
  });
  const sized = new ResizeObserver(measure);
  seen.observe(bar);
  sized.observe(bar);
  // The keyboard moves it without changing its size: the page it closes gets shorter.
  if (bar.parentElement) sized.observe(bar.parentElement);
  window.addEventListener("resize", measure);
  return () => {
    seen.disconnect();
    sized.disconnect();
    window.removeEventListener("resize", measure);
    bars.delete(bar);
    tell();
  };
}
