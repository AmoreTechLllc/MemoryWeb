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
  /** Follow the hashtags of newly picked interests on the Pod; send true only after the person said yes. */
  followInterestHashtags?: boolean;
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

/** An interest onboarding offers, with the hashtags following it brings in. */
export type Interest = { id: string; label: string; tags: string[] };

export type FollowSuggestion = {
  protocol: "ap" | "at";
  /** null for an account Memory can't follow yet (an ATProto account without an ActivityPub address). */
  actorUri: string | null;
  did: string | null;
  handle: string | null;
  name: string | null;
  avatarUrl: string | null;
  note: string | null;
  reason: "featured_tag" | "posts_tag" | "popular" | "directory";
  tags: string[];
};

/** A suggestion that POST /follows can follow. */
export type FollowableSuggestion = FollowSuggestion & { actorUri: string };

export async function fetchInterests() {
  const result = await apiRequest<{ interests: Interest[] }>("onboarding/interests");
  return result.interests;
}

/** Where onboarding stands: the Pod provider's email proof (null when it didn't answer) and the saved choices. */
export function fetchOnboardingStatus() {
  return apiRequest<{ email: EmailVerification | null; preferences: unknown }>("onboarding");
}

export function sendEmailCode() {
  return apiRequest<EmailVerification>("onboarding/email/send", { method: "POST", body: JSON.stringify({}) });
}

export function confirmEmailCode(code: string) {
  return apiRequest<EmailVerification>("onboarding/email/confirm", { method: "POST", body: JSON.stringify({ code }) });
}

export function saveOnboardingPreferences(preferences: OnboardingPreferences) {
  // hashtagsFollowed: true when the interests' hashtags were followed, false when the Pod didn't take them
  // (the next save with the yes tries again), null when there were none to follow.
  return apiRequest<OnboardingPreferences & { completedAt: string | null; hashtagsFollowed?: boolean | null }>("onboarding/preferences", {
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
  // Following an ATProto-only account from Memory isn't built yet, so only followable accounts are offered.
  return result.accounts.filter((account): account is FollowableSuggestion => Boolean(account.actorUri));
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
