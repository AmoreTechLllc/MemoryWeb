import { useEffect, useState } from "react";
import { apiRequest } from "./client";
import { readApiSession } from "./session";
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

export function invalidateCurrentProfile() {
  const session = readApiSession();
  if (session) profileRequests.delete(session.token);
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

export function currentProfileName(profile: ActivityProfile | null, session: MemoryApiSession) {
  const profileName = actorText(profile?.name);
  if (profileName && !isEmail(profileName)) return profileName;

  const username = actorText(profile?.preferredUsername) || sessionUsername(session);
  if (!username) return "Your profile";
  const firstName = username.replace(/^@/, "").split("@")[0].split(/[.\-_]/)[0];
  return firstName ? firstName.charAt(0).toLocaleUpperCase() + firstName.slice(1) : "Your profile";
}

export function useCurrentProfile() {
  const [session] = useState(() => readApiSession());
  const [profile, setProfile] = useState<ActivityProfile | null>(null);
  const [loading, setLoading] = useState(Boolean(session));
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!session) return;
    let active = true;

    const load = () => {
      setLoading(true);
      void requestProfile(session)
        .then((result) => {
          if (active) {
            setProfile(result);
            setError(false);
          }
        })
        .catch(() => {
          if (active) setError(true);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    load();
    window.addEventListener("paper:profile-updated", load);
    return () => {
      active = false;
      window.removeEventListener("paper:profile-updated", load);
    };
  }, [session]);

  return { session, profile, setProfile, loading, error };
}

export async function updateCurrentProfile(actor: ActivityProfile) {
  const session = readApiSession();
  if (!session) throw new Error("Sign in before updating your profile.");
  const currentProfile = await requestProfile(session);
  const updated = await apiRequest<ActivityProfile>("profile", {
    method: "PUT",
    body: JSON.stringify({ actor: { ...currentProfile, ...actor } }),
  });
  invalidateCurrentProfile();
  return updated;
}
