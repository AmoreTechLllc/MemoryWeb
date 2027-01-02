import { t } from "@lingui/core/macro";
import { API_BASE_URL, apiRequest } from "./client";
import { forgetOwnAi } from "../ai/ownAi";
import { forgetOwnTranslation } from "../translation/ownService";
import { dropWaiting, nextAccount } from "../deviceAccounts";
import { clearApiSession, readApiSession, saveApiSession } from "./session";
import type { MemoryApiSession, MemoryApiUser } from "./types";

const PROVIDER_ENDPOINT = import.meta.env.VITE_PROVIDER_ENDPOINT?.trim() || "http://localhost:3000";

/** Where the Pod provider sends the browser back after its own sign-in page. */
export const POD_SIGN_IN_CALLBACK_PATH = "/auth/callback";
/** Where a Pod's Apps page opens Paper: it signs the person in with that Pod right away. */
export const POD_LAUNCH_PATH = "/auth/launch";
const TRANSACTION_KEY = "paper-pod-sign-in";

type PodSignInTransaction = {
  state: string;
  codeVerifier: string;
  providerEndpoint: string;
  redirectUri: string;
  clientId: string;
  /** True when this was the Pod's sign-up page, so onboarding carries on for the new account. */
  signup: boolean;
  /** True when Paper was opened from the Pod's Apps page, so it goes straight in afterwards. */
  launch?: boolean;
  /** True when an account was being added beside the one that is signed in. */
  add?: boolean;
};

