import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { personPath } from "../lib/api/accounts";
import { fetchFriends, MAX_TOP_FRIENDS, saveTopFriends, type Friend, type FriendsPage, type FriendVisibility } from "../lib/api/friends";
import { friendCount } from "../lib/i18n/counts";
import { number } from "../lib/i18n/format";
import { moved } from "../lib/moved";
import { go } from "../lib/nav";
import { getPlatform } from "../lib/platform";
import { FriendPicture } from "./ProfileFriends";
import Icon from "./ui/Icon";

const BUTTON = "min-h-[42px] rounded-full px-[18px] text-[14px] font-semibold";
const ROUND = "grid h-[42px] w-[42px] flex-none place-items-center rounded-full border border-rule bg-surface text-ink disabled:opacity-40";
/** How long a finger rests on a picture before it moves with it, so a swipe still scrolls. */
const HOLD_MS = 180;

/** Your top friends while you change them: drag one to its place, or tap it and use the buttons. */
function TopFriends({ top, onChange }: { top: Friend[]; onChange: (top: Friend[]) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const grid = useRef<HTMLUListElement>(null);
  const press = useRef<{ id: string; x: number; y: number; timer: number; dragging: boolean } | null>(null);
  const dropped = useRef(false);
  const at = top.findIndex(({ id }) => id === picked);
  const person = top[at];

  // Stops the sheet from scrolling once a picture is held; only a listener that isn't passive can.
  useEffect(() => {
    const list = grid.current;
    const hold = (event: TouchEvent) => { if (press.current?.dragging) event.preventDefault(); };
    list?.addEventListener("touchmove", hold, { passive: false });
    return () => list?.removeEventListener("touchmove", hold);
  }, []);
  useEffect(() => () => window.clearTimeout(press.current?.timer), []);

  const start = () => {
    if (!press.current) return;
    press.current.dragging = true;
    setDragged(press.current.id);
    setPicked(null);
  };
  const down = (event: ReactPointerEvent, id: string) => {
    if (event.button !== 0) return;
    dropped.current = false;
    window.clearTimeout(press.current?.timer);
    press.current = { id, x: event.clientX, y: event.clientY, dragging: false, timer: event.pointerType === "mouse" ? 0 : window.setTimeout(start, HOLD_MS) };
  };
  const move = (event: ReactPointerEvent) => {
    const now = press.current;
    if (!now) return;
    if (!now.dragging) {
      if (Math.hypot(event.clientX - now.x, event.clientY - now.y) < 8) return;
      // A finger that moves at once is scrolling.
      if (event.pointerType !== "mouse") return end();
      start();
    }
    const over = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-friend]")?.dataset.friend;
    if (!over || over === now.id) return;
    const to = top.findIndex(({ id }) => id === over);
    if (to >= 0) onChange(moved(top, top.findIndex(({ id }) => id === now.id), to));
  };
  function end() {
    window.clearTimeout(press.current?.timer);
    dropped.current = press.current?.dragging === true;
    press.current = null;
    setDragged(null);
  }

  return (
    <>
      <ul ref={grid} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerLeave={end} onContextMenu={(event) => event.preventDefault()}
        className="mx-[18px] grid select-none grid-cols-4 gap-x-1 gap-y-3.5 rounded-[20px] border border-rule bg-bg px-2 py-3.5 [-webkit-touch-callout:none]">
        {top.map((friend, index) => (
          <li key={friend.id} data-friend={friend.id} className={`min-w-0 transition-[scale,opacity] ${dragged === friend.id ? "scale-110 opacity-70" : ""}`}>
            <button type="button" aria-pressed={picked === friend.id} aria-label={t`${friend.name}, number ${number(index + 1)}`} onPointerDown={(event) => down(event, friend.id)} onDragStart={(event) => event.preventDefault()}
              onClick={() => { if (!dropped.current) setPicked(picked === friend.id ? null : friend.id); dropped.current = false; }} className="flex w-full flex-col items-center gap-[7px]">
              <span className="pointer-events-none"><FriendPicture friend={friend} size={58} style={picked === friend.id ? { boxShadow: "0 0 0 2px var(--bg), 0 0 0 4.5px var(--accent)" } : undefined} /></span>
              <span className="w-full truncate text-center text-[11.5px] font-semibold text-ink">{friend.name}</span>
            </button>
          </li>
        ))}
        {top.length < MAX_TOP_FRIENDS && (
          <li className="flex min-w-0 flex-col items-center gap-[7px]">
            <span className="grid h-[58px] w-[58px] place-items-center rounded-full border border-dashed border-rule text-ink2"><Icon name="plus" size={16} /></span>
            <span className="text-center text-[11.5px] text-ink2"><Trans>Add below</Trans></span>
          </li>
        )}
      </ul>
      <div className="flex min-h-[62px] items-center gap-2 px-[18px] py-2.5">
        {person ? (<>
          <button type="button" aria-label={t`Move ${person.name} earlier`} disabled={at === 0} onClick={() => onChange(moved(top, at, at - 1))} className={ROUND}><Icon name="caret-left" size={15} /></button>
          <button type="button" aria-label={t`Move ${person.name} later`} disabled={at === top.length - 1} onClick={() => onChange(moved(top, at, at + 1))} className={ROUND}><Icon name="caret-right" size={15} /></button>
          <span className="flex-1" />
          <button type="button" onClick={() => { onChange(top.filter(({ id }) => id !== person.id)); setPicked(null); }} className={`${BUTTON} border border-rule text-red-600 dark:text-red-400`}><Trans>Remove</Trans></button>
        </>) : (
          <p className="text-[13px] leading-[1.45] text-ink2">{top.length > 1 ? t`Drag to reorder, or tap someone to move or remove them.` : t`Pick up to ${number(MAX_TOP_FRIENDS)} friends to show first on your profile.`}</p>
        )}
      </div>
    </>
  );
}

