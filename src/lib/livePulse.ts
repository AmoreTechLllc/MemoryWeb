const KEY = "paper-livepulse-sources";
const HIDDEN_KEY = "paper-livepulse-hidden-sources";
const CHANGE_EVENT = "paper-livepulse-change";
const DEFAULT_SOURCES: string[] = [];

export function getLivePulseSources() {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === null) return DEFAULT_SOURCES;
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return DEFAULT_SOURCES;
  }
}

export function getLivePulseHiddenSources() {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function toggleLivePulseSource(source: string) {
  const current = getLivePulseSources();
  const next = current.includes(source) ? current.filter((item) => item !== source) : [...current, source];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    if (!next.includes(source)) localStorage.setItem(HIDDEN_KEY, JSON.stringify(getLivePulseHiddenSources().filter((item) => item !== source)));
  } catch { /* Keep this session usable. */ }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return next;
}

export function toggleLivePulseSourceVisibility(source: string) {
  const current = getLivePulseHiddenSources();
  const next = current.includes(source) ? current.filter((item) => item !== source) : [...current, source];
  try { localStorage.setItem(HIDDEN_KEY, JSON.stringify(next)); } catch { /* Keep this session usable. */ }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return next;
}

export function subscribeLivePulse(callback: () => void) {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