function randomString() {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

async function sha256Base64Url(input: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return base64Url(new Uint8Array(digest));
}

function base64Url(bytes: Uint8Array) {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function isLocalHost(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

/**
 * Signs in the way every ActivityPods app does: the user enters their password on
 * their Pod provider's own page (Solid-OIDC with PKCE), never in Paper or Memory.
 * With signup, the provider shows its own sign-up form instead, and the new account is signed in.
 * This leaves the page; finishPodSignIn completes it when the provider sends the browser back.
 */
export async function beginPodSignIn(options: { signup?: boolean; launch?: boolean; add?: boolean } = {}): Promise<void> {
  const redirectUri = new URL(POD_SIGN_IN_CALLBACK_PATH, window.location.origin).toString();
  const state = randomString();
  const codeVerifier = randomString();
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const prepared = await apiRequest<{ authorizationUrl: string; clientId: string }>("oidc-auth/callback", {
    method: "POST",
    body: JSON.stringify({ providerEndpoint: PROVIDER_ENDPOINT, redirectUri, state, codeChallenge, signup: options.signup === true }),
  }, { signedOut: true });
  const target = new URL(prepared.authorizationUrl);
  if (target.protocol !== "https:" && !(target.protocol === "http:" && isLocalHost(target.hostname))) {
    throw new Error(t`The Pod provider's sign-in page isn't on a secure address.`);
  }
  const transaction: PodSignInTransaction = {
    state,
    codeVerifier,
    providerEndpoint: PROVIDER_ENDPOINT,
    redirectUri,
    clientId: prepared.clientId,
    signup: options.signup === true,
    launch: options.launch === true,
    add: options.add === true,
  };
  sessionStorage.setItem(TRANSACTION_KEY, JSON.stringify(transaction));
  window.location.assign(target.toString());
}

/** True when this page load is the Pod provider sending the browser back after its sign-in page. */
export function isPodSignInCallback(location: Location = window.location) {
  if (location.pathname.replace(/\/+$/, "") !== POD_SIGN_IN_CALLBACK_PATH) return false;
  const params = new URLSearchParams(location.search);
  return params.has("code") || params.has("error");
}

/**
 * True when this page load is a Pod's Apps page opening Paper (OpenID Connect's third-party initiated login). Paper
 * signs in with its own provider only, so a launch that names another one opens the welcome screens as usual.
 */
export function isPodLaunch(location: Pick<Location, "pathname" | "search"> = window.location) {
  if (location.pathname.replace(/\/+$/, "") !== POD_LAUNCH_PATH) return false;
  const issuer = new URLSearchParams(location.search).get("iss");
  if (!issuer) return true;
  try {
    return new URL(issuer).origin === new URL(PROVIDER_ENDPOINT).origin;
  } catch {
    return false;
  }
}

/** Leaves the callback address so a reload doesn't try to use the same sign-in code twice. */
export function leavePodSignInCallback() {
  window.history.replaceState(null, "", "/");
}

function expiresAtOf(token: string): string {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: number };
    if (typeof payload.exp === "number") return new Date(payload.exp * 1000).toISOString();
  } catch {
    // Fall through: a token without a readable expiry lasts the API's default session length.
  }
  return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
}

/** Completes a Pod sign-in from the provider's answer in the address bar and returns the Memory session. */
export async function finishPodSignIn(search: string = window.location.search): Promise<{ session: MemoryApiSession; signup: boolean; launch: boolean; add: boolean }> {
  const params = new URLSearchParams(search);
  const raw = sessionStorage.getItem(TRANSACTION_KEY);
  sessionStorage.removeItem(TRANSACTION_KEY);
  const error = params.get("error");
  if (error) throw new Error(params.get("error_description") || t`Your Pod didn't finish the sign-in.`);
  const code = params.get("code");
  const state = params.get("state");
  if (!code || !state) throw new Error(t`Your Pod's answer was missing its sign-in code.`);
  let transaction: PodSignInTransaction | null;
  try {
    transaction = raw ? (JSON.parse(raw) as PodSignInTransaction) : null;
  } catch {
    transaction = null;
  }
  // The state must match the sign-in this tab started, so another site can't sign this browser in as someone else.
  if (!transaction || transaction.state !== state) {
    throw new Error(t`This sign-in wasn't started from this tab. Please sign in again.`);
  }
  const result = await apiRequest<{ token: string; expiresAt?: string; user: MemoryApiUser }>("oidc-auth/callback", {
    method: "POST",
    body: JSON.stringify({
      providerEndpoint: transaction.providerEndpoint,
      redirectUri: transaction.redirectUri,
      clientId: transaction.clientId,
      code,
      codeVerifier: transaction.codeVerifier,
    }),
  // Without the account that is signed in: Memory isn't told that the same person has both.
  }, { signedOut: true });
  if (!result?.token || !result.user) throw new Error(t`Memory couldn't start your session. Please sign in again.`);
  return {
    session: { token: result.token, expiresAt: result.expiresAt ?? expiresAtOf(result.token), user: result.user },
    signup: transaction.signup === true,
    launch: transaction.launch === true,
    add: transaction.add === true,
  };
}

const forgetKeys = (webId?: string) => {
  void forgetOwnAi(webId);
  void forgetOwnTranslation(webId);
};

/** Ends a sign-in at Memory. Goes out even if the page is left right after. */
async function endSession({ token }: MemoryApiSession) {
  await fetch(`${API_BASE_URL}/v1/logout`, { method: "POST", headers: { Accept: "application/json", Authorization: `Bearer ${token}` }, keepalive: true });
}

/**
 * Signs out the account that is shown; with `all`, every account on this device. Resolves once Memory has answered: the
 * sign-in is gone from this device at once.
 */
export async function signOut({ all = false }: { all?: boolean } = {}) {
  const session = readApiSession();
  const waiting = all ? dropWaiting() : [];
  // A waiting account keeps its own key for a service; with nobody left, a shared computer keeps nobody's.
  const whose = !all && nextAccount() ? session?.user.webId : undefined;
  clearApiSession();
  // At once, as Memory may take long to answer; and again below, after what was under way.
  forgetKeys(whose);
  try {
    await Promise.all([...(session ? [session] : []), ...waiting].map(endSession));
  } finally {
    forgetKeys(whose);
  }
}

const REFRESH_EVERY_MS = 60_000;
/** What the stored user keeps from Memory's answer; anything else it sends is left out. */
const USER_FIELDS = ["name", "email", "webId", "providerEndpoint", "atprotoDid", "atprotoHandle"] as const;
let lastRefresh = 0;
let refreshing: Promise<boolean> | null = null;

/**
 * Picks up what changed on the signed-in account since sign-in (its Bluesky DID and handle are often linked only
 * after sign-up) and saves it into the stored session. Asks Memory at most once a minute; true when the stored
 * user changed. A session that was replaced or ended meanwhile is left as it is.
 */
export function refreshSignedInUser({ force = false }: { force?: boolean } = {}): Promise<boolean> {
  if (refreshing) return refreshing;
  const before = readApiSession();
  if (!before) return Promise.resolve(false);
  if (!force && Date.now() - lastRefresh < REFRESH_EVERY_MS) return Promise.resolve(false);
  lastRefresh = Date.now();
  refreshing = (async () => {
    try {
      const result = await apiRequest<{ user?: MemoryApiUser }>("session");
      const now = readApiSession();
      if (!result?.user || !now || now.token !== before.token || result.user.id !== now.user.id) return false;
      const user: MemoryApiUser = { ...now.user };
      for (const key of USER_FIELDS) {
        const value = (result.user as Record<string, unknown>)[key];
        const nullable = key === "atprotoDid" || key === "atprotoHandle";
        if ((typeof value === "string" && value) || (nullable && value === null)) (user as Record<string, unknown>)[key] = value;
      }
      if (JSON.stringify(user) === JSON.stringify(now.user)) return false;
      saveApiSession({ ...now, user });
      return true;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}
