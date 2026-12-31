import { t } from "@lingui/core/macro";
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "./client";
import { FEEDS_STALE_EVENT } from "./feed";
import { readApiSession, subscribeToSession } from "./session";
import type { MemoryApiSession } from "./types";

export type ActivityProfile = Record<string, unknown>;

const profileRequests = new Map<string, Promise<ActivityProfile>>();

function requestProfile(session: MemoryApiSession) {
  const cached = profileRequests.get(session.token);
  if (cached) return cached;

  const request = apiRequest<ActivityProfile>("profile").catch((error: unknown) => {
    profileRequests.delete(session.token);
    throw error;
  });
  profileRequests.set(session.token, request);
  return request;
}

export type ProfileCounts = { posts?: number | null; followers: number | null; following: number | null };

// The actor document only links its outbox, followers and following collections; Memory reads their totals on the Pod.
const countRequests = new Map<string, Promise<ProfileCounts>>();

// A post made or deleted, or a follow, changes the counts. Registered before any page's own listener, so every page
// that reads them again after the same event shares one request.
if (typeof window !== "undefined") window.addEventListener(FEEDS_STALE_EVENT, () => countRequests.clear());

function requestCounts(session: MemoryApiSession) {
  const cached = countRequests.get(session.token);
  if (cached) return cached;
  const request = apiRequest<ProfileCounts>("profile/counts").catch((error: unknown) => {
    if (countRequests.get(session.token) === request) countRequests.delete(session.token);
    throw error;
  });
  countRequests.set(session.token, request);
  return request;
}

/** Shows the account's counts now and again whenever they may have changed, until the returned function is called. */
export function watchProfileCounts(session: MemoryApiSession, show: (counts: ProfileCounts) => void) {
  let watching = true;
  const read = () => {
    const request = requestCounts(session);
    void request
      .then((counts) => {
        // An answer from before the last change never replaces the one after it.
        if (watching && countRequests.get(session.token) === request) show(counts);
      })
      .catch(() => {
        // The counts stay as they were until the next read.
      });
  };
  read();
  window.addEventListener("paper:profile-updated", read);
  window.addEventListener(FEEDS_STALE_EVENT, read);
  return () => {
    watching = false;
    window.removeEventListener("paper:profile-updated", read);
    window.removeEventListener(FEEDS_STALE_EVENT, read);
  };
}

export function invalidateCurrentProfile() {
  const session = readApiSession();
  if (session) {
    profileRequests.delete(session.token);
    countRequests.delete(session.token);
  }
  window.dispatchEvent(new Event("paper:profile-updated"));
}

export function actorText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) return actorText(value[0]);
  if (!value || typeof value !== "object") return "";

  const record = value as Record<string, unknown>;
  return actorText(record.value ?? record["@value"] ?? record.en ?? record.und);
}

export function actorImageUrl(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined;
  if (Array.isArray(value)) return actorImageUrl(value[0]);
  if (!value || typeof value !== "object") return undefined;

  const record = value as Record<string, unknown>;
  return actorImageUrl(record.url ?? record.href ?? record.id ?? record["@id"]);
}

/** How a profile picture is described, by its `name` or `summary`. */
export function actorImageAlt(value: unknown): string {
  if (Array.isArray(value)) return actorImageAlt(value[0]);
  if (!value || typeof value !== "object") return "";
  const image = value as Record<string, unknown>;
  return actorText(image.name) || actorText(image.summary);
}

/** The picture with this description, or without one; everything else about it stays. */
export function withImageAlt(value: unknown, alt: string): unknown {
  const url = actorImageUrl(value);
  if (!url) return value;
  const image = Array.isArray(value) ? value[0] : value;
  const rest = typeof image === "string" ? { type: t`Image`, url } : Object.fromEntries(Object.entries(image as Record<string, unknown>).filter(([key]) => key !== "name" && key !== "summary"));
  return alt.trim() ? { ...rest, name: alt.trim() } : rest;
}

export function actorCount(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (!value || typeof value !== "object") return null;

  const count = (value as Record<string, unknown>).totalItems;
  return typeof count === "number" && Number.isFinite(count) ? count : null;
}

export function formatProfileHandle(value: string) {
  const handle = value.trim();
  return handle ? (handle.startsWith("@") ? handle : `@${handle}`) : "";
}

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function sessionUsername(session: MemoryApiSession) {
  try {
    const segments = new URL(session.user.webId).pathname.split("/").filter(Boolean);
    const username = decodeURIComponent(segments.at(-1) ?? "");
    if (username && !isEmail(username)) return username;
  } catch {
    // Fall back to the account name returned with the session.
  }
  return isEmail(session.user.name) ? "" : session.user.name;
}

