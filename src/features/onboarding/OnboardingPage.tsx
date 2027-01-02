import { openIn, saveAccountLanguage } from "../../lib/i18n/accountLanguage";
import { topicName } from "../../lib/i18n/interests";
import { currentLanguage, LANGUAGES, supported } from "../../lib/i18n/language";
import { plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "../../components/ui/Icon";
import { getPlatform } from "../../lib/platform";
import { beginPodSignIn, finishPodSignIn, isPodSignInCallback, leavePodSignInCallback } from "../../lib/api/auth";
import { readApiSession } from "../../lib/api/session";
import AccountRow from "../../components/AccountRow";
import { enterAccount, switchAccount, useOtherAccounts } from "../../lib/switchAccount";
import { enablePush, pushState, refreshPush } from "../../lib/push";
import { invalidateCurrentProfile, updateCurrentProfile } from "../../lib/api/profile";
import { markFeedsStale } from "../../lib/api/feed";
import { invalidateLabelSettings } from "../../lib/api/contentLabels";
import {
  completeOnboarding,
  confirmEmailCode,
  fetchOnboardingStatus,
  sendEmailCode,
  fetchFollowSuggestions,
  saveOnboardingPreferences,
  saveSafetyChoices,
  uploadProfileImage,
  type FollowableSuggestion,
  type OnboardingPreferences, fetchInterests, type Interest } from "../../lib/api/onboarding";
import { setSignUpKeywordFilters } from "../../lib/api/keywordFilterSync";
import { followAccount } from "../../lib/api/accounts";
import { otherAccounts } from "../../lib/deviceAccounts";
import { useTheme } from "../../theme/themeContext";
import { named } from "../../lib/i18n/named";

type Step = "cover" | "welcome" | "signin" | "verify" | "profile" | "interests" | "home" | "feed" | "safety" | "notify" | "touches" | "done";

// Paper makes and signs in Memory accounts only: one account on our Pod provider, with a WebID and
// ActivityPub actor and an ATProto DID, so it reaches both networks.
const ACCOUNT_DOMAIN = (import.meta.env.VITE_ACCOUNT_DOMAIN?.trim() || "papersns.social").replace(/^\.+|\.+$/g, "");

const languageCodes: Record<string, string> = { English: "en", "Espa\u00f1ol": "es", "Fran\u00e7ais": "fr", Deutsch: "de", "Portugu\u00eas": "pt", "日本語": "ja" };
/** The language Paper is in now, by the name it has in the list. */
const languageShown = () => LANGUAGES.find(({ code }) => code === currentLanguage())?.name ?? "English";
const regionCodes: Record<string, string> = { Europe: "europe", "North America": "north_america", "Latin America": "south_america", Asia: "asia", Africa: "africa", Oceania: "oceania" };

const helloWords = ["hello.", "bonjour.", "hola.", "ciao.", "olá.", "hallo.", "merhaba.", "hej.", "こんにちは。", "привет."];
const coverSlides = [
  { publisher: "Harbour Review", title: "The last ferry: a year on the night crossing", image: "/assets/photos/unsplash-1506905925346-21bda4d32df4.avif" },
  { publisher: "The Longshore", title: "Why the town kept its tide clock", image: "/assets/banners/paper-tideclock.avif" },
  { publisher: "Photo", title: "First frost on the allotment this morning", image: "/assets/banners/paper-frost.avif" },
  { publisher: "Field Notes", title: "Forty bus shelters, one zine", image: "/assets/banners/paper-shelters.avif" },
];
const communityRules = [
  t`Treat people as people. No harassment, threats or hate.`,
  t`Add a content warning to sensitive media and spoilers.`,
  t`No spam, scams or impersonation. Bots carry a label.`,
];


// The choices made before the Pod provider's sign-up page, kept for this tab while the browser is away.
const DRAFT_KEY = "paper-onboarding-draft";
type OnboardingDraft = {
  interests: string[];
  language: string;
  regions: string[];
  tagConsent: { key: string; follow: boolean } | null;
};

function saveOnboardingDraft(draft: OnboardingDraft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Storage may be unavailable (private mode): sign-up still works, the person picks topics again.
  }
}

function clearOnboardingDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to clear.
  }
}

function takeOnboardingDraft(): OnboardingDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    sessionStorage.removeItem(DRAFT_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<OnboardingDraft>;
    const strings = (list: unknown) => (Array.isArray(list) ? list.filter((item): item is string => typeof item === "string") : []);
    const consent = value.tagConsent;
    return {
      interests: strings(value.interests),
      language: typeof value.language === "string" ? value.language : languageShown(),
      regions: strings(value.regions),
      tagConsent: consent && typeof consent.key === "string" && typeof consent.follow === "boolean" ? { key: consent.key, follow: consent.follow } : null,
    };
  } catch {
    return null;
  }
}

