/**
 * Keeps a Paper that stays open, or that the phone started from its own stored copy, on the newest version.
 *
 * iOS keeps a Home Screen app in memory for days, and can start it from a stored page without asking the server
 * (public/sw.js covers the start too, where pushes are on). So Paper asks for the page itself when it starts and when it comes back after a while, and opens the new version
 * if its script changed. It never does so over something being written or played, and once per version at most.
 */
const FRESH_PARAM = "fresh";
const TRIED_KEY = "paper-update-tried";
/** Away for less than this, a reader keeps their place. */
const AWAY_MS = 10 * 60_000;

/** The app's own script in a built page: its name changes with every version. */
export function appScriptOf(html: string): string | null {
  return /<script\b[^>]*\bsrc="(\/assets\/index-[\w-]+\.js)"/.exec(html)?.[1] ?? null;
}

/** Whether opening a new version now would lose something: words being written, an open sheet, or what plays. */
export function isBusy(root: ParentNode): boolean {
  // The mini player counts while paused too: it keeps the reader's place. Its audio isn't on the page to be found below.
  // The composer is the one place with an editable block: it can hold pictures or a poll without a word written.
  if (root.querySelector('[aria-modal="true"], .app-story-frame, .app-mini-player') || isWriting(root)) return true;
  return [...root.querySelectorAll<HTMLMediaElement>("video, audio")].some((media) => !media.paused && !media.muted);
}

/** Whether something is being written. */
export function isWriting(root: ParentNode): boolean {
  if (root.querySelector('[contenteditable="true"]')) return true;
  // Written words count in any field but a search's, wherever it is open.
  const fields = root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("textarea, input:not([type=search], [type=checkbox], [type=radio], [type=range], [type=file], [type=color], [type=hidden])");
  return [...fields].some((field) => field.value.trim() !== "");
}

type Page = {
  running: string | null;
  /** Reads the page from the server, past any stored copy, and stores that one in its place. */
  read: () => Promise<string>;
  busy: () => boolean;
  /** The versions already opened from here. */
  tried: () => string[];
  open: (script: string) => void;
};

/** Opens the newest version if this isn't it. Says whether it did. */
export async function updateIfOld({ running, read, busy, tried, open }: Page): Promise<boolean> {
  if (!running || busy()) return false;
  const newest = appScriptOf(await read());
  // While a deploy takes over, old and new can answer in turn: one try per version, so it never goes round.
  if (!newest || newest === running || tried().includes(newest) || busy()) return false;
  open(newest);
  return true;
}

/** Call once, before the app renders. */
export function startAppUpdate() {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (url.searchParams.has(FRESH_PARAM)) {
    url.searchParams.delete(FRESH_PARAM);
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }
  const running = [...document.scripts].map((script) => script.getAttribute("src") ?? "").find((src) => /^\/assets\/index-[\w-]+\.js$/.test(src)) ?? null;
  if (!running) return;
  const tried = () => (sessionStorage.getItem(TRIED_KEY) ?? "").split(" ").filter(Boolean);
  let checking = false;
  const check = async () => {
    // Signing in passes through its own addresses, whose codes work once.
    if (checking || window.location.pathname !== "/" || window.location.search) return;
    checking = true;
    // Someone who has started using this version keeps it; the new one is stored by now, for the next start.
    let used = false;
    const use = () => { used = true; };
    window.addEventListener("pointerdown", use, { capture: true, once: true });
    try {
      await updateIfOld({
        running,
        read: async () => {
          const response = await fetch("/", { cache: "reload", headers: { Accept: "text/html" } });
          if (!response.ok) throw new Error(`Paper's page answered ${response.status}`);
          return response.text();
        },
        busy: () => used || isBusy(document),
        tried,
        open: (script) => {
          // The one left behind counts too: during a deploy it can be what the server answers next.
          sessionStorage.setItem(TRIED_KEY, [...new Set([...tried(), running, script])].join(" "));
          // An address no copy is stored under.
          window.location.replace(`/?${FRESH_PARAM}=${Date.now()}`);
        },
      });
    } catch {
      // Offline, or storage is closed: the version that runs stays.
    } finally {
      window.removeEventListener("pointerdown", use, { capture: true });
      checking = false;
    }
  };
  void check();
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt >= AWAY_MS) void check();
  });
}