/** All of an account's friends, with search; and for your own, choosing the top ones and who sees them (design: Paper v3). */
export default function FriendsSheet({ account, own, first, page, editing, onClose }: { account: string | null; own: boolean; first: string; page: FriendsPage; editing: boolean; onClose: () => void }) {
  const ios = getPlatform() === "ios";
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ q: string; items: Friend[]; cursor: string | null; failed: boolean }>({ q: "", items: [], cursor: null, failed: false });
  const [top, setTop] = useState(page.top);
  const [visibility, setVisibility] = useState<FriendVisibility>(page.visibility ?? "everyone");
  const [saving, setSaving] = useState<"now" | "failed" | null>(null);
  const reading = useRef(false);
  const q = query.trim();
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    const leave = (event: KeyboardEvent) => { if (event.key === "Escape") close.current(); };
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, []);
  useEffect(() => {
    if (!q) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetchFriends(account, { q }, controller.signal)
        .then(({ items, cursor }) => setFound({ q, items, cursor, failed: false }))
        .catch(() => { if (!controller.signal.aborted) setFound({ q, items: [], cursor: null, failed: true }); });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [q, account]);
  // The whole list, kept apart from what a search found.
  const [whole, setWhole] = useState({ items: page.items, cursor: page.cursor });
  const rows = q ? found.items : whole.items;
  // While someone types, the rows are still those of the search before.
  const cursor = q ? (found.q === q ? found.cursor : null) : whole.cursor;
  const more = () => {
    if (!cursor || reading.current) return;
    reading.current = true;
    const joined = (now: Friend[], items: Friend[]) => [...now, ...items.filter(({ id }) => !now.some((other) => other.id === id))];
    fetchFriends(account, { cursor, q })
      .then((next) => {
        if (q) setFound((now) => (now.q === q && now.cursor === cursor ? { ...now, items: joined(now.items, next.items), cursor: next.cursor } : now));
        else setWhole((now) => ({ items: joined(now.items, next.items), cursor: next.cursor }));
      })
      .catch(() => undefined)
      .finally(() => { reading.current = false; });
  };

  const chosen = new Set(top.map(({ id }) => id));
  const full = top.length >= MAX_TOP_FRIENDS;
  const tap = (friend: Friend) => {
    if (!editing) {
      onClose();
      go(personPath(friend.id));
    } else if (chosen.has(friend.id)) setTop(top.filter(({ id }) => id !== friend.id));
    else if (!full) setTop([...top, friend]);
  };
  const save = async () => {
    setSaving("now");
    try {
      await saveTopFriends(top.map(({ id }) => id), visibility);
      onClose();
    } catch {
      setSaving("failed");
    }
  };

  // A tap beside the sheet never throws away changes; Cancel and the close button do.
  const changed = editing && (visibility !== (page.visibility ?? "everyone") || top.map(({ id }) => id).join() !== page.top.map(({ id }) => id).join());
  const title = editing ? t`Your top friends` : own ? t`Your friends` : t`${first}’s friends`;
  const total = page.more ? friendCount(page.total, `${number(page.total)}+`) : friendCount(page.total);
  const audiences: [FriendVisibility, string][] = [["everyone", t`Everyone`], ["friends", t`Friends`], ["me", t`Only you`]];
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-end bg-black/45 pt-[max(56px,env(safe-area-inset-top))]" onClick={() => { if (!changed) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}
        className={`mx-auto flex max-h-full w-full max-w-[480px] flex-col overflow-hidden bg-surface text-ink ${ios ? "rounded-t-[32px]" : "rounded-t-[28px]"}`}>
        <div className="flex flex-none items-start gap-2.5 px-[18px] pb-3.5 pt-5">
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-[20px] font-semibold tracking-[-0.015em] [overflow-wrap:anywhere]">{title}</h2>
            <p className="mt-[5px] font-mono text-[11px] uppercase tracking-[0.041em] text-ink2" aria-live="polite">
              {editing ? t`${number(top.length)} of ${number(MAX_TOP_FRIENDS)}` : total}{!own && page.shared > 0 && ` · ${t`${number(page.shared)} you share`}`}
            </p>
          </div>
          <button type="button" aria-label={t`Close`} onClick={onClose} className="relative grid h-8 w-8 flex-none place-items-center rounded-full bg-chip text-ink after:absolute after:-inset-1.5"><Icon name="x" size={13} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(12px,env(safe-area-inset-bottom))]"
          onScroll={({ currentTarget: list }) => { if (list.scrollHeight - list.scrollTop - list.clientHeight < 400) more(); }}>
          {editing && <TopFriends top={top} onChange={setTop} />}
          <label className="mx-[18px] mb-2.5 flex h-[42px] items-center gap-[9px] rounded-full bg-chip px-3.5 text-ink2">
            <Icon name="magnifying-glass" size={15} />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={100} placeholder={t`Find a friend`} aria-label={t`Find a friend`} autoCapitalize="none" autoCorrect="off" className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none" />
          </label>
          <ul>
            {rows.map((friend) => {
              const on = chosen.has(friend.id);
              return (
                <li key={friend.id}>
                  <button type="button" aria-pressed={editing ? on : undefined} disabled={editing && full && !on} onClick={() => tap(friend)} className="flex min-h-[60px] w-full items-center gap-3 px-[18px] py-2 text-left">
                    <FriendPicture friend={friend} size={42} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink">{friend.name}</span>
                      {friend.handle && <span className="truncate font-mono text-[11px] tracking-[0.023em] text-ink2">{friend.handle}</span>}
                    </span>
                    {friend.yours && <span className="flex-none font-mono text-[11px] uppercase tracking-[0.041em] text-ink2"><Trans>Your friend</Trans></span>}
                    {editing && <span className={`grid h-8 w-8 flex-none place-items-center rounded-full ${on ? "bg-accent text-[#fffefb]" : `border border-rule text-ink ${full ? "opacity-35" : ""}`}`}><Icon name={on ? "check" : "plus"} size={14} /></span>}
                  </button>
                </li>
              );
            })}
          </ul>
          {q && found.q === q && !rows.length && <p role="status" className="px-5 py-6 text-center text-[13.5px] text-ink2">{found.failed ? t`Friends couldn’t be loaded. Try again.` : t`No friend by that name.`}</p>}
          {cursor && <button type="button" onClick={more} className="mx-auto my-2 block min-h-11 px-5 text-[13px] font-semibold text-ink2"><Trans>Show more</Trans></button>}
        </div>
        {editing && (
          <div className="flex flex-none flex-col gap-3.5 border-t border-rule px-[18px] pb-[max(18px,env(safe-area-inset-bottom))] pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-2">
              <span id="friends-audience" className="text-[14px] font-semibold"><Trans>Who sees them</Trans></span>
              <div role="group" aria-labelledby="friends-audience" className="flex rounded-[11px] bg-chip p-[3px]">
                {audiences.map(([value, label]) => <button key={value} type="button" aria-pressed={visibility === value} onClick={() => setVisibility(value)} className={`min-h-9 whitespace-nowrap rounded-lg px-2.5 text-[12.5px] font-semibold ${visibility === value ? "bg-surface text-ink shadow-[0_1px_2px_rgba(0,0,0,.12)]" : "text-ink2"}`}>{label}</button>)}
              </div>
            </div>
            {saving === "failed" && <p role="alert" className="text-[13px] text-ink2"><Trans>Your top friends couldn’t be saved. Try again.</Trans></p>}
            <div className="flex justify-end gap-2.5">
              <button type="button" onClick={onClose} className={`${BUTTON} border border-rule`}><Trans>Cancel</Trans></button>
              <button type="button" disabled={saving === "now"} onClick={() => void save()} className={`${BUTTON} bg-accent text-white disabled:opacity-60`}><Trans>Save</Trans></button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
