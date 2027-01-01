import { t } from "@lingui/core/macro";
import { useMemo } from "react";
import { useSettingEnabled } from "./settings";
import { labelDescription, labelerDisplayName, labelName, useContentLabelSettings, useLabelerDefinitions } from "./api/contentLabels";
import type { ContentSafetyFields, ModerationReason, PostLabel } from "./api/types";

/**
 * Whether content warnings open on arrival and media marked sensitive is veiled. Signed in, the Pod's settings
 * (sensitive media Warn or Hide veils, Off shows); before they are read, Memory's answer for the post. Signed out,
 * this device's switches (the sample posts).
 */
export function useWarningDisplay(post: ContentSafetyFields & { sensitive?: boolean }) {
  const { signedIn, settings } = useContentLabelSettings();
  const localExpand = useSettingEnabled("expand-cw");
  const localReveal = useSettingEnabled("reveal-media");
  const revealSpoilers = useSettingEnabled("reveal-spoilers");
  if (!signedIn) return { expandWarnings: localExpand, veilSensitive: Boolean(post.sensitive) && !localReveal, revealSpoilers };
  return {
    expandWarnings: settings ? settings.expandContentWarnings : post.cwExpanded === true,
    veilSensitive: Boolean(post.sensitive) && (settings ? settings.sensitiveMedia !== "off" : post.sensitiveVeiled !== false),
    revealSpoilers,
  };
}

/** A label's name, description and labeler, from the labeler's own definitions where it gives them. */
export function useLabelText(reason: ModerationReason, labels?: PostLabel[]) {
  const { settings } = useContentLabelSettings();
  const labeler = reason.kind === "self-label" ? null : reason.labeler ?? null;
  const dids = useMemo(() => {
    const subscribed = settings?.labelers.map((item) => item.did) ?? [];
    return labeler && !subscribed.includes(labeler) ? [...subscribed, labeler] : subscribed.length ? subscribed : labeler ? [labeler] : [];
  }, [settings, labeler]);
  const { byDid } = useLabelerDefinitions(dids);
  const value = reason.label ?? "";
  const definition = labeler ? byDid.get(labeler)?.definitions.find((item) => item.identifier === value) ?? null : null;
  const given = labels?.find((item) => item.val === value && (!labeler || item.src === labeler));
  const by = reason.kind === "self-label" ? t`the author` : labeler ? labelerDisplayName(labeler, settings, reason.labelerName ?? given?.labelerName ?? byDid.get(labeler)?.profile?.name) : t`a labeler`;
  return {
    name: labelName(value, definition, given?.name),
    description: labelDescription(value, definition),
    by,
    labeler,
    definition,
    severity: definition?.severity ?? reason.severity ?? "alert",
  };
}

