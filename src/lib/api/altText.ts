import { apiRequest } from "./client";

/** What writes a first version of an alt text: `own` is false when the picture leaves the person's Pod server. */
export type AltTextModel = { name: string; url: string; own: boolean };
export type AltTextKind = "picture" | "gif" | "video";

/** Null where the Pod has no such model. Asking also lets a model that sleeps get ready. */
export const altTextModel = async (signal: AbortSignal): Promise<AltTextModel | null> =>
  (await apiRequest<{ model: AltTextModel | null }>("media/alt-text", { signal })).model;

/** `pictures` are small JPEG files in base64: the picture itself, or moments of a video in their order. Nothing of it is kept. */
export const writeAltText = async (kind: AltTextKind, pictures: string[], language: string, signal: AbortSignal): Promise<string> =>
  (await apiRequest<{ text: string }>("media/alt-text", { method: "POST", body: JSON.stringify({ kind, pictures, language }), signal })).text;
