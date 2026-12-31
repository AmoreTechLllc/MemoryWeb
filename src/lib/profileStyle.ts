import { getPlatform } from "./platform";

/** The round buttons beside a profile's picture (design: Paper v3). */
export const PROFILE_BUTTON = "grid h-[38px] w-[38px] flex-none place-items-center rounded-full border border-rule bg-surface text-ink";

/** The round buttons on a banner. */
export const bannerButton = () => `grid h-9 w-9 place-items-center rounded-full text-[#fffefb] ${getPlatform() === "ios"
  ? "border border-white/[0.18] bg-white/[0.16] shadow-[inset_0_1px_0_rgba(255,255,255,.22)] backdrop-blur-[9px] backdrop-saturate-[1.9]"
  : "bg-[rgba(20,19,17,.38)] backdrop-blur-[8px]"}`;

/** How far below the top edge the banner's buttons are. */
export const bannerButtonTop = () => `calc(env(safe-area-inset-top) + ${getPlatform() === "ios" ? 54 : 38}px)`;
