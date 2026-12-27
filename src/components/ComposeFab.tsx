import { t } from "@lingui/core/macro";
import Icon from "./ui/Icon";
import { useBarsHidden } from "../lib/barScroll";
import { go } from "../lib/nav";
import type { Platform } from "../lib/platform";
import { useSideRail } from "../lib/sideRail";

/** New post, on Home and on your own profile. The composer opens on top of the page it was opened from, and goes back to it. */
export default function ComposeFab({ platform }: { platform: Platform }) {
  const ios = platform === "ios";
  const hidden = useBarsHidden();
  const rail = useSideRail();

  // iPhone: round glass button in the accent colour. Android: rounded square with a shadow.
  const look = ios
    ? "right-5 bottom-[calc(96px+env(safe-area-inset-bottom))] h-[50px] w-[50px] rounded-full border border-white/35 bg-[color-mix(in_oklab,var(--accent)_84%,transparent)] backdrop-blur-[9px] backdrop-saturate-[1.9] shadow-[0_6px_18px_rgba(20,16,12,.18),inset_0_1px_0_rgba(255,255,255,.35)]"
    : "right-4 bottom-[calc(80px+env(safe-area-inset-bottom))] h-14 w-14 rounded-2xl bg-accent shadow-[0_3px_8px_rgba(20,16,12,.2),0_1px_3px_rgba(0,0,0,.14)]";

  // On iPhone Duo the button is in the strip at the side, with the tabs.
  if (rail) return null;

  return (
    <div className="app-compose-fab-anchor pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto h-0 max-w-[480px]">
      <button
        onClick={() => go("/compose/")}
        aria-label={t`New post`}
        tabIndex={hidden ? -1 : 0}
        className={`absolute grid place-items-center text-[#fffefb] transition-[transform,opacity] duration-[400ms] active:scale-95 ${look} ${
          hidden
            ? "pointer-events-none translate-y-6 scale-75 opacity-0"
            : "pointer-events-auto"
        }`}
      >
        <Icon name="pencil-simple-line" size={20} />
      </button>
    </div>
  );
}
