import { apiRequest } from "./client";

/** The email proof the Pod provider keeps for the account (the address comes back masked). */
export type EmailVerification = {
  email: string | null;
  verified: boolean;
  verifiedAt: string | null;
  sent?: boolean;
  expiresInSec?: number;
};

export type OnboardingPreferences = {
  interests: string[];
  language: string;
  regions: string[];
  notifications: { replies: boolean; followers: boolean; requests: boolean; likes: boolean };
  contentWarnings: "collapsed" | "expanded";
  reach: {
    approveFollowers: boolean;
    followBack: boolean;
    quietNewAccounts: boolean;
    followersOnlyMessages: boolean;
    allowQuotes: boolean;
  };
};

export type SafetyChoices = { sensitiveMedia: "blur" | "show" | "hide"; keywordFilters: string[] };

export type FollowSuggestion = {
  id: number;
  interest: string;
  actorUri: string;
  name: string | null;
  handle: string | null;
  avatarUrl: string | null;
  note: string | null;
};

export function sendEmailCode() {
  return apiRequest<EmailVerification>("onboarding/email/send", { method: "POST", body: JSON.stringify({}) });
}

export function confirmEmailCode(code: string) {
  return apiRequest<EmailVerification>("onboarding/email/confirm", { method: "POST", body: JSON.stringify({ code }) });
}

export function saveOnboardingPreferences(preferences: OnboardingPreferences) {
  return apiRequest<OnboardingPreferences & { completedAt: string | null }>("onboarding/preferences", {
    method: "PUT",
    body: JSON.stringify(preferences),
  });
}

export function saveSafetyChoices(choices: SafetyChoices) {
  return apiRequest<{ sensitiveMedia: string; keywordFiltersAdded: string[] }>("onboarding/safety", {
    method: "PUT",
    body: JSON.stringify(choices),
  });
}

export function completeOnboarding() {
  return apiRequest<unknown>("onboarding/complete", { method: "POST", body: JSON.stringify({}) });
}

export async function fetchFollowSuggestions(interests: string[]) {
  const query = interests.length ? `?interests=${encodeURIComponent(interests.join(","))}` : "";
  const result = await apiRequest<{ accounts: FollowSuggestion[] }>(`onboarding/suggestions${query}`);
  return result.accounts;
}

export function followActor(objectUri: string) {
  return apiRequest<{ followed: boolean }>("follows", { method: "POST", body: JSON.stringify({ objectUri }) });
}

/** Sets the profile photo (icon) or header (image): Memory puts it in the account's Pod and on the public profile. */
export function uploadProfileImage(kind: "icon" | "image", file: File) {
  const form = new FormData();
  form.append("file", file);
  return apiRequest<Record<string, unknown>>(`profile/images/${kind}`, { method: "POST", body: form });
}
