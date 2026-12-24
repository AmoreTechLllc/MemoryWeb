import { clearApiSession, readApiSession } from "./session";
import type { MemoryApiError } from "./types";

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL?.trim() || "http://localhost:8794").replace(/\/+$/, "");

/** Sent after a block, mute, filter, list or label setting changed: what was loaded before may show what is hidden now. */
export const MODERATION_CHANGED_EVENT = "paper:moderation-changed";

export class MemoryApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: MemoryApiError["details"];

  constructor(message: string, status: number, code: string, details?: MemoryApiError["details"]) {
    super(message);
    this.name = "MemoryApiRequestError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * A long-lived GET to Memory, read as a stream (text/event-stream). EventSource can't send the session, so this is
 * a fetch with it. The response is returned as it comes; the caller reads its body.
 */
export async function apiStream(path: string, signal: AbortSignal): Promise<Response> {
  const headers = new Headers({ Accept: "text/event-stream" });
  const session = readApiSession();
  if (session) headers.set("Authorization", `Bearer ${session.token}`);
  return fetch(`${API_BASE_URL}/v1/${path.replace(/^\/+/, "")}`, { headers, signal, cache: "no-store" });
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");

  const session = readApiSession();
  if (session) headers.set("Authorization", `Bearer ${session.token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/v1/${path.replace(/^\/+/, "")}`, { ...init, headers });
  } catch {
    throw new MemoryApiRequestError(
      `Could not reach the Memory API at ${API_BASE_URL}. Check that the API is running and the address is correct.`,
      0,
      "API_UNREACHABLE",
    );
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const error = (body as { error?: MemoryApiError } | null)?.error;
    if (response.status === 401 && session && path !== "signin" && path !== "signup") clearApiSession();
    throw new MemoryApiRequestError(
      error?.message ?? `The Memory API returned an error (${response.status}).`,
      response.status,
      error?.code ?? "API_ERROR",
      error?.details,
    );
  }

  if (path.startsWith("at/moderation/") && (init.method ?? "GET").toUpperCase() !== "GET" && typeof window !== "undefined") {
    window.dispatchEvent(new Event(MODERATION_CHANGED_EVENT));
  }
  return body as T;
}
