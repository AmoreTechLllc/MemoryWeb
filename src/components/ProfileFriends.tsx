import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Friend, FriendsPage } from "../lib/api/friends";
import { personPath } from "../lib/api/accounts";
import { number } from "../lib/i18n/format";
import { go } from "../lib/nav";
import { useStoredSetting } from "../lib/settings";
import FriendsSheet from "./FriendsSheet";
import Avatar from "./ui/Avatar";
import Icon from "./ui/Icon";

const SMALL = "relative min-h-9 flex-none rounded-full border border-rule px-[11px] text-[11px] font-semibold text-ink2 after:absolute after:-inset-y-1 after:inset-x-0";
/** Friends shown before "Show all", so the posts stay near. */
const SHORT = 8;

/** The blue mark of a friend, as the person set relationship highlights. */
function useFriendMark(): CSSProperties {
  const highlight = useStoredSetting("paper-relationship-highlight", "border");
  if (highlight === "off") return {};
  return { boxShadow: highlight === "glow" ? "0 0 0 1.5px #4d79d8, 0 0 12px 3px color-mix(in oklab, #4d79d8 60%, transparent)" : "0 0 0 2px var(--surface), 0 0 0 4px #4d79d8" };
}

/** A friend's picture; on someone else's profile the ones who are your friends too have the blue mark. */
export function FriendPicture({ friend, size, style }: { friend: Friend; size: number; style?: CSSProperties }) {
  const mark = useFriendMark();
  return <span aria-hidden="true" className="block rounded-full" style={{ ...(friend.yours ? mark : {}), ...style }}><Avatar name={friend.name} src={friend.avatarUrl ?? undefined} size={size} /></span>;
}

/**
 * An account's friends, people who follow each other, above its tabs: its top friends in its order, or until it has
 * picked any a row of friends (design: Paper v3). Nothing shows for someone without friends.
 */
export default function ProfileFriends({ page, account, own = false, first }: { page: FriendsPage | null; account: string | null; own?: boolean; first: string }) {
  const [all, setAll] = useState(false);
  const [sheet, setSheet] = useState<"all" | "edit" | null>(null);
  const section = useRef<HTMLElement>(null);
  const shown = Boolean(page && (page.top.length || page.items.length));

  // Friends can arrive after the posts. When they land above what is being read, the page is moved along with them.
  useLayoutEffect(() => {
    const place = section.current;
    if (!shown || !place || CSS.supports?.("overflow-anchor", "auto")) return;
    const { bottom, height } = place.getBoundingClientRect();
    const scroller = place.closest(".page-content");
    if (scroller && bottom - height < 0) scroller.scrollTop += height;
  }, [shown]);

  if (!page || !shown) return null;
  const picked = page.top.length > 0;
  const people = picked ? page.top : page.items.slice(0, 4);
  const count = picked ? number(people.length) : `${number(page.total)}${page.more ? "+" : ""}`;
  return (
    <section ref={section} aria-label={t`Friends`}>
      <div className="flex items-center gap-2 px-5 pb-2.5 pt-4">
        <h2 className="flex min-w-0 flex-1 items-center gap-[7px] font-mono text-[11px] font-normal uppercase tracking-[0.05em] text-ink2">
          <Icon name="users" size={13} filled className="flex-none text-accent-ico" />
          <span className="min-w-0">{picked ? t`Top friends` : t`Friends`} · {count}</span>
        </h2>
        {own && <button type="button" aria-haspopup="dialog" onClick={() => setSheet("edit")} className={SMALL}>{picked ? t`Edit` : t`Pick top friends`}</button>}
        <button type="button" aria-haspopup="dialog" onClick={() => setSheet("all")} className={SMALL}><Trans>See all</Trans></button>
      </div>
      <div className="border-t border-rule bg-surface px-3 pb-3.5 pt-4">
        <ul className="mx-auto grid max-w-[560px] grid-cols-4 gap-x-1 gap-y-4">
          {people.slice(0, all ? undefined : SHORT).map((friend) => (
            <li key={friend.id} className="min-w-0">
              <button type="button" aria-label={friend.yours ? t`${friend.name}, your friend too` : friend.name} onClick={() => go(personPath(friend.id))} className="flex w-full flex-col items-center gap-2">
                <FriendPicture friend={friend} size={64} />
                <span className="line-clamp-2 w-full px-0.5 text-center text-[12.5px] font-semibold leading-[1.25] tracking-[-0.005em] text-ink [overflow-wrap:anywhere]">{friend.name}</span>
              </button>
            </li>
          ))}
        </ul>
        {people.length > SHORT && (
          <div className="flex justify-center pt-3.5">
            <button type="button" aria-expanded={all} onClick={() => setAll((open) => !open)} className={SMALL}>{all ? t`Show fewer` : t`Show all ${number(people.length)}`}</button>
          </div>
        )}
      </div>
      {sheet && <FriendsSheet account={account} own={own} first={first} page={page} editing={sheet === "edit"} onClose={() => setSheet(null)} />}
    </section>
  );
}
