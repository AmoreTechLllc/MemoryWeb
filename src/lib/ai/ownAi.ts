import { ownKeyStore, within, type KeyState } from "../ownKey";
import { harmIn, readOwnAi, tryOwnAi, type AiDetails, type AiServiceId, type HarmKind, type OwnAi } from "./service";

/** The setting that turns the look at posts off (lib/settings.ts); on once there is a service. */
export const CHECK_OFF = "ai-check-off";

/** A post waits this long at most. */
const CHECK_MS = 6_000;

/** The service in use, without its key. */
export type AiInUse = { service: AiServiceId; url: string | null; model: string | null };
export type AiState = KeyState<AiInUse>;

/** A person's own AI key: on their devices, and out of reach of whoever runs their Pod (../ownKey.ts). */
const keys = ownKeyStore<OwnAi, AiInUse>({
  database: "paper-ai",
  label: "own-ai",
  item: "settings:ai",
  inUse: ({ service, url, model }) => ({ service, url, model }),
});

export const { use: useOwnAi, read: readOwnAiState, remove: removeOwnAi, forget: forgetOwnAi } = keys;

/** Tries the service from this device, then keeps it. Throws an AiError that says what to put right. */
export const saveOwnAi = (details: AiDetails): Promise<AiState> => keys.save(async () => tryOwnAi(readOwnAi(details)));

/** What a post may come across as, by the person's own service. Nothing when it fails or takes long: it never holds a post up. */
export async function readBeforePosting(text: string): Promise<{ service: AiServiceId; kinds: HarmKind[] } | null> {
  const look = async () => {
    const own = await keys.open();
    return own ? { service: own.service, kinds: await harmIn(own, text, CHECK_MS) } : null;
  };
  return within(CHECK_MS, look()).catch(() => null);
}
