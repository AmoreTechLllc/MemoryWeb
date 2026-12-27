import { useEffect, useState } from "react";
import { apiRequest, MemoryApiRequestError, RIGHT_MISSING_EVENT } from "./client";
import { readApiSession, subscribeToSession } from "./session";

/**
 * Memory is an ActivityPods app: each Pod registers it and grants it its access needs, and Memory then
 * subscribes to the Pod's inbox. Paper asks Memory to do this once per sign-in, as the Memory web app does.
 * Where the Pod needs the person's own approval (a new account, or new permissions), Paper offers the
 * Pod's own approval page, and the Pod sends the browser back to Paper afterwards.
 */

type MemoryAppStatus = {
  installed?: boolean;
  upgradeNeeded?: boolean;
  hasInboxWebhook?: boolean;
  authorizeUrl?: string | null;
};

/**
 * Where the person can give a right that their Pod refused something for. "approve" is the Pod's approval page, while
 * it waits for an answer; "settings" is their apps on the Pod, for a right they left out when they approved.
 */
export type RightsPage = { page: "approve" | "settings"; url: string };

/** The account whose approval prompt was set aside for this visit. */
const APPROVAL_DISMISSED = "paper-memory-app-approval-dismissed";

export function safeApprovalUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value || value.length > 4096) return null;
  try {
    const url = new URL(value);
    const loopback = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]";
    if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

async function readStatus(): Promise<MemoryAppStatus> {
  return apiRequest<MemoryAppStatus>("activitypods/notifications/status");
}

async function readRightsPage(): Promise<RightsPage | null> {
  const found = await apiRequest<{ page?: unknown; url?: unknown }>("activitypods/rights-page");
  const url = safeApprovalUrl(found.url);
  return url && (found.page === "approve" || found.page === "settings") ? { page: found.page, url } : null;
}

async function bootstrap(): Promise<MemoryAppStatus | null> {
  try {
    const result = await apiRequest<{ status?: MemoryAppStatus }>("activitypods/notifications/bootstrap", { method: "POST" });
    return result.status ?? null;
  } catch (error) {
    // 409: the Pod needs the person to approve new permissions themselves.
    if (error instanceof MemoryApiRequestError && error.status === 409) return null;
    throw error;
  }
}

/**
 * Registers Memory on the signed-in account's Pod where Memory can do it itself, and answers the Pod page
 * that needs the person's approval, or null when nothing is left to approve.
 */
export async function connectMemoryApp(): Promise<string | null> {
  let status = await readStatus();
  if (!status.installed || status.upgradeNeeded || !status.hasInboxWebhook) {
    status = (await bootstrap()) ?? (await readStatus());
  }
  if (status.installed && !status.upgradeNeeded) return null;
  return safeApprovalUrl(status.authorizeUrl);
}

/**
 * Where the person can let Memory change their profile, when `error` says that their Pod doesn't yet. Null for any
 * other error, and when the page can't be read just now: the error's own words still say what to do.
 */
export async function profilePermissionPage(error: unknown): Promise<string | null> {
  if (!(error instanceof MemoryApiRequestError) || error.code !== "PROFILE_PERMISSION_NEEDED") return null;
  try {
    return (await readRightsPage())?.url ?? null;
  } catch {
    return null;
  }
}

/** Called on the callback address the Pod returns to after approval: a fresh check may ask again. */
export function markReturnedFromApproval() {
  try {
    sessionStorage.removeItem(APPROVAL_DISMISSED);
  } catch {
    // Storage can be unavailable (private mode).
  }
}

/** Gives the Pod's page for it each time the Pod refuses something because Memory hasn't been given the right to do it. */
export function onRightMissing(show: (found: RightsPage) => void): () => void {
  let active = true;
  let asking = false;
  const ask = () => {
    // Several refusals at once, as from following a whole list, are one question.
    if (asking) return;
    asking = true;
    void readRightsPage()
      .then((found) => {
        if (active && found) show(found);
      })
      .catch(() => {
        // The message beside what they did already says that it didn't go through.
      })
      .finally(() => {
        asking = false;
      });
  };
  window.addEventListener(RIGHT_MISSING_EVENT, ask);
  return () => {
    active = false;
    window.removeEventListener(RIGHT_MISSING_EVENT, ask);
  };
}

function sessionKey() {
  const session = readApiSession();
  return session ? `${session.user.id}:${session.expiresAt}` : null;
}

/** The Pod page where the person can approve Memory or give it a right, while one is needed and not set aside. */
export function useMemoryAppApproval() {
  // Keyed by account and session, never by the session token itself.
  const [token, setToken] = useState(sessionKey);
  const [approval, setApproval] = useState<(RightsPage & { token: string }) | null>(null);
  const [dismissedFor, setDismissedFor] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(APPROVAL_DISMISSED);
    } catch {
      return null;
    }
  });

  useEffect(() => subscribeToSession(() => setToken(sessionKey())), []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    void connectMemoryApp()
      .then((url) => {
        if (active) setApproval(url ? { token, page: "approve", url } : null);
      })
      .catch(() => {
        // Memory or the Pod is unreachable just now; Paper keeps working and checks again on the next sign-in.
      });
    return () => {
      active = false;
    };
  }, [token]);

  // Something the person just did was refused for want of a right: ask now, also when they set the question aside before.
  useEffect(() => {
    if (!token) return;
    return onRightMissing((found) => {
      markReturnedFromApproval();
      setDismissedFor(null);
      setApproval({ token, ...found });
    });
  }, [token]);

  const needed = token && approval?.token === token && dismissedFor !== token ? approval : null;
  const dismiss = () => {
    if (!token) return;
    setDismissedFor(token);
    try {
      sessionStorage.setItem(APPROVAL_DISMISSED, token);
    } catch {
      // Dismissed for this visit only.
    }
  };
  return { needed, dismiss };
}
