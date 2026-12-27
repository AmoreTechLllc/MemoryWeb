import type { Cue } from "../webvtt";
import { API_BASE_URL, apiRequest } from "./client";

/** Captions that the account's Pod is making of a video or a voice note. */
export type CaptionsJob = { id: string; status: "waiting" | "working" | "done" | "failed"; progress: number; language: string | null; vtt: string | null };

const of = (uploadId: string) => `media/uploads/${encodeURIComponent(uploadId)}/captions`;

/** Asks for a first version, in the language that is spoken when that is known. Nothing is kept until it is saved. */
export const makeCaptions = (uploadId: string, language: string | undefined, signal: AbortSignal) =>
  apiRequest<CaptionsJob>(`${of(uploadId)}/make`, { method: "POST", body: JSON.stringify({ language }), signal });

export const captionsJob = (uploadId: string, job: string, signal: AbortSignal) =>
  apiRequest<CaptionsJob>(`${of(uploadId)}/make/${encodeURIComponent(job)}`, { signal });

/** Keeps the captions as their author left them, for the post that takes the upload. */
export const saveCaptions = (uploadId: string, captions: { language: string; automatic: boolean; cues: Cue[] }) =>
  apiRequest(of(uploadId), { method: "PUT", body: JSON.stringify(captions) });

export const dropCaptions = (uploadId: string) => apiRequest(of(uploadId), { method: "DELETE" });

const read = new Map<string, Promise<string>>();
const KEPT = 50;

/** A post's captions as WebVTT, by the path that came with the post. */
export function readCaptions(path: string): Promise<string> {
  const known = read.get(path);
  if (known) return known;
  const answer = fetch(`${API_BASE_URL}/v1${path}`).then((response) => {
    if (!response.ok) throw new Error(`status ${response.status}`);
    return response.text();
  });
  answer.catch(() => read.delete(path));
  if (read.size >= KEPT) read.delete(read.keys().next().value!);
  read.set(path, answer);
  return answer;
}
