import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import Icon from "../../components/ui/Icon";
import { findGifs, gifTopics, klipyReady, type KlipyGif } from "../../lib/klipy";
import { useSettingEnabled } from "../../lib/settings";

const SEARCH_WAIT_MS = 350;

/** The keyboard's GIF panel (design: Composer.dc.html): Klipy's library, or a GIF from the device. */
export function GifPanel({ onPick, onChooseFile, onClose }: { onPick: (gif: KlipyGif, query: string) => void; onChooseFile: () => void; onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [topics, setTopics] = useState<Array<{ label: string; query: string }>>([]);
  const [found, setFound] = useState<{ gifs: KlipyGif[]; next: number | null; loading: boolean; problem: string }>({ gifs: [], next: 1, loading: false, problem: "" });
  const request = useRef<AbortController | null>(null);
  const moves = useSettingEnabled("autoplay-video", true) && !matchMedia("(prefers-reduced-motion: reduce)").matches;

  const load = async (words: string, page: number) => {
    request.current?.abort();
    const mine = request.current = new AbortController();
    setFound((before) => ({ gifs: page === 1 ? [] : before.gifs, next: before.next, loading: true, problem: "" }));
    try {
      const answer = await findGifs(words, page, mine.signal);
      if (mine.signal.aborted) return;
      setFound((before) => {
        const known = new Set(before.gifs.map((gif) => gif.slug));
        return { gifs: page === 1 ? answer.gifs : [...before.gifs, ...answer.gifs.filter((gif) => !known.has(gif.slug))], next: answer.next, loading: false, problem: "" };
      });
    } catch (error) {
      if (mine.signal.aborted) return;
      setFound((before) => ({ ...before, loading: false, problem: error instanceof Error && !(error instanceof TypeError) && error.name !== "TimeoutError" ? error.message : t`GIFs couldn’t be loaded` }));
    }
  };

  useEffect(() => {
    if (!klipyReady) return;
    const stop = new AbortController();
    gifTopics(stop.signal).then(setTopics, () => {});
    return () => stop.abort();
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(typed.trim()), typed ? SEARCH_WAIT_MS : 0);
    return () => clearTimeout(timer);
  }, [typed]);
  useEffect(() => {
    if (klipyReady) void load(query, 1);
    return () => request.current?.abort();
  }, [query]);

  const keyboard = <button type="button" onClick={onClose} className="min-h-9 font-mono text-[11px] uppercase tracking-[0.05em] text-ink2"><Trans>Keyboard</Trans></button>;
  const fromDevice = <button type="button" onClick={onChooseFile} className="min-h-8 font-mono text-[11px] uppercase tracking-[0.05em] text-accent"><Trans>From device</Trans></button>;
  if (!klipyReady) return (
    <div className="-mx-2 mb-2 flex h-[274px] shrink-0 flex-col bg-bg px-4 py-3">
      <div className="flex items-center justify-between"><div className="flex items-center gap-2"><Icon name="gif" size={18} className="text-accent"/><span className="text-sm font-semibold"><Trans>Add a GIF</Trans></span></div>{keyboard}</div>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <p className="max-w-[250px] text-xs leading-relaxed text-ink2"><Trans>Choose an animated GIF from your device. It will stay animated in the post.</Trans></p>
        <button type="button" onClick={onChooseFile} className="mt-3 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-white"><Trans>Choose GIF</Trans></button>
        <p className="mt-2 font-mono text-[11px] uppercase tracking-wide text-ink2"><Trans>GIF search isn’t set up yet</Trans></p>
      </div>
    </div>
  );

  const pill = (active: boolean) => `shrink-0 rounded-full border px-[11px] py-1.5 text-[11px] font-semibold ${active ? "border-transparent bg-accent text-white" : "border-rule bg-surface text-ink"}`;
  const { gifs, next, loading, problem } = found;
  return (
    <div className="-mx-2 mb-2 flex h-[274px] shrink-0 flex-col bg-bg">
      <div className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-2.5">
        <label className="flex min-w-0 flex-1 items-center gap-[7px] rounded-full bg-chip px-3 py-2">
          <Icon name="magnifying-glass" size={13} className="text-ink2"/>
          <input type="search" value={typed} onChange={(event) => setTyped(event.target.value)} maxLength={100} placeholder={t`Search KLIPY`} aria-label={t`Search KLIPY for a GIF`} enterKeyHint="search" autoCorrect="off" className="min-w-0 flex-1 bg-transparent text-[16px] leading-none outline-none"/>
        </label>
        {keyboard}
      </div>
      <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto px-3 pb-2">
        <button type="button" aria-pressed={!query} onClick={() => setTyped("")} className={pill(!query)}><Trans>Trending</Trans></button>
        {topics.map((topic) => <button key={topic.query} type="button" aria-pressed={query === topic.query} onClick={() => setTyped(topic.query)} className={pill(query === topic.query)}>{topic.label}</button>)}
      </div>
      <div
        className="no-scrollbar grid min-h-0 flex-1 auto-rows-max grid-cols-2 content-start gap-1.5 overflow-y-auto px-3 pb-2"
        onScroll={({ currentTarget: grid }) => {
          if (next !== null && !loading && !problem && grid.scrollHeight - grid.scrollTop - grid.clientHeight < 300) void load(query, next);
        }}
      >
        {gifs.map((gif) => (
          <button key={gif.slug} type="button" onClick={() => onPick(gif, query)} aria-label={t`Add GIF: ${gif.title || t`no description`}`} className="relative aspect-[4/3] overflow-hidden rounded-[10px] bg-chip">
            {moves || gif.still
              ? <img src={moves ? gif.preview : gif.still} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover"/>
              : <span className="grid h-full place-content-center justify-items-center gap-1 px-2 text-center text-[11px] text-ink2"><Icon name="gif" size={20}/><span className="line-clamp-2">{gif.title || "GIF"}</span></span>}
          </button>
        ))}
        {(loading || problem || gifs.length === 0) && <div role="status" className="col-span-2 flex flex-col items-center gap-2 py-6 text-center text-xs text-ink2">
          {loading ? t`Loading GIFs…` : problem || t`No GIFs found`}
          {!loading && problem && <button type="button" onClick={() => void load(query, gifs.length > 0 ? next ?? 1 : 1)} className="rounded-full border border-rule px-3 py-1.5 font-semibold text-ink"><Trans>Try again</Trans></button>}
        </div>}
      </div>
      <div className="flex shrink-0 items-center justify-between border-t border-hair px-3 py-1">
        <span className="font-mono text-[11px] uppercase tracking-[0.059em] text-ink2"><Trans>GIFs by KLIPY</Trans></span>
        {fromDevice}
      </div>
    </div>
  );
}
