import { t } from "@lingui/core/macro";
import { acceptLanguage } from "../i18n/language";
import { noteSent } from "./ownChanges";
import { changedElsewhere, clearApiSession, isLeaving, readApiSession } from "./session";
import type { MemoryApiError } from "./types";

/**
 * Where Memory answers. "/" is Paper's own address, which the Caddyfile passes on to Memory: to any other address a
 * browser first asks for permission, one more trip before nearly every request.
 */
export function apiBaseUrl(configured: string | undefined, own: string | undefined): string {
  const address = configured?.trim() || "http://localhost:8794";
  return (address === "/" && own ? own : address).replace(/\/+$/, "");
}

export const API_BASE_URL = apiBaseUrl(import.meta.env.VITE_API_BASE_URL, globalThis.window?.location?.origin);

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

/** Changes still on their way to Memory: leaving the page would cut them off. */
const underWay = new Set<Promise<unknown>>();

/** Resolves once the changes under way are answered, or after `ms`. */
export async function changesSent(ms: number): Promise<void> {
  if (!underWay.size) return;
  await Promise.race([Promise.allSettled([...underWay]), new Promise((resolve) => setTimeout(resolve, ms))]);
}

type Options = {
  /** Sent without the signed-in account, as for another account's sign-in. */
  signedOut?: boolean;
};

export function apiRequest<T>(path: string, init: RequestInit = {}, options: Options = {}): Promise<T> {
  const request = send<T>(path, init, options);
  if ((init.method ?? "GET").toUpperCase() !== "GET") {
    underWay.add(request);
    const done = () => void underWay.delete(request);
    request.then(done, done);
  }
  return request;
}

async function send<T>(path: string, init: RequestInit, { signedOut = false }: Options): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("Accept-Language", acceptLanguage());
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");

  const session = signedOut ? null : readApiSession();
  if (!signedOut && (isLeaving() || (session && changedElsewhere()))) {
    throw new MemoryApiRequestError(t`Another account is open in Paper now. Go back to this one to carry on.`, 409, "ACCOUNT_CHANGED");
  }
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
    // Only the session it was sent with: another account may be shown by the time this is answered.
    if (response.status === 401 && session && path !== "signin" && path !== "signup" && readApiSession()?.token === session.token) clearApiSession();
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