export default function OnboardingPage({ onComplete, launch = false }: {
  onComplete: () => void;
  /** Opened from the Pod's Apps page: start the Pod sign-in at once. */
  launch?: boolean;
}) {
  const ios = getPlatform() === "ios";
  const { pick: themePick, setPick: setThemePick } = useTheme();
  const [step, setStep] = useState<Step>(() => (launch || otherAccounts().length ? "signin" : "cover"));
  // Signed in on this device already: one tap shows them, also when adding another one didn't work out.
  const waiting = useOtherAccounts();
  const [coverIndex, setCoverIndex] = useState(0);
  const [authBusy, setAuthBusy] = useState(launch);
  // Coming back from the Pod's page with the browser's Back button restores this page as it was left,
  // button lock included; unlock it so cancelling at the Pod never needs a reload.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setAuthBusy(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);
  const [authError, setAuthError] = useState("");
  const [profileSyncStatus, setProfileSyncStatus] = useState<"saving" | "failed" | null>(null);
  const [notificationPrompt, setNotificationPrompt] = useState(false);
  const [pushNotice, setPushNotice] = useState("");
  const [mode, setMode] = useState<"in" | "new">("in");
  const [handle, setHandle] = useState("");
  const [learnHomeOpen, setLearnHomeOpen] = useState(false);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [profilePhoto, setProfilePhoto] = useState("");
  const [profileHeader, setProfileHeader] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [headerFile, setHeaderFile] = useState<File | null>(null);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [interestOptions, setInterestOptions] = useState<Interest[] | null>(null);
  const [interestsFailed, setInterestsFailed] = useState(false);
  const [interestsAttempt, setInterestsAttempt] = useState(0);
  // The person's answer to following their interests' hashtags, for the interests they saw when asked.
  const [tagConsent, setTagConsent] = useState<{ key: string; follow: boolean } | null>(null);
  const [tagConsentOpen, setTagConsentOpen] = useState(false);
  // Where the person goes once they answer the hashtag question: on from the interests step, or on from the feed step.
  const [tagConsentFrom, setTagConsentFrom] = useState<"interests" | "feed">("interests");
  const podCallbackHandled = useRef(false);
  const launchHandled = useRef(false);
  // The email code step: the masked address the code went to, what is running, and what the person sees.
  const [code, setCode] = useState("");
  const [codeEmail, setCodeEmail] = useState("");
  const [codeBusy, setCodeBusy] = useState<"sending" | "checking" | null>(null);
  const [codeError, setCodeError] = useState("");
  const [codeNotice, setCodeNotice] = useState("");
  const [emailConfirmed, setEmailConfirmed] = useState(false);
  const codeStarted = useRef(false);
  // Preference saves run one after another, so a later choice is never overwritten by an earlier save.
  const preferenceSaves = useRef<Promise<unknown>>(Promise.resolve());
  const safetySaves = useRef<Promise<unknown>>(Promise.resolve());
  const [language, setLanguage] = useState<string>(languageShown);
  const [selectedRegions, setSelectedRegions] = useState<string[]>([]);
  const [suggestionResult, setSuggestionResult] = useState<{ key: string; accounts: FollowableSuggestion[]; failed: boolean } | null>(null);
  const [selectedPeople, setSelectedPeople] = useState<string[]>([]);
  const [followedPeople, setFollowedPeople] = useState<string[]>([]);
  const [saveNotice, setSaveNotice] = useState("");
  const [notificationPrefs, setNotificationPrefs] = useState({ replies: true, followers: true, requests: false, likes: false });
  const [mediaMode, setMediaMode] = useState<"blur" | "show" | "hide">("blur");
  const [warningMode, setWarningMode] = useState<"collapsed" | "expanded">("collapsed");
  const [keywordFilters, setKeywordFilters] = useState<string[]>([]);
  const [keywordDraft, setKeywordDraft] = useState("");
  const [safetyPrefs, setSafetyPrefs] = useState({ approveFollowers: false, followBack: true, quiet: false, directMessages: false, quotePosts: true });
  const [hello, setHello] = useState(0);
  const host = ACCOUNT_DOMAIN;
  const currentAccountHandle = handle;
  const feedFollowCount = selectedPeople.length;
  const feedLevel = feedFollowCount >= 10 ? 3 : feedFollowCount >= 4 ? 2 : feedFollowCount > 0 ? 1 : 0;
  const feedMeterLabel = [t`Empty for now`, t`Quiet`, t`Lively`, t`Busy`][feedLevel];
  const feedMeterSub = feedFollowCount ? t`About ${feedFollowCount * 4} posts a day in your timeline.` : t`Follow 10 or more to start with a lively timeline.`;
  const suggestionKey = selectedInterests.join("\n");
  // What the feed step shows comes from the answer for the current interests; an older answer is not shown.
  const currentResult = suggestionResult?.key === suggestionKey ? suggestionResult : null;
  const suggestions = currentResult?.accounts ?? [];
  const suggestionsState = !suggestionKey ? "ready" : !currentResult ? "loading" : currentResult.failed ? "failed" : "ready";
  const interestTags = [...new Set(selectedInterests.flatMap((id) => interestOptions?.find((item) => item.id === id)?.tags ?? []))];
  const answerTagConsent = (follow: boolean) => {
    setTagConsent({ key: suggestionKey, follow });
    setTagConsentOpen(false);
    if (tagConsentFrom === "feed") { followSelected(); setStep("safety"); } else setStep("home");
  };
  const canFollowAllSuggested = suggestions.some((person) => !selectedPeople.includes(person.id));

  const enterPaper = useCallback(() => {
    localStorage.setItem("paper-onboarding-complete", "yes");
    markFeedsStale();
    onComplete();
  }, [onComplete]);

  // Opened from the Pod's Apps page: on to the Pod's sign-in, which answers at once for an account it remembers.
  useEffect(() => {
    if (!launch || launchHandled.current) return;
    launchHandled.current = true;
    clearOnboardingDraft();
    beginPodSignIn({ launch: true }).catch((error) => {
      setAuthError(error instanceof Error && error.message ? error.message : t`Your Pod's sign-in page couldn't be opened. Please try again.`);
      setAuthBusy(false);
    });
  }, [launch]);

  // The Pod provider sends the browser back here with a one-time code after its own sign-in page.
  useEffect(() => {
    if (!isPodSignInCallback() || podCallbackHandled.current) return;
    podCallbackHandled.current = true;
    const search = window.location.search;
    leavePodSignInCallback();
    // The choices made before the Pod's sign-up page, used only if this sign-in started there.
    const draft = takeOnboardingDraft();
    setMode(draft ? "new" : "in");
    setStep(draft ? "home" : "signin");
    setAuthBusy(true);
    finishPodSignIn(search)
      .then(async ({ session, signup, launch: launched, add }) => {
        // Another account was shown here: Paper opens afresh as this one.
        if (await enterAccount(session, { signup })) return;
        const label = session.user.atprotoHandle || session.user.name;
        setHandle(label);
        if (signup) {
          // Back from the Pod's sign-up page: the new account confirms its email, then onboarding carries on.
          setMode("new");
          setSelectedInterests(draft?.interests ?? []);
          setLanguage(draft?.language ?? languageShown());
          setSelectedRegions(draft?.regions ?? []);
          setTagConsent(draft?.tagConsent ?? null);
          setName("");
          setStep("verify");
        } else if (launched || add) {
          // Opened from the Pod's Apps page, or the account that was shown already was picked again: nothing left to ask, so straight to the timeline.
          enterPaper();
        } else {
          setMode("in");
          setName(session.user.name || label);
          setStep("done");
        }
      })
      .catch((error) => setAuthError(error instanceof Error && error.message ? error.message : t`Could not sign in. Please try again.`))
      .finally(() => setAuthBusy(false));
  }, [enterPaper]);

  useEffect(() => {
    if (step !== "cover") return;
    const timer = window.setInterval(() => setHello((value) => (value + 1) % helloWords.length), 1900);
    return () => window.clearInterval(timer);
  }, [step]);

  useEffect(() => () => {
    if (profilePhoto) URL.revokeObjectURL(profilePhoto);
    if (profileHeader) URL.revokeObjectURL(profileHeader);
  }, [profilePhoto, profileHeader]);

  // The interests come from Memory, each standing for the hashtags it follows.
  useEffect(() => {
    if (interestOptions) return;
    let cancelled = false;
    fetchInterests()
      .then((items) => { if (!cancelled) { setInterestOptions(items); setInterestsFailed(false); } })
      .catch(() => { if (!cancelled) setInterestsFailed(true); });
    return () => { cancelled = true; };
  }, [interestOptions, interestsAttempt]);

  // Suggestions come from people who feature or post the interests' hashtags, and popular accounts, each opted in to being found.
  useEffect(() => {
    if (step !== "feed" || mode !== "new" || !suggestionKey) return;
    let cancelled = false;
    fetchFollowSuggestions(suggestionKey.split("\n"))
      .then((accounts) => { if (!cancelled) setSuggestionResult({ key: suggestionKey, accounts, failed: false }); })
      .catch(() => { if (!cancelled) setSuggestionResult({ key: suggestionKey, accounts: [], failed: true }); });
    return () => { cancelled = true; };
  }, [step, mode, suggestionKey]);

  const errorText = (error: unknown, fallback: string) => error instanceof Error && error.message ? error.message : fallback;

  // The Pod provider mails the code and records the address as proven; Memory passes both calls through.
  const sendCode = (again: boolean) => {
    setCodeBusy("sending");
    setCodeError("");
    setCodeNotice("");
    sendEmailCode()
      .then((result) => {
        if (result.email) setCodeEmail(result.email);
        if (result.verified) { setEmailConfirmed(true); setStep("profile"); return; }
        if (again) setCodeNotice(t`We sent a new code${result.email ? t` to ${result.email}` : ""}.`);
      })
      .catch((error) => setCodeError(errorText(error, t`We couldn’t send a code. Try again in a moment.`)))
      .finally(() => setCodeBusy(null));
  };
  const checkCode = (value: string) => {
    if (value.length !== 6 || codeBusy || emailConfirmed) return;
    setCodeBusy("checking");
    setCodeError("");
    setCodeNotice("");
    confirmEmailCode(value)
      .then((result) => {
        if (!result.verified) { setCodeError(t`That code didn’t work. Check it, or send a new one.`); return; }
        setEmailConfirmed(true);
        // Long enough to read "Email confirmed", as in the design.
        window.setTimeout(() => setStep((current) => (current === "verify" ? "profile" : current)), 650);
      })
      .catch((error) => { setCode(""); setCodeError(errorText(error, t`We couldn’t check the code. Try again.`)); })
      .finally(() => setCodeBusy(null));
  };
  const typeCode = (raw: string) => {
    const value = raw.replace(/\D/g, "").slice(0, 6);
    setCode(value);
    if (codeError) setCodeError("");
    if (value.length === 6) checkCode(value);
  };

  // Entering the code step sends one code, unless the address is already proven (a return visit, say).
  useEffect(() => {
    if (step !== "verify" || codeStarted.current) return;
    codeStarted.current = true;
    // The code controls stay locked from here until this check and any first send have finished,
    // so "Send a new code" can't start a second send alongside it.
    setCodeBusy("sending");
    fetchOnboardingStatus()
      .then((status) => {
        if (status.email?.email) setCodeEmail(status.email.email);
        if (status.email?.verified) { setCodeBusy(null); setEmailConfirmed(true); setStep("profile"); }
        else sendCode(false);
      })
      .catch(() => sendCode(false));
  // sendCode only reads setters, so the step is the one thing this waits on.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const preferencesPayload = (): OnboardingPreferences => ({
    interests: selectedInterests,
    // Only with a yes to the hashtags shown for exactly these interests.
    followInterestHashtags: tagConsent?.key === suggestionKey && tagConsent.follow,
    language: languageCodes[language] ?? "en",
    regions: selectedRegions.map((region) => regionCodes[region]).filter(Boolean),
    notifications: notificationPrefs,
    contentWarnings: warningMode,
    reach: {
      approveFollowers: safetyPrefs.approveFollowers,
      followBack: safetyPrefs.followBack,
      quietNewAccounts: safetyPrefs.quiet,
      followersOnlyMessages: safetyPrefs.directMessages,
      allowQuotes: safetyPrefs.quotePosts,
    },
  });

  // Queued behind any earlier preference save, so the last choices made are the ones kept.
  const savePreferencesInOrder = (preferences: OnboardingPreferences) => {
    const save = preferenceSaves.current.catch(() => undefined).then(() => saveOnboardingPreferences(preferences));
    preferenceSaves.current = save;
    return save;
  };
  const hashtagNotice = t`Your topics’ hashtags weren’t followed yet. Paper tries again when your choices are saved next.`;

  // Saving never holds the person up; a failure is shown and every choice can be changed in Settings later.
  const saveChoices = (withSafety: boolean) => {
    const saves: Promise<unknown>[] = [savePreferencesInOrder(preferencesPayload())];
    if (withSafety) {
      // Queued like preference saves: going back and changing the choice can't be undone by an older save.
      // Keyword filters are kept privately (encrypted, never in the Pod's readable Settings), so Memory gets only the
      // sensitive-media choice.
      const choices = { sensitiveMedia: mediaMode, keywordFilters: [] as string[] };
      void setSignUpKeywordFilters(keywordFilters);
      const save = safetySaves.current.catch(() => undefined).then(() => saveSafetyChoices(choices));
      safetySaves.current = save;
      saves.push(save);
    }
    void Promise.allSettled(saves).then((results) => {
      // Memory wrote content warnings and sensitive media to the Pod's content settings: show them from there.
      if (results.some((result) => result.status === "fulfilled")) invalidateLabelSettings();
      const first = results[0];
      const hashtagsMissed = first?.status === "fulfilled" && (first.value as { hashtagsFollowed?: boolean | null })?.hashtagsFollowed === false;
      setSaveNotice(results.some((result) => result.status === "rejected") ? t`Some of your choices didn’t save. You can set them again in Settings.` : hashtagsMissed ? hashtagNotice : "");
    });
  };

  const followSelected = () => {
    const toFollow = selectedPeople.filter((id) => !followedPeople.includes(id));
    if (!toFollow.length) return;
    void (async () => {
      const done: string[] = [];
      let failed = 0;
      // One at a time: each follow is a write to the Pod.
      for (const id of toFollow) {
        try {
          await followAccount(id);
          done.push(id);
        } catch {
          failed += 1;
        }
      }
      setFollowedPeople((current) => [...current, ...done]);
      // Home may already have loaded Following, before these follows existed.
      if (done.length) markFeedsStale();
      if (failed) setSaveNotice(plural(failed, { one: "# follow didn’t go through. You can follow them from their profile.", other: "# follows didn’t go through. You can follow them from their profiles." }));
    })();
  };

  const finish = () => {
    if (mode === "new") {
      void completeOnboarding().catch(() => undefined);
      const code = languageCodes[language] ?? "en";
      const own = supported(code);
      enterPaper();
      // Opens again only when Paper is written in the language picked, and isn't in it yet.
      void saveAccountLanguage(code).catch(() => undefined).then(() => { if (own) openIn(own); });
      return;
    }
    enterPaper();
  };
  const turnNotificationsOff = () => setNotificationPrefs({ replies: false, followers: false, requests: false, likes: false });
  const afterNotify = (off: boolean, asking?: Promise<unknown>) => {
    const next = off ? { replies: false, followers: false, requests: false, likes: false } : notificationPrefs;
    if (off) turnNotificationsOff();
    const save = savePreferencesInOrder({ ...preferencesPayload(), notifications: next });
    void save
      .then((saved) => setSaveNotice(saved?.hashtagsFollowed === false ? hashtagNotice : ""))
      .catch(() => setSaveNotice(t`Your notification choices didn’t save. You can set them again in Settings.`));
    // Once both are done, this device's pushes follow the choices just saved.
    if (asking) void Promise.allSettled([asking, save]).then(() => refreshPush()).catch(() => undefined);
    setStep("touches");
  };
  // Signed in, the browser asks itself (it only does for a tap); signed out, the design's prompt shows.
  const askForNotifications = () => {
    if (!readApiSession()) {
      setNotificationPrompt(true);
      return;
    }
    const state = pushState();
    if (state === "off" || state === "on") {
      const asking = enablePush().then((result) => {
        if (result === "denied") setPushNotice(t`Notifications are blocked for Paper in this browser. You can allow them in its settings.`);
        return result;
      }).catch(() => setPushNotice(t`Notifications couldn’t be turned on. You can try again in Settings.`));
      afterNotify(false, asking);
      return;
    }
    setPushNotice(state === "home-screen"
      ? t`To get notifications on iPhone or iPad, add Paper to your Home Screen, open it from there and turn them on in Settings.`
      : state === "denied"
        ? t`Notifications are blocked for Paper in this browser. You can allow them in its settings.`
        : t`This browser can’t show notifications. Activity still lists everything.`);
    afterNotify(false);
  };
  const startCreate = () => {
    setMode("new"); setLearnHomeOpen(false);
    setAuthError("");
    setHandle(""); setName(""); setBio(""); setProfilePhoto(""); setProfileHeader(""); setPhotoFile(null); setHeaderFile(null);
    setLanguage(languageShown()); setSelectedRegions([]); setSelectedInterests([]); setSelectedPeople([]); setFollowedPeople([]); setSuggestionResult(null); setSaveNotice("");
    setTagConsent(null); setTagConsentOpen(false); setTagConsentFrom("interests");
    setNotificationPrefs({ replies: true, followers: true, requests: false, likes: false });
    setMediaMode("blur"); setWarningMode("collapsed"); setKeywordFilters([]); setKeywordDraft("");
    setSafetyPrefs({ approveFollowers: false, followBack: true, quiet: false, directMessages: false, quotePosts: true });
    setStep("interests");
  };
  const startSignInEntry = () => { setMode("in"); setHandle(""); setAuthError(""); setStep("signin"); };
  // Like any ActivityPods app, Paper never sees the password: the Pod provider's own page takes it.
  const continueSignIn = async () => {
    if (authBusy) return;
    setMode("in");
    setAuthBusy(true);
    setAuthError("");
    clearOnboardingDraft();
    try {
      await beginPodSignIn();
      // The page is leaving for the Pod provider; the button stays locked until it does.
    } catch (error) {
      setAuthError(errorText(error, t`Your Pod's sign-in page couldn't be opened. Please try again.`));
      setAuthBusy(false);
    }
  };
  // The Pod provider makes the account on its own sign-up page, as for any ActivityPods app; Paper
  // never handles the password. What was chosen so far is kept for the moment the browser comes back.
  const startPodSignUp = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError("");
    saveOnboardingDraft({ interests: selectedInterests, language, regions: selectedRegions, tagConsent });
    try {
      await beginPodSignIn({ signup: true });
      // The page is leaving for the Pod provider; the button stays locked until it does.
    } catch (error) {
      clearOnboardingDraft();
      setAuthError(errorText(error, t`Your Pod's sign-up page couldn't be opened. Please try again.`));
      setAuthBusy(false);
    }
  };
  // Saved one step after another: each step reads the profile the one before it saved.
  const saveProfile = () => {
    setProfileSyncStatus("saving");
    void (async () => {
      await updateCurrentProfile({ name: name.trim(), summary: bio.trim() });
      if (photoFile) await uploadProfileImage("icon", photoFile);
      if (headerFile) await uploadProfileImage("image", headerFile);
      invalidateCurrentProfile();
    })()
      .then(() => setProfileSyncStatus(null))
      .catch(() => setProfileSyncStatus("failed"));
  };

  const toggle = (value: string, selected: string[], update: (next: string[]) => void) =>
    update(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  const addKeywordFilter = () => {
    const term = keywordDraft.trim();
    if (!term || keywordFilters.some((filter) => filter.toLowerCase() === term.toLowerCase())) return;
    setKeywordFilters((current) => [...current, term]);
    setKeywordDraft("");
  };

  const title: Partial<Record<Step, string>> = {
    home: t`Your home server`, signin: t`Welcome back`, verify: t`Check your inbox`, profile: t`How should people know you?`, interests: t`What are you into?`, feed: t`Build your timeline`,
    safety: t`Curation and moderation`, notify: t`Stay in the loop`, touches: t`Finishing touches`, done: mode === "new" ? t`You’re all set${name ? `, ${name.trim().split(/\s+/)[0]}` : ""}.` : t`You’re all set`,
  };
  const description: Partial<Record<Step, string>> = {
    home: t`It keeps your account and sets the rules. You can follow anyone on any server, and move later.`, signin: t`You sign in on your Pod’s own page, so Paper never sees your password.`,
    verify: t`Enter the 6-digit code we sent to ${codeEmail || t`your email`}.`,
    profile: t`Your photo, header, name and bio make up your profile. Your name and handle appear next to everything you post.`,
    interests: t`Paper uses your topics, language and region to suggest people to follow.`, feed: selectedInterests.length ? t`People suggested for your interests. You can unfollow anyone later.` : t`Pick a few topics. Suggestions update as you go.`,
    safety: t`Decide what reaches you and who can reach you.`, notify: t`Choose what Paper may tell you about. Your phone asks for permission next.`, touches: t`Pick how Paper looks. You can change it later in Settings.`,
    done: mode === "new" ? t`Your account is ready. Your posts reach the ATmosphere and the fediverse.` : t`Signed in as ${handle}. Your timeline is ready.`,
  };

  const canContinue = () => {
    if (authBusy) return false;
    if (step === "profile") return name.trim().length > 0;
    if (step === "verify") return code.length === 6 && !codeBusy && !emailConfirmed;
    return true;
  };
  const next = () => {
    switch (step) {
      case "cover": setStep("welcome"); break;
      case "welcome": startCreate(); break;
      case "signin": void continueSignIn(); break;
      case "interests":
        if (selectedInterests.length && interestTags.length && tagConsent?.key !== suggestionKey) { setTagConsentFrom("interests"); setTagConsentOpen(true); }
        else setStep("home");
        break;
      case "home": void startPodSignUp(); break;
      case "verify": checkCode(code); break;
      case "profile": saveProfile(); setStep("feed"); break;
      case "feed":
        // Topics picked here get the same hashtag question as on the interests step.
        if (selectedInterests.length && interestTags.length && tagConsent?.key !== suggestionKey) { setTagConsentFrom("feed"); setTagConsentOpen(true); }
        else { followSelected(); setStep("safety"); }
        break;
      case "safety": saveChoices(true); setStep("notify"); break;
      case "notify":
        if (Object.values(notificationPrefs).some(Boolean)) askForNotifications();
        else afterNotify(false);
        break;
      case "touches": setStep("done"); break;
      case "done": finish(); break;
    }
  };
  // Once the account exists there is no way back to the sign-up steps: they would make a second account.
  const back = () => {
    const prior: Partial<Record<Step, Step>> = { welcome: "cover", signin: "welcome", interests: "welcome", home: "interests", safety: "feed", notify: "safety", touches: "notify" };
    if (prior[step]) setStep(prior[step]!);
    else if (step === "done") setStep(mode === "new" ? "touches" : "signin");
  };
  const hasBack = !["cover", "welcome", "done", "verify", "profile", "feed"].includes(step);

  const fieldClass = `h-[54px] w-full px-4 text-ink outline-none placeholder:text-ink2 focus:border-accent ${ios ? "rounded-[12px] border-0 bg-surface text-[17px]" : "rounded-[4px] border border-ink2 bg-transparent text-[16px]"}`;
  const choiceClass = "flex min-h-[62px] w-full items-center gap-3 rounded-[14px] border border-rule bg-surface px-4 text-left text-ink transition-colors active:bg-chip";
  const primaryLabel = authBusy ? mode === "new" ? t`Creating account…` : t`Signing in…` : step === "signin" ? t`Continue to your Pod` : step === "home" ? t`Agree and create account` : step === "verify" ? codeBusy === "checking" ? t`Checking…` : t`Verify` : step === "notify" ? Object.values(notificationPrefs).some(Boolean) ? t`Allow notifications` : t`Continue` : step === "done" ? t`Start reading` : t`Continue`;
  const systemFont = ios ? "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif" : "Roboto, system-ui, sans-serif";
  const titleStyle = { fontFamily: systemFont, fontSize: 32, lineHeight: 1.15, fontWeight: ios ? 700 : 400, letterSpacing: ios ? "0.01em" : "0", textAlign: ios ? "center" as const : "left" as const };
  const bodyStyle = { fontFamily: systemFont, fontSize: ios ? 17 : 16, lineHeight: 1.35, textAlign: ios ? "center" as const : "left" as const };
  const headingIcons: Partial<Record<Step, string>> = { signin: "lock-key", verify: "envelope-simple", profile: "user", interests: "sparkle", feed: "users", safety: "shield-check", notify: "bell", touches: "sparkle" };
  const onboardingChapter = ["interests", "home"].includes(step) ? 0 : ["verify", "profile"].includes(step) ? 1 : ["feed", "safety"].includes(step) ? 2 : 3;
  const chapterNames = [t`Home`, t`You`, t`Feed`, t`Ready`];
  const chapterProgress: Partial<Record<Step, number>> = { interests: 1 / 2, home: 1, verify: 1 / 2, profile: 1, feed: 1 / 2, safety: 1, notify: 1 / 3, touches: 2 / 3, done: 1 };
  const effectiveTheme: "light" | "dim" | "dark" = themePick === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dim" : "light") : themePick;

  const shown = readApiSession()?.user;
  const shownName = shown?.name ?? "";

  return (
    <main className="fixed inset-0 z-[10000] flex flex-col bg-bg text-ink" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)", fontFamily: systemFont }}>
      {step !== "cover" && step !== "welcome" && step !== "done" && <header className={`flex shrink-0 items-center ${ios ? "h-[44px] px-2" : "h-[56px] px-1"}`}>
        {hasBack && <button type="button" onClick={back} aria-label={t`Back`} className={`flex items-center gap-1 text-accent ${ios ? "min-h-[44px] px-2 text-[17px]" : "h-12 w-12 justify-center rounded-full text-ink"}`}>
          <Icon name="arrow-left" size={ios ? 22 : 24}/>{ios && t`Back`}
        </button>}
        <span className="flex-1" />
        <span className="w-12" />
      </header>}

      {mode === "new" && step !== "cover" && step !== "welcome" && step !== "done" && <div className="mx-auto w-full max-w-[560px] shrink-0 px-6 pb-2 pt-1" aria-label={t`Chapter ${onboardingChapter + 1} of 4: ${chapterNames[onboardingChapter]}`}>
        <div className="grid grid-cols-4 gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={onboardingChapter + 1}>{chapterNames.map((chapter, index) => <span key={chapter} className="h-[3px] overflow-hidden rounded-full bg-rule"><span className="block h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: index < onboardingChapter ? "100%" : index === onboardingChapter ? `${(chapterProgress[step] ?? 0) * 100}%` : "0%" }} /></span>)}</div>
      </div>}

      {step === "cover" ? <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <button type="button" onClick={() => setCoverIndex((index) => (index + 1) % coverSlides.length)} aria-label={t`Next story`} className="relative flex min-h-0 flex-1 w-full shrink items-center justify-center border-0 bg-transparent p-0" style={{ marginTop: ios ? 50 : 34 }}>
          {coverSlides.map((slide, index) => {
            const position = (index - coverIndex + coverSlides.length) % coverSlides.length;
            const cardPositions = [
              { offset: "-50%", rotation: -2, scale: 1, zIndex: 3 },
              { offset: "-12%", rotation: 8, scale: 0.86, zIndex: 2 },
              { offset: "-88%", rotation: -9, scale: 0.86, zIndex: 1 },
              { offset: "-50%", rotation: 0, scale: 0.8, zIndex: 0 },
            ] as const;
            const { offset, rotation, scale, zIndex } = cardPositions[position] ?? cardPositions[3];
            return <span key={slide.title} aria-hidden="true" className="absolute left-1/2 top-1/2 block overflow-hidden rounded-[18px] bg-chip shadow-[0_18px_40px_-14px_rgba(20,16,10,.5)] transition-[transform,opacity] duration-500" style={{ width: "56%", maxWidth: 260, maxHeight: "76%", aspectRatio: "3 / 4", transform: `translate(${offset}, -50%) rotate(${rotation}deg) scale(${scale})`, zIndex, opacity: position < 3 ? 1 : 0, backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0) 42%, rgba(0,0,0,.74) 100%), url("${slide.image}")`, backgroundPosition: "center", backgroundSize: "cover" }}>
              {position === 0 && <span className="absolute inset-x-[14px] bottom-[14px] flex flex-col items-start gap-2 text-left">
                <span className="inline-flex max-w-full items-center rounded-[6px] bg-surface/95 px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.05em] text-[#14120f]">{slide.publisher}</span>
                <span className="font-serif text-[21px] font-semibold leading-[1.15] tracking-[-0.015em] text-white">{slide.title}</span>
              </span>}
            </span>;
          })}
        </button>
        <div className="flex-none px-6 pb-4 text-center font-mono text-[11px] uppercase tracking-[0.08em] text-ink2">Paper.</div>
        <div className="flex-none items-center justify-between gap-4 px-6 pb-7 flex">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span key={helloWords[hello]} aria-live="polite" className="min-h-[52px] whitespace-nowrap font-serif text-[52px] italic leading-none tracking-[-0.03em]">{helloWords[hello]}</span>
            <span className="text-[14px] leading-[1.4] text-ink2"><Trans>Stories people are reading today.</Trans></span>
          </div>
          <button type="button" onClick={() => setStep("welcome")} aria-label={t`Get started`} className="grid h-[60px] w-[60px] flex-none place-items-center rounded-full border-0 bg-accent text-white shadow-[0_6px_16px_-8px_color-mix(in_oklab,var(--accent)_70%,transparent)] active:scale-[0.96]"><Icon name="arrow-right" size={24}/></button>
        </div>
      </section> : step === "welcome" ? <>
        <section className="flex min-h-0 flex-1 flex-col overflow-y-auto px-7 pb-2 pt-[84px]">
          <div className="flex flex-col items-start">
            <div className="mb-[30px] flex items-center">
              <span className="relative z-[3] grid h-[52px] w-[52px] place-items-center rounded-full border-[3px] border-bg bg-accent font-serif text-[26px] font-semibold text-white">P</span>
              <span className="relative z-[2] -ml-[14px] grid h-[52px] w-[52px] place-items-center rounded-full border-[3px] border-bg bg-[#0a7aff]"><img src="/brand/bluesky-white.svg" alt="" className="h-7 w-7 object-contain"/></span>
              <span className="relative z-[1] -ml-[14px] grid h-[52px] w-[52px] place-items-center rounded-full border-[3px] border-bg bg-[#6364ff]"><img src="/brand/mastodon-white.svg" alt="" className="h-7 w-7 object-contain"/></span>
            </div>
            <h1 className="font-serif text-[80px] font-semibold leading-[0.92] tracking-[-0.045em]">Paper.</h1>
            <p className="mt-[18px] max-w-[320px] font-serif text-[27px] italic leading-[1.2] tracking-[-0.01em] text-ink2"><Trans>Bluesky and the fediverse, read together in one quiet timeline.</Trans></p>
          </div>
          <div className="mt-auto flex items-center gap-[10px] pb-2 pt-10 font-mono text-[11px] uppercase tracking-[0.05em] text-ink2"><span className="h-px flex-1 bg-rule"/><Trans>About three minutes</Trans><span className="h-px flex-1 bg-rule"/></div>
        </section>
        <footer className="mx-auto flex w-full max-w-[560px] shrink-0 flex-col items-center gap-0 px-6 pb-2 pt-1">
          <button type="button" onClick={startCreate} className="h-[50px] min-w-[210px] rounded-full bg-accent px-8 text-[17px] font-semibold text-white"><Trans>Create account</Trans></button>
          <button type="button" onClick={startSignInEntry} className="min-h-11 px-4 text-[17px] text-accent"><Trans>I already have an account</Trans></button>
        </footer>
      </> : step === "done" ? <section className="flex min-h-0 flex-1 flex-col overflow-y-auto px-[18px] pb-6 pt-7">
        <div className="flex flex-col items-center gap-2 px-1 text-center">
          <h1 className="font-serif text-[34px] font-medium leading-[1.06] tracking-[-0.022em]">{title.done}</h1>
          <p className="max-w-[320px] text-[15px] leading-[1.45] text-ink2">{description.done}</p>
        </div>
        {mode === "new" && <article className="mx-auto mt-6 w-full max-w-[400px] overflow-hidden rounded-[20px] bg-surface shadow-[0_1px_0_var(--rule),0_18px_40px_-22px_rgba(20,16,10,.35)]">
          <div className="relative aspect-[3/1] bg-chip" style={{ background: profileHeader ? `center / cover no-repeat url("${profileHeader}")` : "color-mix(in oklab, var(--accent) 22%, var(--surface))" }}>
            {profileHeader && <img src={profileHeader} alt="" className="absolute inset-0 h-full w-full object-cover"/>}
            <span className="absolute right-3 top-3 flex h-7 items-center gap-1.5 rounded-full bg-surface/90 py-0.5 pl-1 pr-2.5 text-[12px] font-semibold text-ink">
              <span className="grid h-5 w-5 place-items-center overflow-hidden rounded-full bg-accent font-serif text-[11px] text-white">P</span>{host}
            </span>
          </div>
          <div className="flex flex-col gap-3 px-[18px] pb-4">
            <span className="relative z-[1] -mt-10 grid h-20 w-20 place-items-center self-start overflow-hidden rounded-full bg-accent font-serif text-[28px] font-semibold text-white shadow-[0_0_0_4px_var(--surface)]">{profilePhoto ? <img src={profilePhoto} alt="" className="h-full w-full object-cover"/> : name.trim().charAt(0).toUpperCase() || "?"}</span>
            <div className="flex flex-col gap-[3px]">
              <span className="font-serif text-[24px] font-semibold leading-[1.15] tracking-[-0.015em]">{name.trim() || t`Your name`}</span>
              <span className="break-all font-mono text-[12px] text-ink2">{currentAccountHandle}</span>
            </div>
            {bio.trim() && <p className="whitespace-pre-wrap text-[15px] leading-[1.45]">{bio}</p>}
            <div className="grid grid-cols-3 gap-[10px] border-t border-rule pt-3">
              {[[followedPeople.length, t`Following`], [keywordFilters.length, t`Filters`], [selectedInterests.length, t`Interests`]].map(([count, label]) => <div key={label} className="flex min-w-0 flex-col gap-0.5"><span className="text-[20px] font-semibold tabular-nums">{count}</span><span className="text-[12px] leading-[1.3] text-ink2">{label}</span></div>)}
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-rule bg-ink/[0.04] px-[18px] py-[10px] text-[13px] text-ink2">
            <span className="flex items-center gap-1.5"><Icon name={Object.values(notificationPrefs).some(Boolean) ? "bell" : "bell-slash"} size={15}/>{Object.values(notificationPrefs).some(Boolean) ? t`Notifications on` : t`Notifications off`}</span>
            <span className="flex items-center gap-1.5"><Icon name="circle-half" size={15}/><Trans>{effectiveTheme.charAt(0).toUpperCase() + effectiveTheme.slice(1)} appearance</Trans></span>
          </div>
        </article>}
        <div className="flex-1" />
        <button type="button" onClick={finish} aria-label={t`Go to your timeline`} className="mx-auto mt-6 grid h-[52px] w-[52px] flex-none place-items-center rounded-full border-0 bg-accent text-white shadow-[0_6px_16px_-8px_color-mix(in_oklab,var(--accent)_70%,transparent)] active:scale-[0.96]"><Icon name="arrow-right" size={21}/></button>
      </section> : <>
        <section className="flex-1 overflow-y-auto px-0 pb-5 pt-0">
          {(step === "home" || step === "signin" || step === "verify" || step === "profile" || step === "interests" || step === "feed" || step === "safety" || step === "notify" || step === "touches") && <div className={`mx-auto flex w-full max-w-[560px] flex-col px-6 ${ios ? "items-center pt-2 text-center" : "items-start pt-3 text-left"}`}>
            {step === "home" && <span className="mb-[10px] grid h-[72px] w-[72px] place-items-center rounded-[17px] bg-accent font-serif text-[44px] font-semibold text-white">P</span>}
            {headingIcons[step] && <Icon name={headingIcons[step]!} size={ios ? 58 : 34} className="mb-[10px] text-accent"/>}
            {mode === "new" && <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-accent"><Trans>{chapterNames[onboardingChapter]} · {onboardingChapter + 1} of 4</Trans></span>}
            <h1 style={titleStyle}>{title[step]}</h1>
            <p className="mt-2 max-w-[320px] text-ink2" style={bodyStyle}>{description[step]}</p>
            {profileSyncStatus === "saving" && <p role="status" className="mt-2 max-w-[320px] text-[12px] text-ink2"><Trans>Your account is created. Saving your profile details…</Trans></p>}
            {saveNotice && <p role="status" className="mt-2 max-w-[320px] text-[12px] text-ink2">{saveNotice}</p>}
            {pushNotice && <p role="status" className="mt-2 max-w-[320px] text-[12px] text-ink2">{pushNotice}</p>}
            {profileSyncStatus === "failed" && <p role="status" className="mt-2 max-w-[320px] text-[12px] text-ink2"><Trans>Your account is created, but your profile details didn’t save. You can add them from Edit profile.</Trans></p>}
          </div>}

          <div className="mx-auto mt-6 flex w-full max-w-[560px] flex-col gap-0 px-[18px]">
            {step === "home" && <div className="flex flex-col gap-4">
              <div><p className="mb-2 px-4 text-[13px] font-medium text-ink2"><Trans>Your server</Trans></p><div className="flex w-full items-center gap-3 rounded-[14px] bg-surface px-4 py-3 text-left">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent font-serif text-[21px] font-semibold text-white">P</span>
                <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">{host}</span><span className="block text-[13px] text-ink2"><Trans>Memory · reaches the ATmosphere and the fediverse</Trans></span></span>
              </div><p className="px-4 pt-2 text-[12px] leading-[1.4] text-ink2"><Trans>Your account is a Pod on this server, with one identity on both networks. Your posts reach the ATmosphere and the fediverse.</Trans></p></div>
              <div><p className="mb-2 px-4 text-[13px] font-medium text-ink2"><Trans>House rules</Trans></p><div className="overflow-hidden rounded-[14px] bg-surface text-left">
                {communityRules.map((rule, index) => <div key={rule} className="flex gap-[14px] border-b border-rule px-4 py-3 last:border-0"><span className="shrink-0 pt-0.5 font-mono text-[12px] text-accent">0{index + 1}</span><span className="text-[14px] leading-[1.4]">{rule}</span></div>)}
              </div></div>
              <button type="button" onClick={() => setLearnHomeOpen(true)} className="self-start px-4 py-1 text-[14px] text-accent"><Icon name="question" size={18} className="mr-2 inline-block"/><Trans>What’s a home server?</Trans></button>
              <p className="px-4 text-[12px] leading-[1.4] text-ink2">{authBusy ? t`Opening your Pod’s sign-up page…` : t`You pick your username and password on your Pod’s own sign-up page next, so Paper never sees your password.`}</p>
              {authError && <p role="alert" className="px-4 text-left text-[13px] text-red-600">{authError}</p>}
            </div>}
            {step === "verify" && <div className="flex flex-col gap-[14px]">
              <input value={code} onChange={(event) => typeCode(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") checkCode(code); }} maxLength={6} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" placeholder="000000" aria-label={t`6-digit code`} aria-invalid={codeError ? true : undefined} aria-describedby="email-code-help" disabled={emailConfirmed} className="h-[68px] w-full rounded-[14px] border-0 bg-surface text-center font-mono text-[30px] tracking-[0.42em] text-ink outline-none placeholder:text-ink2 focus:ring-2 focus:ring-accent" style={{ paddingLeft: "0.42em" }} />
              {emailConfirmed && <span role="status" className="flex items-center justify-center gap-1.5 text-[14px]"><Icon name="check-circle" filled size={17} className={effectiveTheme === "light" ? "text-[#2f7d4f]" : "text-[#5fae7f]"}/><Trans>Email confirmed</Trans></span>}
              {codeBusy === "sending" && <p role="status" className="text-center text-[13px] text-ink2"><Trans>Sending your code…</Trans></p>}
              {codeNotice && <p role="status" className="text-center text-[13px] text-ink2">{codeNotice}</p>}
              {codeError && <p role="alert" className="text-center text-[13px] text-red-600">{codeError}</p>}
              <p id="email-code-help" className="text-center text-[12px] leading-[1.4] text-ink2"><Trans>No code after a minute? Check your spam folder, or send a new one.</Trans></p>
            </div>}
            {step === "signin" && <>
              <div className="flex min-h-[36px] items-center gap-[10px] px-1" aria-live="polite">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent font-serif text-[19px] font-semibold text-white">P</span>
                <span className="min-w-0 text-left"><span className="block text-[13px] font-semibold"><Trans>Memory account on {host}</Trans></span><span className="block truncate font-mono text-[11px] tracking-[0.02em] text-ink2">{authBusy ? t`Opening your Pod’s sign-in page…` : t`Your Pod’s page opens next`}</span></span>
              </div>
              {authError && <p role="alert" className="px-1 text-left text-[13px] text-red-600">{authError}</p>}
              {!authBusy && (shown || waiting.some((account) => !account.ended)) && <div className="mt-6">
                <p className="mb-2 px-4 text-left text-[13px] font-medium text-ink2"><Trans>Signed in on this device</Trans></p>
                <div className="overflow-hidden rounded-[14px] bg-surface">
                  {shown && <button type="button" onClick={enterPaper} className="min-h-[52px] w-full truncate border-b border-rule px-4 text-left text-[14px] font-medium last:border-0"><Trans>Back to {shownName}</Trans></button>}
                  {waiting.filter((account) => !account.ended).map((account) => <AccountRow key={account.id} account={account} className="border-b border-rule px-4 last:border-0" onPick={() => {
                    setAuthBusy(true);
                    switchAccount(account.id)
                      .catch(() => setAuthError(t`Paper couldn’t change accounts. This device may be out of space.`))
                      .finally(() => setAuthBusy(false));
                  }} />)}
                </div>
              </div>}
            </>}
            {step === "profile" && <>
              <div className="flex w-full flex-col gap-3">
                <label className="relative grid aspect-[3/1] w-full cursor-pointer place-items-center overflow-hidden rounded-[14px] border border-rule bg-surface text-[13px] text-ink2">
                  {profileHeader ? <img src={profileHeader} alt={t`Profile header preview`} className="absolute inset-0 h-full w-full object-cover" /> : <span className="flex items-center gap-2"><Icon name="image" size={19}/><Trans>Add a header</Trans></span>}
                  <input type="file" accept="image/avif,image/gif,image/jpeg,image/png,image/webp" aria-label={t`Upload profile header`} className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const file = e.target.files?.[0]; if (file) { if (profileHeader) URL.revokeObjectURL(profileHeader); setProfileHeader(URL.createObjectURL(file)); setHeaderFile(file); } }} />
                </label>
                <div className="flex items-center gap-3">
                  <label className="relative grid h-14 w-14 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full border border-rule bg-surface text-ink2">
                    {profilePhoto ? <img src={profilePhoto} alt={t`Profile photo preview`} className="absolute inset-0 h-full w-full object-cover" /> : <Icon name="camera" size={20}/>}
                    <input type="file" accept="image/avif,image/gif,image/jpeg,image/png,image/webp" aria-label={t`Upload profile photo`} className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const file = e.target.files?.[0]; if (file) { if (profilePhoto) URL.revokeObjectURL(profilePhoto); setProfilePhoto(URL.createObjectURL(file)); setPhotoFile(file); } }} />
                  </label>
                  <span className="text-[12px] text-ink2"><Trans>Photo and header are optional. They go on your public profile.</Trans></span>
                </div>
              </div>
              <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t`Name`} className={fieldClass}/>
              {handle && <p className="px-1 text-left text-[12px] text-ink2"><Trans>You’re @{handle}, the name you picked on your Pod’s page.</Trans></p>}
              <textarea value={bio} onChange={(e) => setBio(e.target.value.slice(0, 160))} placeholder={t`Bio (optional)`} rows={3} className="w-full resize-none rounded-[14px] border border-rule bg-surface p-4 text-[15px] text-ink outline-none placeholder:text-ink2" aria-label={t`Bio`} />
              <p className="px-1 text-right text-[11px] text-ink2">{bio.length}/160</p>
              <p className="px-1 text-left text-[11px] font-mono uppercase tracking-[0.06em] text-ink2"><Trans>How you’ll appear</Trans></p>
              <div className="overflow-hidden rounded-[14px] bg-surface text-left"><div className="relative h-20 bg-chip">{profileHeader && <img src={profileHeader} alt="" className="h-full w-full object-cover"/>}<span className="absolute -bottom-5 left-4 grid h-12 w-12 place-items-center overflow-hidden rounded-full border-2 border-surface bg-accent font-serif text-[19px] font-semibold text-white">{profilePhoto ? <img src={profilePhoto} alt="" className="h-full w-full object-cover"/> : name.trim().charAt(0).toUpperCase() || "?"}</span></div><div className="px-4 pb-4 pt-7"><p className="text-[15px] font-semibold">{name || t`Your name`}</p><p className="text-[12px] text-ink2">@{handle || t`handle`}</p>{bio && <p className="mt-2 whitespace-pre-wrap text-[13px]">{bio}</p>}</div></div>
            </>}
            {step === "interests" && <>
              <div className="mb-5 flex w-full flex-col gap-3 rounded-[14px] border border-rule bg-surface p-4 text-left">
                <div><p className="mb-2 px-1 text-[13px] text-ink2"><Trans>Language</Trans></p><div className="flex flex-wrap gap-[7px]">{["English", "Español", "Français", "Deutsch", "Português", "日本語"].map((item) => <button key={item} type="button" aria-pressed={language === item} onClick={() => setLanguage(item)} className={`min-h-[38px] rounded-full border px-[14px] text-[14px] font-medium ${language === item ? "border-accent bg-accent text-white" : "border-rule bg-surface text-ink"}`}>{item}</button>)}</div></div>
                <div><p className="mb-2 px-1 text-[13px] text-ink2"><Trans>Region · up to two</Trans></p><div className="flex flex-wrap gap-2">{["Europe", "North America", "Latin America", "Asia", "Africa", "Oceania"].map((item) => { const selected = selectedRegions.includes(item); return <button key={item} type="button" aria-pressed={selected} disabled={!selected && selectedRegions.length >= 2} onClick={() => toggle(item, selectedRegions, setSelectedRegions)} className={`min-h-8 rounded-full border px-3 text-[12px] disabled:opacity-40 ${selected ? "border-accent bg-accent text-white" : "border-rule bg-bg text-ink"}`}>{named(item)}</button>; })}</div></div>
              </div>
              <p className="mb-2 text-[11px] font-mono uppercase tracking-[0.08em] text-ink2"><Trans>Interests</Trans></p>
              <div className="mb-5 flex flex-wrap justify-center gap-[7px]">
              {interestOptions?.map((item) => {
                const selected = selectedInterests.includes(item.id);
                return <button key={item.id} type="button" aria-pressed={selected} onClick={() => toggle(item.id, selectedInterests, setSelectedInterests)} className={`min-h-[38px] rounded-full border px-[14px] text-[14px] font-medium transition-colors ${selected ? "border-accent bg-accent text-white" : "border-rule bg-surface text-ink"}`}>{topicName(item)}</button>;
              })}
              {!interestOptions && !interestsFailed && <p role="status" className="text-[13px] text-ink2"><Trans>Loading topics…</Trans></p>}
              {!interestOptions && interestsFailed && <p role="status" className="text-[13px] text-ink2"><Trans>Topics didn’t load.</Trans> <button type="button" onClick={() => { setInterestsFailed(false); setInterestsAttempt((value) => value + 1); }} className="font-semibold text-accent"><Trans>Try again</Trans></button></p>}
              </div>
            </>}
            {step === "feed" && <>
              <section className="mb-5 flex flex-col gap-3 rounded-[14px] bg-surface p-4">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1"><p className="font-serif text-[20px] font-medium tracking-[-0.01em]">{feedMeterLabel}{feedFollowCount > 0 && t` · ${feedFollowCount} following`}</p><p className="mt-0.5 text-[13px] leading-[1.4] text-ink2">{feedMeterSub}</p></div>
                  {canFollowAllSuggested && suggestions.length > 0 && <button type="button" onClick={() => setSelectedPeople([...new Set([...followedPeople, ...suggestions.map((person) => person.id)])])} className="shrink-0 rounded-full border border-accent px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.04em] text-accent"><Trans>Follow all</Trans></button>}
                </div>
                <div className="flex gap-1" role="progressbar" aria-label={t`Timeline activity`} aria-valuemin={0} aria-valuemax={3} aria-valuenow={feedLevel}>{[0, 1, 2].map((level) => <span key={level} className={`h-1 flex-1 rounded-full ${level < feedLevel ? "bg-accent" : "bg-rule"}`} />)}</div>
              </section>
              {selectedInterests.length === 0 ? <><p className="mb-3 text-[13px] text-ink2"><Trans>Pick a few topics to see people suggested for you.</Trans></p><div className="flex flex-wrap gap-[7px]">{(interestOptions ?? []).map((item) => { const selected = selectedInterests.includes(item.id); return <button key={item.id} type="button" aria-pressed={selected} onClick={() => toggle(item.id, selectedInterests, setSelectedInterests)} className={`min-h-[36px] rounded-full border px-3 text-[13px] ${selected ? "border-accent bg-accent text-white" : "border-rule bg-surface text-ink"}`}>{topicName(item)}</button>; })}</div></> : <>
                <p className="mb-3 text-[11px] font-mono uppercase tracking-[0.08em] text-ink2"><Trans>People</Trans></p>
                {suggestionsState === "loading" && <p role="status" className="text-[13px] text-ink2"><Trans>Finding people for your interests…</Trans></p>}
                {suggestionsState === "failed" && <p role="status" className="text-[13px] text-ink2"><Trans>Suggestions didn’t load. You can find people to follow from Search later.</Trans></p>}
                {suggestionsState === "ready" && suggestions.length === 0 && <p className="text-[13px] text-ink2"><Trans>No suggestions for these interests yet. You can find people to follow from Search.</Trans></p>}
                {suggestions.map((person) => {
                  const label = person.name || person.handle || person.id;
                  const selected = selectedPeople.includes(person.id);
                  // A follow already sent can't be taken back here (onboarding has no unfollow), so it stays on.
                  const alreadyFollowed = followedPeople.includes(person.id);
                  return <button key={person.id} type="button" aria-pressed={selected} disabled={alreadyFollowed} onClick={() => toggle(person.id, selectedPeople, setSelectedPeople)} className={`${choiceClass} min-h-[54px] ${selected ? "border-accent" : ""}`}>
                    <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-chip font-serif font-semibold">{person.avatarUrl ? <img src={person.avatarUrl} alt="" className="h-full w-full object-cover"/> : label.split(" ").map((part) => part[0]).join("").slice(0, 2)}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{label}</span>{(person.handle || person.note) && <span className="block truncate text-[12px] text-ink2">{person.note || person.handle}</span>}</span>
                    <span className="text-[12px] font-semibold text-accent">{alreadyFollowed ? t`Followed` : selected ? t`Following` : t`Follow`}</span>
                  </button>;
                })}
                {suggestions.length > 0 && <p className="mt-3 text-center text-[13px] text-ink2"><Trans>Your timeline starts with {selectedPeople.length} follows.</Trans></p>}
              </>}
            </>}
            {step === "safety" && <div className="flex w-full flex-col gap-3">
              <section className="flex flex-col gap-2 rounded-[14px] bg-surface p-4">
                <p className="text-[13px] font-semibold"><Trans>Sensitive media</Trans></p>
                <div className="flex rounded-[10px] bg-chip p-[3px]">{([ ["blur", t`Blur`], ["show", t`Show`], ["hide", t`Hide`] ] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={mediaMode === value} onClick={() => setMediaMode(value)} className={`h-[34px] flex-1 rounded-[8px] text-[11px] font-mono uppercase ${mediaMode === value ? "bg-surface font-semibold text-ink shadow-sm" : "text-ink2"}`}>{label}</button>)}</div>
                <p className="text-[12px] leading-[1.4] text-ink2">{{ blur: t`Marked photos and videos stay blurred until you tap them.`, show: t`Marked photos and videos show as posted.`, hide: t`Posts with marked photos or videos don’t appear.` }[mediaMode]}</p>
                <p className="pt-2 text-[13px] font-semibold"><Trans>Content warnings</Trans></p>
                <div className="flex rounded-[10px] bg-chip p-[3px]">{([ ["collapsed", t`Collapsed`], ["expanded", t`Expanded`] ] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={warningMode === value} onClick={() => setWarningMode(value)} className={`h-[34px] flex-1 rounded-[8px] text-[11px] font-mono uppercase ${warningMode === value ? "bg-surface font-semibold text-ink shadow-sm" : "text-ink2"}`}>{label}</button>)}</div>
                <p className="text-[12px] leading-[1.4] text-ink2">{warningMode === "collapsed" ? t`You see the warning first and the post on tap.` : t`Posts open with the warning shown above them.`}</p>
              </section>
              <section className="flex flex-col gap-2 rounded-[14px] bg-surface p-4">
                <div><p className="text-[13px] font-semibold"><Trans>Keyword filters</Trans></p><p className="mt-1 text-[12px] text-ink2"><Trans>Filter a word, phrase or whole topic. Matching also catches the hashtag: “Spoilers” covers #spoilers too.</Trans></p></div>
                <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); addKeywordFilter(); }}><input value={keywordDraft} onChange={(event) => setKeywordDraft(event.target.value)} placeholder={t`Add a word or phrase`} className="h-10 min-w-0 flex-1 rounded-full border border-rule bg-bg px-3 text-[13px] outline-none"/><button type="submit" disabled={!keywordDraft.trim()} className="h-10 rounded-full bg-chip px-4 text-[13px] font-semibold text-accent disabled:opacity-45"><Trans>Add</Trans></button></form>
                {keywordFilters.length > 0 && <div className="flex flex-wrap gap-2">{keywordFilters.map((term) => <button key={term} type="button" aria-label={t`Remove ${term} filter`} onClick={() => setKeywordFilters((current) => current.filter((item) => item !== term))} className="rounded-full bg-chip px-3 py-1.5 text-[12px]">{term} <span className="pl-1 text-ink2" aria-hidden="true">×</span></button>)}</div>}
                <p className="text-[12px] font-medium text-ink2"><Trans>Suggested</Trans></p><div className="flex flex-wrap gap-2">{[t`Spoilers`, t`Politics`, t`Crypto`].filter((term) => !keywordFilters.includes(term)).map((term) => <button key={term} type="button" onClick={() => { setKeywordFilters((current) => [...current, term]); }} className="rounded-full border border-rule px-3 py-1.5 text-[12px] text-ink2">+ {term}</button>)}</div>
              </section>
              <section className="flex flex-col gap-1 rounded-[14px] bg-surface p-4"><p className="mb-1 text-[13px] font-semibold"><Trans>Requests</Trans></p>
                <label className="flex min-h-[48px] items-center gap-3 text-[13px]"><input type="checkbox" checked={safetyPrefs.approveFollowers} onChange={(event) => setSafetyPrefs((current) => ({ ...current, approveFollowers: event.target.checked }))} className="accent-accent"/><span><Trans>Approve new followers</Trans></span></label>
                {safetyPrefs.approveFollowers && <label className="flex min-h-[48px] items-center gap-3 text-[13px]"><input type="checkbox" checked={safetyPrefs.followBack} onChange={(event) => setSafetyPrefs((current) => ({ ...current, followBack: event.target.checked }))} className="accent-accent"/><span><Trans>Follow back when I approve</Trans></span></label>}
                <p className="text-[12px] leading-[1.4] text-ink2"><Trans>Follower approval is saved now and switches on in a later update.</Trans></p>
                <p className="border-t border-rule pt-3 text-[12px] leading-[1.4] text-ink2"><Trans>Moderators on {host} handle spam, abuse and blocking whole servers. You can report any post or account from its ⋯ menu, and mute or block anyone from their profile.</Trans></p>
              </section>
              <section className="flex flex-col gap-1 rounded-[14px] bg-surface p-4"><p className="mb-1 text-[13px] font-semibold"><Trans>Who can reach you</Trans></p>
                {([["quiet", t`Filter notifications from accounts newer than 30 days`], ["directMessages", t`Only people you follow can message you`], ["quotePosts", t`Let people quote your posts`]] as const).map(([key, label]) => <label key={key} className="flex min-h-[48px] items-center gap-3 text-[13px]"><input type="checkbox" checked={safetyPrefs[key]} onChange={(event) => setSafetyPrefs((current) => ({ ...current, [key]: event.target.checked }))} className="accent-accent"/><span>{label}</span></label>)}
                <p className="text-[12px] leading-[1.4] text-ink2"><Trans>Message and quote limits are saved now and switch on in a later update.</Trans></p>
              </section>
            </div>}
            {step === "notify" && <div className="flex flex-col gap-2">
              <p className="px-4 text-[13px] font-medium text-ink2"><Trans>Notify me about</Trans></p>
              <div className="overflow-hidden bg-surface" style={{ borderRadius: ios ? 12 : 16 }}>
              {([
                ["replies", t`Replies and mentions`],
                ["followers", t`New followers`],
                ...(safetyPrefs.approveFollowers ? [["requests", t`Follow requests`] as const] : []),
                ["likes", t`Likes and reposts`],
              ] as const).map(([key, label]) => {
                const enabled = notificationPrefs[key];
                return <div key={key} className="flex min-h-[52px] items-center gap-3 border-b border-rule px-4 last:border-0">
                  <span className="flex-1" style={{ fontSize: ios ? 17 : 16 }}>{label}</span>
                  <button type="button" role="switch" aria-checked={enabled} aria-label={label} onClick={() => setNotificationPrefs((current) => ({ ...current, [key]: !current[key] }))} className="relative shrink-0 border-0 p-0" style={{ width: ios ? 51 : 52, height: ios ? 31 : 32, borderRadius: 18, background: enabled ? (ios ? "#34c759" : "var(--accent)") : "var(--chip)", border: !ios && !enabled ? "2px solid var(--ink2)" : "none" }}>
                    <span className="absolute rounded-full bg-white shadow" style={{ top: ios ? 2 : enabled ? 4 : 6, left: enabled ? (ios ? 22 : 24) : ios ? 2 : 6, width: enabled ? (ios ? 27 : 24) : ios ? 27 : 16, height: enabled ? (ios ? 27 : 24) : ios ? 27 : 16 }}/>
                  </button>
                </div>;
              })}
              <p className="px-4 py-3 text-[12px] leading-[1.4] text-ink2">{Object.values(notificationPrefs).some(Boolean) ? t`Paper only sends what you switch on here. You can fine-tune each account later.` : t`Everything is off. You can turn notifications on later in Settings.`}</p>
              </div>
            </div>}
            {step === "touches" && <div className="w-full">
              <p className="mb-2 px-1 text-[13px] font-medium text-ink2"><Trans>Appearance</Trans></p>
              <div className="grid grid-cols-3 gap-2">{([ ["light", t`Light`, "#f2f0ea", "#fffefb", "#16150f"], ["dim", t`Dim`, "#191c22", "#242830", "#f3f1ed"], ["dark", t`Dark`, "#101114", "#131418", "#f2efe9"] ] as const).map(([value, label, bg, surface, ink]) => <button key={value} type="button" aria-pressed={effectiveTheme === value} onClick={() => setThemePick(value)} className={`flex flex-col items-center gap-2 rounded-[14px] border-2 p-2 ${effectiveTheme === value ? "border-accent" : "border-transparent"}`}><span className="flex h-[54px] w-full flex-col gap-1.5 rounded-[8px] border border-rule p-2" style={{ backgroundColor: bg }}><span className="h-3 rounded-[4px]" style={{ backgroundColor: surface }}/><span className="h-1 w-3/4 rounded-full" style={{ backgroundColor: ink }}/><span className="h-1 w-1/2 rounded-full" style={{ backgroundColor: ink, opacity: 0.55 }}/></span><span className="text-[13px] font-semibold">{label}</span></button>)}</div>
            </div>}
          </div>
        </section>
        <footer className={`mx-auto flex w-full max-w-[560px] shrink-0 ${ios ? "flex-col items-center gap-0 px-6 pb-2 pt-1" : step === "home" ? "items-center justify-center px-6 pb-1 pt-1" : "flex-row-reverse items-center justify-between gap-2 px-6 pb-1 pt-1"}`}>
          {<button type="button" onClick={next} disabled={!canContinue()} className={`h-10 rounded-full bg-accent text-white disabled:opacity-45 ${ios ? "min-w-[160px] px-8 text-[17px] font-semibold" : "px-6 text-[14px] font-medium"}`} aria-busy={authBusy}>{primaryLabel}</button>}
          {step === "signin" && <button type="button" onClick={startCreate} className={`text-accent ${ios ? "min-h-[40px] px-4 text-[17px]" : "h-10 rounded-full px-3 text-[14px] font-medium"}`}><Trans>Create an account instead</Trans></button>}
          {["interests", "feed"].includes(step) && <button type="button" onClick={next} className={`min-h-10 text-accent ${ios ? "px-4 text-[17px]" : "rounded-full px-3 text-[14px] font-medium"}`}><Trans>Skip</Trans></button>}
          {step === "verify" && !emailConfirmed && <button type="button" onClick={() => { setCode(""); sendCode(true); }} disabled={codeBusy !== null} className={`min-h-10 text-accent disabled:opacity-45 ${ios ? "px-4 text-[17px]" : "rounded-full px-3 text-[14px] font-medium"}`}><Trans>Send a new code</Trans></button>}
          {step === "notify" && <button type="button" onClick={() => afterNotify(true)} className={`min-h-10 text-accent ${ios ? "px-4 text-[17px]" : "rounded-full px-3 text-[14px] font-medium"}`}><Trans>Not now</Trans></button>}
        </footer>
      </>}
      {notificationPrompt && <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/45 px-6" onClick={() => setNotificationPrompt(false)}>
        {ios ? <section role="dialog" aria-modal="true" aria-labelledby="notification-prompt-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-[270px] overflow-hidden rounded-[14px] bg-surface text-center text-ink shadow-2xl">
          <div className="flex flex-col gap-1 px-4 pb-4 pt-[19px]"><h2 id="notification-prompt-title" className="text-[17px] font-semibold leading-[1.3]"><Trans>“Paper” Would Like to Send You Notifications</Trans></h2><p className="text-[13px] leading-[1.4]"><Trans>Notifications may include alerts, sounds and icon badges. You can change this in Settings.</Trans></p></div>
          <div className="flex border-t border-rule"><button type="button" onClick={() => { setNotificationPrompt(false); afterNotify(true); }} className="h-11 flex-1 border-r border-rule text-[17px] text-accent"><Trans>Don’t Allow</Trans></button><button type="button" onClick={() => { setNotificationPrompt(false); afterNotify(false); }} className="h-11 flex-1 text-[17px] font-semibold text-accent"><Trans>Allow</Trans></button></div>
        </section> : <section role="dialog" aria-modal="true" aria-labelledby="notification-prompt-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-[360px] rounded-[28px] bg-surface px-6 py-6 text-center text-ink shadow-2xl">
          <Icon name="bell" size={24} className="mx-auto text-accent"/><h2 id="notification-prompt-title" className="mt-4 text-[22px] leading-[1.3]"><Trans>Allow Paper to send you notifications?</Trans></h2>
          <div className="mt-5 flex flex-col gap-2"><button type="button" onClick={() => { setNotificationPrompt(false); afterNotify(false); }} className="h-11 rounded-full bg-accent text-[14px] font-medium text-white"><Trans>Allow</Trans></button><button type="button" onClick={() => { setNotificationPrompt(false); afterNotify(true); }} className="h-11 rounded-full bg-chip text-[14px] font-medium text-ink"><Trans>Don’t allow</Trans></button></div>
        </section>}
      </div>}
      {tagConsentOpen && <div className="fixed inset-0 z-[10001] flex items-end bg-black/45" onClick={() => setTagConsentOpen(false)}><section role="dialog" aria-modal="true" aria-labelledby="tag-consent-title" onClick={(event) => event.stopPropagation()} className={`w-full bg-surface px-5 pb-[max(28px,env(safe-area-inset-bottom))] pt-5 text-ink ${ios ? "rounded-t-[14px]" : "rounded-t-[28px]"}`}>
        <h2 id="tag-consent-title" className="font-serif text-[22px] font-semibold"><Trans>Follow these hashtags?</Trans></h2>
        <p className="mt-2 text-[14px] leading-[1.5] text-ink2"><Trans>Posts with them will show up in your timeline. Paper follows them once your account is made, and you can unfollow any of them in Settings.</Trans></p>
        <div className="mt-4 flex max-h-[30dvh] flex-wrap gap-1.5 overflow-y-auto">{interestTags.map((tag) => <span key={tag} className="rounded-full bg-chip px-2.5 py-1 text-[13px]">#{tag}</span>)}</div>
        <button type="button" onClick={() => answerTagConsent(true)} className="mt-5 h-11 w-full rounded-full bg-accent text-[14px] font-semibold text-white"><Trans>Follow {interestTags.length} hashtags</Trans></button>
        <button type="button" onClick={() => answerTagConsent(false)} className="mt-2 h-11 w-full rounded-full text-[14px] font-semibold text-accent"><Trans>Not now</Trans></button>
      </section></div>}
      {learnHomeOpen && <div className="fixed inset-0 z-[10001] flex items-end bg-black/45" onClick={() => setLearnHomeOpen(false)}><section role="dialog" aria-modal="true" aria-labelledby="home-server-title" onClick={(event) => event.stopPropagation()} className={`w-full bg-surface px-5 pb-[max(28px,env(safe-area-inset-bottom))] pt-5 text-ink ${ios ? "rounded-t-[14px]" : "rounded-t-[28px]"}`}><h2 id="home-server-title" className="font-serif text-[22px] font-semibold"><Trans>What’s a home server?</Trans></h2><p className="mt-3 text-[14px] leading-[1.5]"><Trans>The server that keeps your account, stores your posts and sets the rules you sign up to. Whichever you pick, you can follow and reply to people on any other server.</Trans></p><h3 className="mt-5 text-[14px] font-semibold"><Trans>Can I change it later?</Trans></h3><p className="mt-1 text-[14px] leading-[1.5] text-ink2"><Trans>Yes. You can move your account to another home in Settings and bring your followers with you.</Trans></p><button type="button" onClick={() => setLearnHomeOpen(false)} className="mt-5 h-11 w-full rounded-full bg-accent text-[14px] font-semibold text-white"><Trans>Got it</Trans></button></section></div>}
    </main>
  );
}
