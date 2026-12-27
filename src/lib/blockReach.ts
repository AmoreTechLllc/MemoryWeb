/** Who a block reaches: published on the networks, or kept in the account's Pod and applied by Paper only. */
import { t } from "@lingui/core/macro";
export type BlockReach = "everywhere" | "private";

/** What each choice means for one person, by the networks they are on. */
export function reachTexts(network: string): Record<BlockReach, string> {
  const fediverse = network !== "atproto";
  const bluesky = network !== "activitypub";
  const seen = [
    ...(bluesky ? [t`On Bluesky, anyone can see the block.`] : []),
    ...(fediverse ? [t`On the fediverse, their server is told.`] : []),
  ].join(" ");
  return {
    everywhere: t`Works in other apps too. ${seen}`,
    private: t`Kept in your Pod and works in Paper only. In other apps they can still see and reply to your public posts, and may guess they’re blocked.`,
  };
}
