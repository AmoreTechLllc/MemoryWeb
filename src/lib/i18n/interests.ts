import { i18n, type MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

// Memory names its topics in English; these are the same topics by id.
const TOPICS: Record<string, MessageDescriptor> = {
  photography: msg`Photography`, science: msg`Science`, books: msg`Books & Literature`, "tv-film": msg`TV & Film`, music: msg`Music`,
  sports: msg`Sports`, food: msg`Food`, climate: msg`Climate`, design: msg`Design`, politics: msg`Politics`, art: msg`Art`, tech: msg`Tech`,
  parenting: msg`Parenting`, ai: msg`AI`, "world-news": msg`World News`, "console-gaming": msg`Console Gaming`, "pc-gaming": msg`PC Gaming`,
  "open-source": msg`Open Source`, entertainment: msg`Entertainment`, fashion: msg`Fashion`, travel: msg`Leisure & Travel`, fitness: msg`Fitness`,
  "mental-health": msg`Mental Health`, "pets-wildlife": msg`Pets & Wildlife`, academia: msg`Academia`, "business-finance": msg`Business & Finance`,
  "cars-evs": msg`Cars & EVs`, "crafts-diy": msg`Crafts & DIY`, history: msg`History`, beauty: msg`Beauty`, "social-media": msg`Social Media`,
  "open-social-web": msg`Open Social Web`,
};

/** A topic's name in the reader's language; one Paper doesn't know yet, or a name like NBA, as Memory gives it. */
export const topicName = (topic: { id: string; label: string }): string => (Object.hasOwn(TOPICS, topic.id) ? i18n._(TOPICS[topic.id]) : topic.label);
