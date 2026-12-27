import { t } from "@lingui/core/macro";
import { acceptLanguage } from "../i18n/language";
import { noteSent } from "./ownChanges";
import { clearApiSession, readApiSession } from "./session";
import type { MemoryApiError } from "./types";

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL?.trim() || "http://localhost:8794").replace(/\/+$/, "");

/** Sent after a block, mute, filter, list or label setting changed: what was loaded before may show what is hidden now. */
export const MODERATION_CHANGED_EVENT = "paper:moderation-changed";

/** Sent when the Pod refused something because the person hasn't given Memory that right yet: only they can, on their Pod. */
export const RIGHT_MISSING_EVENT = "paper:right-missing";
export const RIGHT_MISSING = "APP_RIGHT_MISSING";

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

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("Accept-Language", acceptLanguage());
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");

  const session = readApiSession();
  if (session) headers.set("Authorization", `Bearer ${session.token}`);

  noteSent(path, init);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/v1/${path.replace(/^\/+/, "")}`, { ...init, headers });
  } catch {
    throw new MemoryApiRequestError(
      t`Could not reach the Memory API at ${API_BASE_URL}. Check that the API is running and the address is correct.`,
      0,
      "API_UNREACHABLE",
    );
  }

  noteSent(path, init);
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const error = (body as { error?: MemoryApiError } | null)?.error;
    if (response.status === 401 && session && path !== "signin" && path !== "signup") clearApiSession();
    if (error?.code === RIGHT_MISSING && typeof window !== "undefined") window.dispatchEvent(new Event(RIGHT_MISSING_EVENT));
    throw new MemoryApiRequestError(
      error?.message ?? t`The Memory API returned an error (${response.status}).`,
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
