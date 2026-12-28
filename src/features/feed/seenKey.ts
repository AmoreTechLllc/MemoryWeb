import type { Mate } from "../../lib/api/types";

/** What was seen: a person's stories up to the newest one, so a newer one is new again. */
export const seenKey = (mate: Mate) => `${mate.id} ${mate.frames.at(-1)?.at ?? ""}`;