export function currentProfileHandle(profile: ActivityProfile | null, session: MemoryApiSession) {
  const preferredUsername = actorText(profile?.preferredUsername);
  if (preferredUsername && !isEmail(preferredUsername)) return formatProfileHandle(preferredUsername);
  return formatProfileHandle(sessionUsername(session));
}

/** The handle with the server it is on, as others see it and find the account by. */
export function fullProfileHandle(profile: ActivityProfile | null, session: MemoryApiSession) {
  const handle = currentProfileHandle(profile, session);
  if (!handle || handle.includes("@", 1)) return handle;
  for (const address of [session.user.providerEndpoint, session.user.webId]) {
    try {
      return `${handle}@${new URL(address).host}`;
    } catch {
      // Not an address: try the next.
    }
  }
  return handle;
}

export function currentProfileName(profile: ActivityProfile | null, session: MemoryApiSession) {
  const profileName = actorText(profile?.name);
  if (profileName && !isEmail(profileName)) return profileName;

  const username = actorText(profile?.preferredUsername) || sessionUsername(session);
  if (!username) return t`Your profile`;
  const firstName = username.replace(/^@/, "").split("@")[0].split(/[.\-_]/)[0];
  return firstName ? firstName.charAt(0).toLocaleUpperCase() + firstName.slice(1) : t`Your profile`;
}

type ProfileLoad = { token: string; profile: ActivityProfile | null; loading: boolean; error: boolean };
type CountsLoad = { token: string; counts: ProfileCounts };

export function useCurrentProfile() {
  const [session, setSession] = useState(() => readApiSession());
  const [load, setLoad] = useState<ProfileLoad | null>(null);
  const [countsLoad, setCountsLoad] = useState<CountsLoad | null>(null);

  // Follow sign-in and sign-out after mount (the Pod sign-in callback saves the session while the
  // shell is already on screen), so the drawer and tab bar never keep showing the wrong account.
  useEffect(() => {
    const sync = () => {
      setSession((current) => {
        const next = readApiSession();
        return current?.token === next?.token ? current : next;
      });
    };
    return subscribeToSession(sync);
  }, []);

  useEffect(() => {
    if (!session) return;
    const token = session.token;
    let active = true;

    const fetchProfile = () => {
      setLoad((current) => ({
        token,
        profile: current?.token === token ? current.profile : null,
        loading: true,
        error: false,
      }));
      void requestProfile(session)
        .then((result) => {
          if (active) setLoad({ token, profile: result, loading: false, error: false });
        })
        .catch(() => {
          if (active) setLoad((current) => ({ token, profile: current?.token === token ? current.profile : null, loading: false, error: true }));
        });
    };

    fetchProfile();
    window.addEventListener("paper:profile-updated", fetchProfile);
    return () => {
      active = false;
      window.removeEventListener("paper:profile-updated", fetchProfile);
    };
  }, [session]);

  useEffect(() => {
    if (!session) return;
    return watchProfileCounts(session, (counts) => setCountsLoad({ token: session.token, counts }));
  }, [session]);

  // A load that belongs to an earlier account is never shown for the current one.
  const current = session && load?.token === session.token ? load : null;
  const profile = current?.profile ?? null;
  const loading = session ? current?.loading ?? true : false;
  const error = current?.error ?? false;
  const setProfile = useCallback((next: ActivityProfile | null) => {
    if (!session) return;
    setLoad({ token: session.token, profile: next, loading: false, error: false });
  }, [session]);

  const counts = session && countsLoad?.token === session.token ? countsLoad.counts : null;

  return { session, profile, setProfile, loading, error, counts };
}

/** `change`: the new fields, or what makes them from the profile as it is now. */
export async function updateCurrentProfile(change: ActivityProfile | ((current: ActivityProfile) => ActivityProfile)) {
  const session = readApiSession();
  if (!session) throw new Error(t`Sign in before updating your profile.`);
  // The Pod takes a whole profile. The one read when Paper opened may be from before a new photo, so it is read again.
  profileRequests.delete(session.token);
  const currentProfile = await requestProfile(session);
  const updated = await apiRequest<ActivityProfile>("profile", {
    method: "PUT",
    body: JSON.stringify({ actor: { ...currentProfile, ...(typeof change === "function" ? change(currentProfile) : change) } }),
  });
  invalidateCurrentProfile();
  return updated;
}
