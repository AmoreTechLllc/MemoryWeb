import { useEffect, useRef, useState } from "react";
import Icon from "../../components/ui/Icon";
import { getPlatform } from "../../lib/platform";
import { signIn, signUp } from "../../lib/api/auth";
import { saveApiSession } from "../../lib/api/session";
import { invalidateCurrentProfile, updateCurrentProfile } from "../../lib/api/profile";
import {
  completeOnboarding,
  confirmEmailCode,
  fetchFollowSuggestions,
  followActor,
  saveOnboardingPreferences,
  saveSafetyChoices,
  sendEmailCode,
  uploadProfileImage,
  type FollowableSuggestion,
  type OnboardingPreferences, fetchInterests, type Interest } from "../../lib/api/onboarding";
import { useTheme } from "../../theme/themeContext";
import { useBackLayer } from "../../lib/backButton";

type Step = "cover" | "welcome" | "signin" | "password" | "account" | "verify" | "profile" | "interests" | "home" | "feed" | "safety" | "notify" | "touches" | "done";

// Paper makes and signs in Memory accounts only: one account on our Pod provider, with a WebID and
// ActivityPub actor and an ATProto DID, so it reaches both networks.
const ACCOUNT_DOMAIN = (import.meta.env.VITE_ACCOUNT_DOMAIN?.trim() || "papersns.social").replace(/^\.+|\.+$/g, "");

/** A Bluesky or fediverse address that is not a Memory account: Paper can't sign in with it. */
function outsideAddress(value: string): string | null {
  const input = value.trim().toLowerCase();
  const fediverse = input.match(/^@?[^@\s]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/);
  if (fediverse && input.startsWith("@")) return fediverse[1] === ACCOUNT_DOMAIN ? null : fediverse[1];
  const account = input.replace(/^@/, "");
  if (account.includes("@") || !account.includes(".") || account.endsWith(".")) return null;
  return account.endsWith(`.${ACCOUNT_DOMAIN}`) ? null : account.split(".").slice(1).join(".");
}

const languageCodes: Record<string, string> = { English: "en", "Espa\u00f1ol": "es", "Fran\u00e7ais": "fr", Deutsch: "de", "Portugu\u00eas": "pt", "日本語": "ja" };
const regionCodes: Record<string, string> = { Europe: "europe", "North America": "north_america", "Latin America": "south_america", Asia: "asia", Africa: "africa", Oceania: "oceania" };

const helloWords = ["hello.", "bonjour.", "hola.", "ciao.", "olá.", "hallo.", "merhaba.", "hej.", "こんにちは。", "привет."];
const coverSlides = [
  { publisher: "Harbour Review", title: "The last ferry: a year on the night crossing", image: "/assets/photos/unsplash-1506905925346-21bda4d32df4.avif" },
  { publisher: "The Longshore", title: "Why the town kept its tide clock", image: "/assets/banners/paper-tideclock.avif" },
  { publisher: "Photo", title: "First frost on the allotment this morning", image: "/assets/banners/paper-frost.avif" },
  { publisher: "Field Notes", title: "Forty bus shelters, one zine", image: "/assets/banners/paper-shelters.avif" },
];
const communityRules = [
  "Treat people as people. No harassment, threats or hate.",
  "Add a content warning to sensitive media and spoilers.",
  "No spam, scams or impersonation. Bots carry a label.",
];


export default function OnboardingPage({ onComplete }: { onComplete: () => void }) {
  const ios = getPlatform() === "ios";
  const { pick: themePick, setPick: setThemePick } = useTheme();
  const [step, setStep] = useState<Step>("cover");
  const [coverIndex, setCoverIndex] = useState(0);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [profileSyncStatus, setProfileSyncStatus] = useState<"saving" | "failed" | null>(null);
  const [notificationPrompt, setNotificationPrompt] = useState(false);
  const [mode, setMode] = useState<"in" | "new">("in");
  const [handle, setHandle] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [learnHomeOpen, setLearnHomeOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [profilePhoto, setProfilePhoto] = useState("");
  const [profileHeader, setProfileHeader] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [headerFile, setHeaderFile] = useState<File | null>(null);
  const [code, setCode] = useState("");
  const [codeStatus, setCodeStatus] = useState<"idle" | "sending" | "sent" | "checking" | "failed">("idle");
  const [codeMessage, setCodeMessage] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [interestOptions, setInterestOptions] = useState<Interest[] | null>(null);
  const [interestsFailed, setInterestsFailed] = useState(false);
  const [interestsAttempt, setInterestsAttempt] = useState(0);
  // The person's answer to following their interests' hashtags, for the interests they saw when asked.
  const [tagConsent, setTagConsent] = useState<{ key: string; follow: boolean } | null>(null);
  const [tagConsentOpen, setTagConsentOpen] = useState(false);
  // Where the person goes once they answer the hashtag question: on from the interests step, or on from the feed step.
  const [tagConsentFrom, setTagConsentFrom] = useState<"interests" | "feed">("interests");
  // A code check in flight: the auto-check and the Verify button never send the same code twice.
  const checkingCode = useRef(false);
  // Preference saves run one after another, so a later choice is never overwritten by an earlier save.
  const preferenceSaves = useRef<Promise<unknown>>(Promise.resolve());
  const safetySaves = useRef<Promise<unknown>>(Promise.resolve());
  const [language, setLanguage] = useState("English");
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
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [hello, setHello] = useState(0);
  const host = ACCOUNT_DOMAIN;
  const currentAccountHandle = mode === "new" && username ? `${username}.${host}` : handle;
  const emailDomainCorrections: Record<string, string> = { "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gamil.com": "gmail.com", "gmail.co": "gmail.com", "hotmial.com": "hotmail.com", "outlok.com": "outlook.com", "yahooo.com": "yahoo.com", "icloud.co": "icloud.com", "protonmail.co": "protonmail.com", "proton.m": "proton.me" };
  const [emailLocalPart, emailDomain = ""] = email.trim().toLowerCase().split("@");
  const correctedEmail = emailDomainCorrections[emailDomain] ? `${emailLocalPart}@${emailDomainCorrections[emailDomain]}` : "";
  const passwordStrength = newPassword.length < 8 ? 0 : 1 + (newPassword.length >= 12 ? 1 : 0) + (/[a-z]/i.test(newPassword) && /\d/.test(newPassword) ? 1 : 0) + (/[^a-z0-9]/i.test(newPassword) ? 1 : 0);
  const passwordStrengthLabel = ["Use at least 8 characters", "A start", "Getting stronger", "Strong password", "Very strong password"][passwordStrength];
  const usernameValid = /^[a-z0-9]([a-z0-9-]{1,18})[a-z0-9]$/.test(username);
  const feedFollowCount = selectedPeople.length;
  const feedLevel = feedFollowCount >= 10 ? 3 : feedFollowCount >= 4 ? 2 : feedFollowCount > 0 ? 1 : 0;
  const feedMeterLabel = ["Empty for now", "Quiet", "Lively", "Busy"][feedLevel];
  const feedMeterSub = feedFollowCount ? `About ${feedFollowCount * 4} posts a day in your timeline.` : "Follow 10 or more to start with a lively timeline.";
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
  const canFollowAllSuggested = suggestions.some((person) => !selectedPeople.includes(person.actorUri));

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
  const hashtagNotice = "Your topics’ hashtags weren’t followed yet. Paper tries again when your choices are saved next.";

  // Saving never holds the person up; a failure is shown and every choice can be changed in Settings later.
  const saveChoices = (withSafety: boolean) => {
    const saves: Promise<unknown>[] = [savePreferencesInOrder(preferencesPayload())];
    if (withSafety) {
      // Queued like preference saves: going back and changing the choice can't be undone by an older save.
      const choices = { sensitiveMedia: mediaMode, keywordFilters };
      const save = safetySaves.current.catch(() => undefined).then(() => saveSafetyChoices(choices));
      safetySaves.current = save;
      saves.push(save);
    }
    void Promise.allSettled(saves).then((results) => {
      const first = results[0];
      const hashtagsMissed = first?.status === "fulfilled" && (first.value as { hashtagsFollowed?: boolean | null })?.hashtagsFollowed === false;
      setSaveNotice(results.some((result) => result.status === "rejected") ? "Some of your choices didn’t save. You can set them again in Settings." : hashtagsMissed ? hashtagNotice : "");
    });
  };

  const followSelected = () => {
    const toFollow = selectedPeople.filter((actorUri) => !followedPeople.includes(actorUri));
    if (!toFollow.length) return;
    void (async () => {
      const done: string[] = [];
      let failed = 0;
      // One at a time: each follow is a write to the Pod's outbox.
      for (const actorUri of toFollow) {
        try {
          await followActor(actorUri);
          done.push(actorUri);
        } catch {
          failed += 1;
        }
      }
      setFollowedPeople((current) => [...current, ...done]);
      if (failed) setSaveNotice(`${failed} follow${failed === 1 ? "" : "s"} didn’t go through. You can follow them from their profiles.`);
    })();
  };

  const finish = () => {
    if (mode === "new") void completeOnboarding().catch(() => undefined);
    localStorage.setItem("paper-onboarding-complete", "yes");
    onComplete();
  };
  const turnNotificationsOff = () => setNotificationPrefs({ replies: false, followers: false, requests: false, likes: false });
  const afterNotify = (off: boolean) => {
    const next = off ? { replies: false, followers: false, requests: false, likes: false } : notificationPrefs;
    if (off) turnNotificationsOff();
    void savePreferencesInOrder({ ...preferencesPayload(), notifications: next })
      .then((saved) => setSaveNotice(saved?.hashtagsFollowed === false ? hashtagNotice : ""))
      .catch(() => setSaveNotice("Your notification choices didn’t save. You can set them again in Settings."));
    setStep("touches");
  };
  const startCreate = () => {
    setMode("new"); setLearnHomeOpen(false);
    setAuthError("");
    setHandle(""); setPassword(""); setEmail(""); setNewPassword(""); setUsername(""); setName(""); setBio(""); setProfilePhoto(""); setProfileHeader(""); setPhotoFile(null); setHeaderFile(null); setCode("");
    setCodeStatus("idle"); setCodeMessage(""); setMaskedEmail("");
    setLanguage("English"); setSelectedRegions([]); setSelectedInterests([]); setSelectedPeople([]); setFollowedPeople([]); setSuggestionResult(null); setSaveNotice("");
    setTagConsent(null); setTagConsentOpen(false); setTagConsentFrom("interests");
    setNotificationPrefs({ replies: true, followers: true, requests: false, likes: false });
    setMediaMode("blur"); setWarningMode("collapsed"); setKeywordFilters([]); setKeywordDraft("");
    setSafetyPrefs({ approveFollowers: false, followBack: true, quiet: false, directMessages: false, quotePosts: true });
    setUsernameEdited(false); setStep("interests");
  };
  const startSignInEntry = () => { setMode("in"); setHandle(""); setPassword(""); setAuthError(""); setStep("signin"); };
  const continueSignIn = () => {
    if (!handle.trim()) return;
    const outside = outsideAddress(handle);
    if (outside) {
      setAuthError(`That address is on ${outside}. Paper signs in with Memory accounts, so use your Memory username or email.`);
      return;
    }
    setMode("in");
    setAuthError("");
    setStep("password");
  };
  const submitSignIn = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError("");
    try {
      const session = await signIn(handle.trim(), password);
      saveApiSession(session);
      setName(session.user.name || handle.trim());
      setStep("done");
    } catch (error) {
      setAuthError(errorText(error, "Could not sign in. Please try again."));
    } finally {
      setAuthBusy(false);
    }
  };
  const requestCode = async () => {
    setCodeStatus("sending");
    setCodeMessage("");
    try {
      const result = await sendEmailCode();
      if (result.email) setMaskedEmail(result.email);
      if (result.verified) {
        setStep("feed");
        return;
      }
      setCodeStatus("sent");
    } catch (error) {
      setCodeStatus("failed");
      setCodeMessage(errorText(error, "The code could not be sent. Try again in a few minutes."));
    }
  };
  const submitCode = async () => {
    if (code.length !== 6 || checkingCode.current) return;
    checkingCode.current = true;
    setCodeStatus("checking");
    setCodeMessage("");
    try {
      const result = await confirmEmailCode(code);
      if (result.verified) {
        setStep("feed");
        return;
      }
      setCodeStatus("sent");
    } catch (error) {
      setCode("");
      setCodeStatus("failed");
      setCodeMessage(errorText(error, "That code didn’t work. Try again."));
    } finally {
      checkingCode.current = false;
    }
  };
  const submitSignUp = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError("");
    try {
      const session = await signUp(username.trim().toLowerCase(), email.trim(), newPassword);
      saveApiSession(session);
      setHandle(username.trim());
      setName(name.trim() || username.trim());
      setStep("verify");
      void requestCode();
      setProfileSyncStatus("saving");
      // One after another: each step reads the profile the one before it saved.
      void (async () => {
        await updateCurrentProfile({ name: name.trim() || username.trim(), summary: bio.trim() });
        if (photoFile) await uploadProfileImage("icon", photoFile);
        if (headerFile) await uploadProfileImage("image", headerFile);
        invalidateCurrentProfile();
      })()
        .then(() => setProfileSyncStatus(null))
        .catch(() => setProfileSyncStatus("failed"));
    } catch (error) {
      setAuthError(errorText(error, "Could not create your account. Please try again."));
    } finally {
      setAuthBusy(false);
    }
  };

  // A full code is checked as soon as it is typed or pasted.
  useEffect(() => {
    if (step !== "verify" || code.length !== 6) return;
    const timer = window.setTimeout(() => { void submitCode(); }, 300);
    return () => window.clearTimeout(timer);
    // submitCode reads the current code; re-running on its identity would check the same code twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, code]);

  const toggle = (value: string, selected: string[], update: (next: string[]) => void) =>
    update(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  const addKeywordFilter = () => {
    const term = keywordDraft.trim();
    if (!term || keywordFilters.some((filter) => filter.toLowerCase() === term.toLowerCase())) return;
    setKeywordFilters((current) => [...current, term]);
    setKeywordDraft("");
  };

  const title: Partial<Record<Step, string>> = {
    home: "Your home server", signin: "Welcome back", password: "Enter your password", account: "Sign-in details",
    verify: "Check your inbox", profile: "How should people know you?", interests: "What are you into?", feed: "Build your timeline",
    safety: "Curation and moderation", notify: "Stay in the loop", touches: "Finishing touches", done: mode === "new" ? `You’re all set${name ? `, ${name.trim().split(/\s+/)[0]}` : ""}.` : "You’re all set",
  };
  const description: Partial<Record<Step, string>> = {
    home: "It keeps your account and sets the rules. You can follow anyone on any server, and move later.", signin: "Enter the username or email for your Memory account.",
    password: `Enter the password for ${handle || "your Memory account"}.`,
    account: "Private to you. Used to sign in and to recover your account.",
    verify: `Enter the 6-digit code sent to ${maskedEmail || email || "your email"}.`,
    profile: "Your photo, header, name and bio make up your profile. Your name and handle appear next to everything you post.",
    interests: "Paper uses your topics, language and region to suggest people to follow.", feed: selectedInterests.length ? "People suggested for your interests. You can unfollow anyone later." : "Pick a few topics. Suggestions update as you go.",
    safety: "Decide what reaches you and who can reach you.", notify: "Choose what Paper may tell you about. Your phone asks for permission next.", touches: "Pick how Paper looks. You can change it later in Settings.",
    done: mode === "new" ? "Your account is ready. Your posts reach the ATmosphere and the fediverse." : `Signed in as ${handle}. Your timeline is ready.`,
  };

  const canContinue = () => {
    if (authBusy) return false;
    if (step === "signin") return handle.trim().length > 0;
    if (step === "password") return handle.trim().length > 0 && password.length > 0;
    if (step === "account") return /^[a-z0-9_-]{1,64}$/.test(username.trim().toLowerCase()) && /.+@.+\..+/.test(email) && newPassword.length >= 8;
    if (step === "verify") return code.length === 6 && codeStatus !== "checking" && codeStatus !== "sending";
    if (step === "profile") return name.trim().length > 0 && usernameValid;
    return true;
  };
  const next = () => {
    switch (step) {
      case "cover": setStep("welcome"); break;
      case "welcome": startCreate(); break;
      case "signin": continueSignIn(); break;
      case "password": void submitSignIn(); break;
      case "interests":
        if (selectedInterests.length && interestTags.length && tagConsent?.key !== suggestionKey) { setTagConsentFrom("interests"); setTagConsentOpen(true); }
        else setStep("home");
        break;
      case "home": setStep("profile"); break;
      case "profile": setStep("account"); break;
      case "account": void submitSignUp(); break;
      case "verify": void submitCode(); break;
      case "feed":
        // Topics picked here get the same hashtag question as on the interests step.
        if (selectedInterests.length && interestTags.length && tagConsent?.key !== suggestionKey) { setTagConsentFrom("feed"); setTagConsentOpen(true); }
        else { followSelected(); setStep("safety"); }
        break;
      case "safety": saveChoices(true); setStep("notify"); break;
      case "notify":
        if (Object.values(notificationPrefs).some(Boolean)) setNotificationPrompt(true);
        else afterNotify(false);
        break;
      case "touches": setStep("done"); break;
      case "done": finish(); break;
    }
  };
  // Once the account exists there is no way back to the sign-up steps: they would make a second account.
  const prior: Partial<Record<Step, Step>> = { welcome: "cover", signin: "welcome", password: "signin", interests: "welcome", home: "interests", profile: "home", account: "profile", safety: "feed", notify: "safety", touches: "notify", done: mode === "new" ? "touches" : "password" };
  const noBack: Step[] = ["cover", "welcome", "done", "verify", "feed"];
  const hasBack = !noBack.includes(step);
  const back = () => {
    const previous = prior[step];
    if (previous) setStep(previous);
  };
  // Android back takes the same steps as the Back button, and stops where it stops
  let stepsBack = 0;
  for (let at: Step | undefined = step; at && !noBack.includes(at) && prior[at] && stepsBack < 20; at = prior[at]) stepsBack += 1;
  useBackLayer(stepsBack, back, { global: true });
  useBackLayer(notificationPrompt, () => setNotificationPrompt(false), { global: true });
  useBackLayer(tagConsentOpen, () => setTagConsentOpen(false), { global: true });
  useBackLayer(learnHomeOpen, () => setLearnHomeOpen(false), { global: true });

  const fieldClass = `h-[54px] w-full px-4 text-ink outline-none placeholder:text-ink2 focus:border-accent ${ios ? "rounded-[12px] border-0 bg-surface text-[17px]" : "rounded-[4px] border border-ink2 bg-transparent text-[16px]"}`;
  const choiceClass = "flex min-h-[62px] w-full items-center gap-3 rounded-[14px] border border-rule bg-surface px-4 text-left text-ink transition-colors active:bg-chip";
  const primaryLabel = authBusy ? mode === "new" ? "Creating account…" : "Signing in…" : step === "password" ? "Sign in" : step === "account" ? "Create account" : step === "home" ? "Agree and continue" : step === "verify" ? codeStatus === "checking" ? "Checking…" : "Verify" : step === "notify" ? Object.values(notificationPrefs).some(Boolean) ? "Allow notifications" : "Continue" : step === "done" ? "Start reading" : "Continue";
  const systemFont = ios ? "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif" : "Roboto, system-ui, sans-serif";
  const titleStyle = { fontFamily: systemFont, fontSize: 32, lineHeight: 1.15, fontWeight: ios ? 700 : 400, letterSpacing: ios ? "0.01em" : "0", textAlign: ios ? "center" as const : "left" as const };
  const bodyStyle = { fontFamily: systemFont, fontSize: ios ? 17 : 16, lineHeight: 1.35, textAlign: ios ? "center" as const : "left" as const };
  const headingIcons: Partial<Record<Step, string>> = { password: "lock-key", account: "user", verify: "envelope-simple", interests: "sparkle", feed: "users", safety: "shield-check", notify: "bell", touches: "sparkle" };
  const onboardingChapter = ["interests", "home"].includes(step) ? 0 : ["profile", "account", "verify"].includes(step) ? 1 : ["feed", "safety"].includes(step) ? 2 : 3;
  const chapterNames = ["Home", "You", "Feed", "Ready"];
  const chapterProgress: Partial<Record<Step, number>> = { interests: 1 / 2, home: 1, profile: 1 / 3, account: 2 / 3, verify: 1, feed: 1 / 2, safety: 1, notify: 1 / 3, touches: 2 / 3, done: 1 };
  const effectiveTheme: "light" | "dim" | "dark" = themePick === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dim" : "light") : themePick;

  return (
    <main className="fixed inset-0 z-[10000] flex flex-col bg-bg text-ink" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)", fontFamily: systemFont }}>
      {step !== "cover" && step !== "welcome" && step !== "done" && <header className={`flex shrink-0 items-center ${ios ? "h-[44px] px-2" : "h-[56px] px-1"}`}>
        {hasBack && <button type="button" onClick={back} aria-label="Back" className={`flex items-center gap-1 text-accent ${ios ? "min-h-[44px] px-2 text-[17px]" : "h-12 w-12 justify-center rounded-full text-ink"}`}>
          <Icon name="arrow-left" size={ios ? 22 : 24}/>{ios && "Back"}
        </button>}
        <span className="flex-1" />
        <span className="w-12" />
      </header>}

      {mode === "new" && step !== "cover" && step !== "welcome" && step !== "done" && <div className="mx-auto w-full max-w-[560px] shrink-0 px-6 pb-2 pt-1" aria-label={`Chapter ${onboardingChapter + 1} of 4: ${chapterNames[onboardingChapter]}`}>
        <div className="grid grid-cols-4 gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={onboardingChapter + 1}>{chapterNames.map((chapter, index) => <span key={chapter} className="h-[3px] overflow-hidden rounded-full bg-rule"><span className="block h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: index < onboardingChapter ? "100%" : index === onboardingChapter ? `${(chapterProgress[step] ?? 0) * 100}%` : "0%" }} /></span>)}</div>
      </div>}

      {step === "cover" ? <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <button type="button" onClick={() => setCoverIndex((index) => (index + 1) % coverSlides.length)} aria-label="Next story" className="relative flex min-h-0 flex-1 w-full shrink items-center justify-center border-0 bg-transparent p-0" style={{ marginTop: ios ? 50 : 34 }}>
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
            <span className="text-[14px] leading-[1.4] text-ink2">Stories people are reading today.</span>
          </div>
          <button type="button" onClick={() => setStep("welcome")} aria-label="Get started" className="grid h-[60px] w-[60px] flex-none place-items-center rounded-full border-0 bg-accent text-white shadow-[0_6px_16px_-8px_color-mix(in_oklab,var(--accent)_70%,transparent)] active:scale-[0.96]"><Icon name="arrow-right" size={24}/></button>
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
            <p className="mt-[18px] max-w-[320px] font-serif text-[27px] italic leading-[1.2] tracking-[-0.01em] text-ink2">Bluesky and the fediverse, read together in one quiet timeline.</p>
          </div>
          <div className="mt-auto flex items-center gap-[10px] pb-2 pt-10 font-mono text-[11px] uppercase tracking-[0.05em] text-ink2"><span className="h-px flex-1 bg-rule"/>About three minutes<span className="h-px flex-1 bg-rule"/></div>
        </section>
        <footer className="mx-auto flex w-full max-w-[560px] shrink-0 flex-col items-center gap-0 px-6 pb-2 pt-1">
          <button type="button" onClick={startCreate} className="h-[50px] min-w-[210px] rounded-full bg-accent px-8 text-[17px] font-semibold text-white">Create account</button>
          <button type="button" onClick={startSignInEntry} className="min-h-11 px-4 text-[17px] text-accent">I already have an account</button>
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
              <span className="font-serif text-[24px] font-semibold leading-[1.15] tracking-[-0.015em]">{name.trim() || "Your name"}</span>
              <span className="break-all font-mono text-[12px] text-ink2">{currentAccountHandle}</span>
            </div>
            {bio.trim() && <p className="whitespace-pre-wrap text-[15px] leading-[1.45]">{bio}</p>}
            <div className="grid grid-cols-3 gap-[10px] border-t border-rule pt-3">
              {[[followedPeople.length, "Following"], [keywordFilters.length, "Filters"], [selectedInterests.length, "Interests"]].map(([count, label]) => <div key={label} className="flex min-w-0 flex-col gap-0.5"><span className="text-[20px] font-semibold tabular-nums">{count}</span><span className="text-[12px] leading-[1.3] text-ink2">{label}</span></div>)}
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-rule bg-ink/[0.04] px-[18px] py-[10px] text-[13px] text-ink2">
            <span className="flex items-center gap-1.5"><Icon name={Object.values(notificationPrefs).some(Boolean) ? "bell" : "bell-slash"} size={15}/>{Object.values(notificationPrefs).some(Boolean) ? "Notifications on" : "Notifications off"}</span>
            <span className="flex items-center gap-1.5"><Icon name="circle-half" size={15}/>{effectiveTheme.charAt(0).toUpperCase() + effectiveTheme.slice(1)} appearance</span>
          </div>
        </article>}
        <div className="flex-1" />
        <button type="button" onClick={finish} aria-label="Go to your timeline" className="mx-auto mt-6 grid h-[52px] w-[52px] flex-none place-items-center rounded-full border-0 bg-accent text-white shadow-[0_6px_16px_-8px_color-mix(in_oklab,var(--accent)_70%,transparent)] active:scale-[0.96]"><Icon name="arrow-right" size={21}/></button>
      </section> : <>
        <section className="flex-1 overflow-y-auto px-0 pb-5 pt-0">
          {(step === "home" || step === "signin" || step === "password" || step === "account" || step === "verify" || step === "profile" || step === "interests" || step === "feed" || step === "safety" || step === "notify" || step === "touches") && <div className={`mx-auto flex w-full max-w-[560px] flex-col px-6 ${ios ? "items-center pt-2 text-center" : "items-start pt-3 text-left"}`}>
            {step === "home" && <span className="mb-[10px] grid h-[72px] w-[72px] place-items-center rounded-[17px] bg-accent font-serif text-[44px] font-semibold text-white">P</span>}
            {headingIcons[step] && <Icon name={headingIcons[step]!} size={ios ? 58 : 34} className="mb-[10px] text-accent"/>}
            {mode === "new" && <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-accent">{chapterNames[onboardingChapter]} · {onboardingChapter + 1} of 4</span>}
            <h1 style={titleStyle}>{title[step]}</h1>
            <p className="mt-2 max-w-[320px] text-ink2" style={bodyStyle}>{description[step]}</p>
            {profileSyncStatus === "saving" && <p role="status" className="mt-2 max-w-[320px] text-[12px] text-ink2">Your account is created. Saving your profile details…</p>}
            {saveNotice && <p role="status" className="mt-2 max-w-[320px] text-[12px] text-ink2">{saveNotice}</p>}
            {profileSyncStatus === "failed" && <p role="status" className="mt-2 max-w-[320px] text-[12px] text-ink2">Your account is created, but your profile details didn’t save. You can add them from Edit profile.</p>}
          </div>}

          <div className="mx-auto mt-6 flex w-full max-w-[560px] flex-col gap-0 px-[18px]">
            {step === "home" && <div className="flex flex-col gap-4">
              <div><p className="mb-2 px-4 text-[13px] font-medium text-ink2">Your server</p><div className="flex w-full items-center gap-3 rounded-[14px] bg-surface px-4 py-3 text-left">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent font-serif text-[21px] font-semibold text-white">P</span>
                <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">{host}</span><span className="block text-[13px] text-ink2">Memory · reaches the ATmosphere and the fediverse</span></span>
              </div><p className="px-4 pt-2 text-[12px] leading-[1.4] text-ink2">Your account is a Pod on this server, with one identity on both networks. Your posts reach the ATmosphere and the fediverse.</p></div>
              <div><p className="mb-2 px-4 text-[13px] font-medium text-ink2">House rules</p><div className="overflow-hidden rounded-[14px] bg-surface text-left">
                {communityRules.map((rule, index) => <div key={rule} className="flex gap-[14px] border-b border-rule px-4 py-3 last:border-0"><span className="shrink-0 pt-0.5 font-mono text-[12px] text-accent">0{index + 1}</span><span className="text-[14px] leading-[1.4]">{rule}</span></div>)}
              </div></div>
              <button type="button" onClick={() => setLearnHomeOpen(true)} className="self-start px-4 py-1 text-[14px] text-accent"><Icon name="question" size={18} className="mr-2 inline-block"/>What’s a home server?</button>
            </div>}
            {step === "signin" && <>
              <input autoComplete="username" autoCapitalize="none" spellCheck={false} value={handle} onChange={(e) => { setHandle(e.target.value); setAuthError(""); }} placeholder="Username or email" className={fieldClass}/>
              <div className="flex min-h-[36px] items-center gap-[10px] px-1" aria-live="polite">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent font-serif text-[19px] font-semibold text-white">P</span>
                <span className="min-w-0 text-left"><span className="block text-[13px] font-semibold">Memory account</span><span className="block truncate font-mono text-[11px] tracking-[0.02em] text-ink2">Use your Memory username or sign-up email</span></span>
              </div>
              {authError && <p role="alert" className="px-1 text-left text-[13px] text-red-600">{authError}</p>}
            </>}
            {step === "password" && <><div className="flex items-center gap-2 self-center rounded-full bg-chip px-3 py-1.5 text-[13px]">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent font-serif font-semibold text-white">P</span>
              {handle}
            </div><input autoComplete="current-password" type="password" value={password} onChange={(e) => { setPassword(e.target.value); setAuthError(""); }} placeholder="Password" className={fieldClass}/>{authError && <p role="alert" className="px-1 text-left text-[13px] text-red-600">{authError}</p>}</>}
            {step === "account" && <div className="flex flex-col gap-[14px]">
              <div className={`overflow-hidden border border-rule bg-surface ${ios ? "rounded-[12px]" : "rounded-[16px]"}`}>
                <label className={`flex items-center gap-3 border-b border-rule px-4 last:border-0 ${ios ? "min-h-[44px]" : "min-h-[56px]"}`}>
                  <span className="w-[92px] shrink-0 text-left" style={{ fontSize: ios ? 17 : 16 }}>Email</span>
                  <input type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" className="min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-ink2" style={{ fontSize: ios ? 17 : 16 }} />
                </label>
                <label className={`flex items-center gap-3 border-b border-rule px-4 last:border-0 ${ios ? "min-h-[44px]" : "min-h-[56px]"}`}>
                  <span className="w-[92px] shrink-0 text-left" style={{ fontSize: ios ? 17 : 16 }}>Password</span>
                  <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => { setNewPassword(e.target.value); setAuthError(""); }} placeholder="8 characters or more" className="min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-ink2" style={{ fontSize: ios ? 17 : 16 }} />
                </label>
                <div className={`flex items-center gap-3 px-4 ${ios ? "min-h-[44px]" : "min-h-[56px]"}`}><span className="w-[92px] shrink-0 text-left" style={{ fontSize: ios ? 17 : 16 }}>Age</span><span className="flex-1 text-right text-ink2" style={{ fontSize: ios ? 17 : 16 }}>18 or over</span><Icon name="lock-key" size={16} className="text-ink2"/></div>
              </div>
              <div className="flex flex-col gap-1.5 px-4"><div className="flex gap-1">{[0, 1, 2, 3].map((level) => <span key={level} className={`h-1 flex-1 rounded-full ${passwordStrength > level ? "bg-accent" : "bg-rule"}`} />)}</div><span className="text-[12px] text-ink2">{passwordStrengthLabel}</span></div>
              <div className="flex flex-col gap-1 px-1 text-left text-[12px] leading-[1.4] text-ink2"><span>{ios ? "iOS" : "Google Play"} shares only your age range with Paper, never your birth date. You need to be 13 or older to join.</span><span>By continuing you agree to the <button type="button" className="text-accent">Terms</button> and <button type="button" className="text-accent">Privacy Policy</button>.</span></div>
              {correctedEmail && <button type="button" onClick={() => setEmail(correctedEmail)} className="self-start px-1 text-[13px] text-accent">Use {correctedEmail}</button>}
              {authBusy && <p role="status" className="px-1 text-left text-[12px] leading-[1.4] text-ink2">Creating your account and private pod. This can take a minute on this server. Keep this page open; the button is locked while it finishes.</p>}
              {authError && <p role="alert" className="px-1 text-left text-[13px] text-red-600">{authError}</p>}
            </div>}
            {step === "verify" && <>
              <input autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, 6)); setCodeMessage(""); }} placeholder="000000" disabled={codeStatus === "checking"} className={`${fieldClass} text-center font-mono text-[24px] tracking-[0.35em]`}/>
              <p role="status" aria-live="polite" className={`px-1 py-2 text-center text-[13px] ${codeStatus === "failed" ? "text-red-600" : "text-ink2"}`}>
                {codeMessage || (codeStatus === "sending" ? "Sending your code…" : codeStatus === "checking" ? "Checking your code…" : codeStatus === "sent" ? "The code works for 15 minutes." : "")}
              </p>
              <button type="button" onClick={() => { setCode(""); void requestCode(); }} disabled={codeStatus === "sending" || codeStatus === "checking"} className="self-center py-2 text-[13px] text-accent disabled:opacity-45"><Icon name="envelope-simple" size={16} className="mr-2 inline-block"/>Send a new code</button>
            </>}
            {step === "profile" && <>
              <div className="flex w-full flex-col gap-3">
                <label className="relative grid aspect-[3/1] w-full cursor-pointer place-items-center overflow-hidden rounded-[14px] border border-rule bg-surface text-[13px] text-ink2">
                  {profileHeader ? <img src={profileHeader} alt="Profile header preview" className="absolute inset-0 h-full w-full object-cover" /> : <span className="flex items-center gap-2"><Icon name="image" size={19}/>Add a header</span>}
                  <input type="file" accept="image/avif,image/gif,image/jpeg,image/png,image/webp" aria-label="Upload profile header" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const file = e.target.files?.[0]; if (file) { if (profileHeader) URL.revokeObjectURL(profileHeader); setProfileHeader(URL.createObjectURL(file)); setHeaderFile(file); } }} />
                </label>
                <div className="flex items-center gap-3">
                  <label className="relative grid h-14 w-14 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full border border-rule bg-surface text-ink2">
                    {profilePhoto ? <img src={profilePhoto} alt="Profile photo preview" className="absolute inset-0 h-full w-full object-cover" /> : <Icon name="camera" size={20}/>}
                    <input type="file" accept="image/avif,image/gif,image/jpeg,image/png,image/webp" aria-label="Upload profile photo" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const file = e.target.files?.[0]; if (file) { if (profilePhoto) URL.revokeObjectURL(profilePhoto); setProfilePhoto(URL.createObjectURL(file)); setPhotoFile(file); } }} />
                  </label>
                  <span className="text-[12px] text-ink2">Photo and header are optional. They go on your public profile.</span>
                </div>
              </div>
              <input autoComplete="name" value={name} onChange={(e) => { setName(e.target.value); if (!usernameEdited) setUsername(e.target.value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 20)); }} placeholder="Name" className={fieldClass}/>
              <div className="flex h-[54px] w-full items-center rounded-[14px] border border-rule bg-surface px-4"><span className="text-ink2">@</span><input autoCapitalize="none" autoComplete="username" value={username} onChange={(e) => { setUsername(e.target.value.toLowerCase()); setUsernameEdited(true); }} placeholder="handle" className="h-full min-w-0 flex-1 bg-transparent pl-1 text-[15px] outline-none"/><span className="max-w-[140px] truncate text-[12px] text-ink2">.{host}</span></div>
              {username && (usernameValid ? <p className="px-1 text-left text-[12px] text-ink2">You’ll be @{username}.{host}. We check that it’s free when you create the account.</p> : <p className="px-1 text-left text-[12px] text-ink2">Use 3 to 20 letters, numbers or hyphens.</p>)}
              <textarea value={bio} onChange={(e) => setBio(e.target.value.slice(0, 160))} placeholder="Bio (optional)" rows={3} className="w-full resize-none rounded-[14px] border border-rule bg-surface p-4 text-[15px] text-ink outline-none placeholder:text-ink2" aria-label="Bio" />
              <p className="px-1 text-right text-[11px] text-ink2">{bio.length}/160</p>
              <p className="px-1 text-left text-[11px] font-mono uppercase tracking-[0.06em] text-ink2">How you’ll appear</p>
              <div className="overflow-hidden rounded-[14px] bg-surface text-left"><div className="relative h-20 bg-chip">{profileHeader && <img src={profileHeader} alt="" className="h-full w-full object-cover"/>}<span className="absolute -bottom-5 left-4 grid h-12 w-12 place-items-center overflow-hidden rounded-full border-2 border-surface bg-accent font-serif text-[19px] font-semibold text-white">{profilePhoto ? <img src={profilePhoto} alt="" className="h-full w-full object-cover"/> : name.trim().charAt(0).toUpperCase() || "?"}</span></div><div className="px-4 pb-4 pt-7"><p className="text-[15px] font-semibold">{name || "Your name"}</p><p className="text-[12px] text-ink2">@{username || "handle"}.{host}</p>{bio && <p className="mt-2 whitespace-pre-wrap text-[13px]">{bio}</p>}</div></div>
            </>}
            {step === "interests" && <>
              <div className="mb-5 flex w-full flex-col gap-3 rounded-[14px] border border-rule bg-surface p-4 text-left">
                <div><p className="mb-2 px-1 text-[13px] text-ink2">Language</p><div className="flex flex-wrap gap-[7px]">{["English", "Español", "Français", "Deutsch", "Português", "日本語"].map((item) => <button key={item} type="button" aria-pressed={language === item} onClick={() => setLanguage(item)} className={`min-h-[38px] rounded-full border px-[14px] text-[14px] font-medium ${language === item ? "border-accent bg-accent text-white" : "border-rule bg-surface text-ink"}`}>{item}</button>)}</div></div>
                <div><p className="mb-2 px-1 text-[13px] text-ink2">Region · up to two</p><div className="flex flex-wrap gap-2">{["Europe", "North America", "Latin America", "Asia", "Africa", "Oceania"].map((item) => { const selected = selectedRegions.includes(item); return <button key={item} type="button" aria-pressed={selected} disabled={!selected && selectedRegions.length >= 2} onClick={() => toggle(item, selectedRegions, setSelectedRegions)} className={`min-h-8 rounded-full border px-3 text-[12px] disabled:opacity-40 ${selected ? "border-accent bg-accent text-white" : "border-rule bg-bg text-ink"}`}>{item}</button>; })}</div></div>
              </div>
              <p className="mb-2 text-[11px] font-mono uppercase tracking-[0.08em] text-ink2">Interests</p>
              <div className="mb-5 flex flex-wrap justify-center gap-[7px]">
              {interestOptions?.map((item) => {
                const selected = selectedInterests.includes(item.id);
                return <button key={item.id} type="button" aria-pressed={selected} onClick={() => toggle(item.id, selectedInterests, setSelectedInterests)} className={`min-h-[38px] rounded-full border px-[14px] text-[14px] font-medium transition-colors ${selected ? "border-accent bg-accent text-white" : "border-rule bg-surface text-ink"}`}>{item.label}</button>;
              })}
              {!interestOptions && !interestsFailed && <p role="status" className="text-[13px] text-ink2">Loading topics…</p>}
              {!interestOptions && interestsFailed && <p role="status" className="text-[13px] text-ink2">Topics didn’t load. <button type="button" onClick={() => { setInterestsFailed(false); setInterestsAttempt((value) => value + 1); }} className="font-semibold text-accent">Try again</button></p>}
              </div>
            </>}
            {step === "feed" && <>
              <section className="mb-5 flex flex-col gap-3 rounded-[14px] bg-surface p-4">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1"><p className="font-serif text-[20px] font-medium tracking-[-0.01em]">{feedMeterLabel}{feedFollowCount > 0 && ` · ${feedFollowCount} following`}</p><p className="mt-0.5 text-[13px] leading-[1.4] text-ink2">{feedMeterSub}</p></div>
                  {canFollowAllSuggested && suggestions.length > 0 && <button type="button" onClick={() => setSelectedPeople([...new Set([...followedPeople, ...suggestions.map((person) => person.actorUri)])])} className="shrink-0 rounded-full border border-accent px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.04em] text-accent">Follow all</button>}
                </div>
                <div className="flex gap-1" role="progressbar" aria-label="Timeline activity" aria-valuemin={0} aria-valuemax={3} aria-valuenow={feedLevel}>{[0, 1, 2].map((level) => <span key={level} className={`h-1 flex-1 rounded-full ${level < feedLevel ? "bg-accent" : "bg-rule"}`} />)}</div>
              </section>
              {selectedInterests.length === 0 ? <><p className="mb-3 text-[13px] text-ink2">Pick a few topics to see people suggested for you.</p><div className="flex flex-wrap gap-[7px]">{(interestOptions ?? []).map((item) => { const selected = selectedInterests.includes(item.id); return <button key={item.id} type="button" aria-pressed={selected} onClick={() => toggle(item.id, selectedInterests, setSelectedInterests)} className={`min-h-[36px] rounded-full border px-3 text-[13px] ${selected ? "border-accent bg-accent text-white" : "border-rule bg-surface text-ink"}`}>{item.label}</button>; })}</div></> : <>
                <p className="mb-3 text-[11px] font-mono uppercase tracking-[0.08em] text-ink2">People</p>
                {suggestionsState === "loading" && <p role="status" className="text-[13px] text-ink2">Finding people for your interests…</p>}
                {suggestionsState === "failed" && <p role="status" className="text-[13px] text-ink2">Suggestions didn’t load. You can find people to follow from Search later.</p>}
                {suggestionsState === "ready" && suggestions.length === 0 && <p className="text-[13px] text-ink2">No suggestions for these interests yet. You can find people to follow from Search.</p>}
                {suggestions.map((person) => {
                  const label = person.name || person.handle || new URL(person.actorUri).hostname;
                  const selected = selectedPeople.includes(person.actorUri);
                  // A follow already sent can't be taken back here (onboarding has no unfollow), so it stays on.
                  const alreadyFollowed = followedPeople.includes(person.actorUri);
                  return <button key={person.actorUri} type="button" aria-pressed={selected} disabled={alreadyFollowed} onClick={() => toggle(person.actorUri, selectedPeople, setSelectedPeople)} className={`${choiceClass} min-h-[54px] ${selected ? "border-accent" : ""}`}>
                    <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-chip font-serif font-semibold">{person.avatarUrl ? <img src={person.avatarUrl} alt="" className="h-full w-full object-cover"/> : label.split(" ").map((part) => part[0]).join("").slice(0, 2)}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{label}</span>{(person.handle || person.note) && <span className="block truncate text-[12px] text-ink2">{person.note || person.handle}</span>}</span>
                    <span className="text-[12px] font-semibold text-accent">{alreadyFollowed ? "Followed" : selected ? "Following" : "Follow"}</span>
                  </button>;
                })}
                {suggestions.length > 0 && <p className="mt-3 text-center text-[13px] text-ink2">Your timeline starts with {selectedPeople.length} follows.</p>}
              </>}
            </>}
            {step === "safety" && <div className="flex w-full flex-col gap-3">
              <section className="flex flex-col gap-2 rounded-[14px] bg-surface p-4">
                <p className="text-[13px] font-semibold">Sensitive media</p>
                <div className="flex rounded-[10px] bg-chip p-[3px]">{([ ["blur", "Blur"], ["show", "Show"], ["hide", "Hide"] ] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={mediaMode === value} onClick={() => setMediaMode(value)} className={`h-[34px] flex-1 rounded-[8px] text-[11px] font-mono uppercase ${mediaMode === value ? "bg-surface font-semibold text-ink shadow-sm" : "text-ink2"}`}>{label}</button>)}</div>
                <p className="text-[12px] leading-[1.4] text-ink2">{{ blur: "Marked photos and videos stay blurred until you tap them.", show: "Marked photos and videos show as posted.", hide: "Posts with marked photos or videos don’t appear." }[mediaMode]}</p>
                <p className="pt-2 text-[13px] font-semibold">Content warnings</p>
                <div className="flex rounded-[10px] bg-chip p-[3px]">{([ ["collapsed", "Collapsed"], ["expanded", "Expanded"] ] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={warningMode === value} onClick={() => setWarningMode(value)} className={`h-[34px] flex-1 rounded-[8px] text-[11px] font-mono uppercase ${warningMode === value ? "bg-surface font-semibold text-ink shadow-sm" : "text-ink2"}`}>{label}</button>)}</div>
                <p className="text-[12px] leading-[1.4] text-ink2">{warningMode === "collapsed" ? "You see the warning first and the post on tap." : "Posts open with the warning shown above them."}</p>
              </section>
              <section className="flex flex-col gap-2 rounded-[14px] bg-surface p-4">
                <div><p className="text-[13px] font-semibold">Keyword filters</p><p className="mt-1 text-[12px] text-ink2">Filter a word, phrase or whole topic. Matching also catches the hashtag: “Spoilers” covers #spoilers too.</p></div>
                <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); addKeywordFilter(); }}><input value={keywordDraft} onChange={(event) => setKeywordDraft(event.target.value)} placeholder="Add a word or phrase" className="h-10 min-w-0 flex-1 rounded-full border border-rule bg-bg px-3 text-[13px] outline-none"/><button type="submit" disabled={!keywordDraft.trim()} className="h-10 rounded-full bg-chip px-4 text-[13px] font-semibold text-accent disabled:opacity-45">Add</button></form>
                {keywordFilters.length > 0 && <div className="flex flex-wrap gap-2">{keywordFilters.map((term) => <button key={term} type="button" aria-label={`Remove ${term} filter`} onClick={() => setKeywordFilters((current) => current.filter((item) => item !== term))} className="rounded-full bg-chip px-3 py-1.5 text-[12px]">{term} <span className="pl-1 text-ink2" aria-hidden="true">×</span></button>)}</div>}
                <p className="text-[12px] font-medium text-ink2">Suggested</p><div className="flex flex-wrap gap-2">{["Spoilers", "Politics", "Crypto"].filter((term) => !keywordFilters.includes(term)).map((term) => <button key={term} type="button" onClick={() => { setKeywordFilters((current) => [...current, term]); }} className="rounded-full border border-rule px-3 py-1.5 text-[12px] text-ink2">+ {term}</button>)}</div>
              </section>
              <section className="flex flex-col gap-1 rounded-[14px] bg-surface p-4"><p className="mb-1 text-[13px] font-semibold">Requests</p>
                <label className="flex min-h-[48px] items-center gap-3 text-[13px]"><input type="checkbox" checked={safetyPrefs.approveFollowers} onChange={(event) => setSafetyPrefs((current) => ({ ...current, approveFollowers: event.target.checked }))} className="accent-accent"/><span>Approve new followers</span></label>
                {safetyPrefs.approveFollowers && <label className="flex min-h-[48px] items-center gap-3 text-[13px]"><input type="checkbox" checked={safetyPrefs.followBack} onChange={(event) => setSafetyPrefs((current) => ({ ...current, followBack: event.target.checked }))} className="accent-accent"/><span>Follow back when I approve</span></label>}
                <p className="text-[12px] leading-[1.4] text-ink2">Follower approval is saved now and switches on in a later update.</p>
                <p className="border-t border-rule pt-3 text-[12px] leading-[1.4] text-ink2">Moderators on {host} handle spam, abuse and blocking whole servers. You can report any post or account, and block or mute anyone from the post menu.</p>
              </section>
              <section className="flex flex-col gap-1 rounded-[14px] bg-surface p-4"><p className="mb-1 text-[13px] font-semibold">Who can reach you</p>
                {([["quiet", "Filter notifications from accounts newer than 30 days"], ["directMessages", "Only people you follow can message you"], ["quotePosts", "Let people quote your posts"]] as const).map(([key, label]) => <label key={key} className="flex min-h-[48px] items-center gap-3 text-[13px]"><input type="checkbox" checked={safetyPrefs[key]} onChange={(event) => setSafetyPrefs((current) => ({ ...current, [key]: event.target.checked }))} className="accent-accent"/><span>{label}</span></label>)}
                <p className="text-[12px] leading-[1.4] text-ink2">Message and quote limits are saved now and switch on in a later update.</p>
              </section>
            </div>}
            {step === "notify" && <div className="flex flex-col gap-2">
              <p className="px-4 text-[13px] font-medium text-ink2">Notify me about</p>
              <div className="overflow-hidden bg-surface" style={{ borderRadius: ios ? 12 : 16 }}>
              {([
                ["replies", "Replies and mentions"],
                ["followers", "New followers"],
                ...(safetyPrefs.approveFollowers ? [["requests", "Follow requests"] as const] : []),
                ["likes", "Likes and reposts"],
              ] as const).map(([key, label]) => {
                const enabled = notificationPrefs[key];
                return <div key={key} className="flex min-h-[52px] items-center gap-3 border-b border-rule px-4 last:border-0">
                  <span className="flex-1" style={{ fontSize: ios ? 17 : 16 }}>{label}</span>
                  <button type="button" role="switch" aria-checked={enabled} aria-label={label} onClick={() => setNotificationPrefs((current) => ({ ...current, [key]: !current[key] }))} className="relative shrink-0 border-0 p-0" style={{ width: ios ? 51 : 52, height: ios ? 31 : 32, borderRadius: 18, background: enabled ? (ios ? "#34c759" : "var(--accent)") : "var(--chip)", border: !ios && !enabled ? "2px solid var(--ink2)" : "none" }}>
                    <span className="absolute rounded-full bg-white shadow" style={{ top: ios ? 2 : enabled ? 4 : 6, left: enabled ? (ios ? 22 : 24) : ios ? 2 : 6, width: enabled ? (ios ? 27 : 24) : ios ? 27 : 16, height: enabled ? (ios ? 27 : 24) : ios ? 27 : 16 }}/>
                  </button>
                </div>;
              })}
              <p className="px-4 py-3 text-[12px] leading-[1.4] text-ink2">{Object.values(notificationPrefs).some(Boolean) ? "Paper only sends what you switch on here. You can fine-tune each account later." : "Everything is off. You can turn notifications on later in Settings."}</p>
              </div>
            </div>}
            {step === "touches" && <div className="w-full">
              <p className="mb-2 px-1 text-[13px] font-medium text-ink2">Appearance</p>
              <div className="grid grid-cols-3 gap-2">{([ ["light", "Light", "#f2f0ea", "#fffefb", "#16150f"], ["dim", "Dim", "#191c22", "#242830", "#f3f1ed"], ["dark", "Dark", "#101114", "#131418", "#f2efe9"] ] as const).map(([value, label, bg, surface, ink]) => <button key={value} type="button" aria-pressed={effectiveTheme === value} onClick={() => setThemePick(value)} className={`flex flex-col items-center gap-2 rounded-[14px] border-2 p-2 ${effectiveTheme === value ? "border-accent" : "border-transparent"}`}><span className="flex h-[54px] w-full flex-col gap-1.5 rounded-[8px] border border-rule p-2" style={{ backgroundColor: bg }}><span className="h-3 rounded-[4px]" style={{ backgroundColor: surface }}/><span className="h-1 w-3/4 rounded-full" style={{ backgroundColor: ink }}/><span className="h-1 w-1/2 rounded-full" style={{ backgroundColor: ink, opacity: 0.55 }}/></span><span className="text-[13px] font-semibold">{label}</span></button>)}</div>
            </div>}
          </div>
        </section>
        <footer className={`mx-auto flex w-full max-w-[560px] shrink-0 ${ios ? "flex-col items-center gap-0 px-6 pb-2 pt-1" : step === "home" ? "items-center justify-center px-6 pb-1 pt-1" : "flex-row-reverse items-center justify-between gap-2 px-6 pb-1 pt-1"}`}>
          {<button type="button" onClick={next} disabled={!canContinue()} className={`h-10 rounded-full bg-accent text-white disabled:opacity-45 ${ios ? "min-w-[160px] px-8 text-[17px] font-semibold" : "px-6 text-[14px] font-medium"}`} aria-busy={authBusy}>{primaryLabel}</button>}
          {step === "password" && <span className={`text-ink2 ${ios ? "min-h-[40px] px-4 text-[14px]" : "px-3 text-[12px]"}`}>Password recovery isn’t available yet.</span>}
          {step === "signin" && <button type="button" onClick={startCreate} className={`text-accent ${ios ? "min-h-[40px] px-4 text-[17px]" : "h-10 rounded-full px-3 text-[14px] font-medium"}`}>Create an account instead</button>}
          {step === "verify" && <button type="button" onClick={() => setStep("feed")} className={`min-h-10 text-accent ${ios ? "px-4 text-[17px]" : "rounded-full px-3 text-[14px] font-medium"}`}>Verify later</button>}
          {["interests", "feed"].includes(step) && <button type="button" onClick={next} className={`min-h-10 text-accent ${ios ? "px-4 text-[17px]" : "rounded-full px-3 text-[14px] font-medium"}`}>Skip</button>}
          {step === "notify" && <button type="button" onClick={() => afterNotify(true)} className={`min-h-10 text-accent ${ios ? "px-4 text-[17px]" : "rounded-full px-3 text-[14px] font-medium"}`}>Not now</button>}
        </footer>
      </>}
      {notificationPrompt && <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/45 px-6" onClick={() => setNotificationPrompt(false)}>
        {ios ? <section role="dialog" aria-modal="true" aria-labelledby="notification-prompt-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-[270px] overflow-hidden rounded-[14px] bg-surface text-center text-ink shadow-2xl">
          <div className="flex flex-col gap-1 px-4 pb-4 pt-[19px]"><h2 id="notification-prompt-title" className="text-[17px] font-semibold leading-[1.3]">“Paper” Would Like to Send You Notifications</h2><p className="text-[13px] leading-[1.4]">Notifications may include alerts, sounds and icon badges. You can change this in Settings.</p></div>
          <div className="flex border-t border-rule"><button type="button" onClick={() => { setNotificationPrompt(false); afterNotify(true); }} className="h-11 flex-1 border-r border-rule text-[17px] text-accent">Don’t Allow</button><button type="button" onClick={() => { setNotificationPrompt(false); afterNotify(false); }} className="h-11 flex-1 text-[17px] font-semibold text-accent">Allow</button></div>
        </section> : <section role="dialog" aria-modal="true" aria-labelledby="notification-prompt-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-[360px] rounded-[28px] bg-surface px-6 py-6 text-center text-ink shadow-2xl">
          <Icon name="bell" size={24} className="mx-auto text-accent"/><h2 id="notification-prompt-title" className="mt-4 text-[22px] leading-[1.3]">Allow Paper to send you notifications?</h2>
          <div className="mt-5 flex flex-col gap-2"><button type="button" onClick={() => { setNotificationPrompt(false); afterNotify(false); }} className="h-11 rounded-full bg-accent text-[14px] font-medium text-white">Allow</button><button type="button" onClick={() => { setNotificationPrompt(false); afterNotify(true); }} className="h-11 rounded-full bg-chip text-[14px] font-medium text-ink">Don’t allow</button></div>
        </section>}
      </div>}
      {tagConsentOpen && <div className="fixed inset-0 z-[10001] flex items-end bg-black/45" onClick={() => setTagConsentOpen(false)}><section role="dialog" aria-modal="true" aria-labelledby="tag-consent-title" onClick={(event) => event.stopPropagation()} className={`w-full bg-surface px-5 pb-[max(28px,env(safe-area-inset-bottom))] pt-5 text-ink ${ios ? "rounded-t-[14px]" : "rounded-t-[28px]"}`}>
        <h2 id="tag-consent-title" className="font-serif text-[22px] font-semibold">Follow these hashtags?</h2>
        <p className="mt-2 text-[14px] leading-[1.5] text-ink2">Posts with them will show up in your timeline. Paper follows them once your account is made, and you can unfollow any of them in Settings.</p>
        <div className="mt-4 flex max-h-[30dvh] flex-wrap gap-1.5 overflow-y-auto">{interestTags.map((tag) => <span key={tag} className="rounded-full bg-chip px-2.5 py-1 text-[13px]">#{tag}</span>)}</div>
        <button type="button" onClick={() => answerTagConsent(true)} className="mt-5 h-11 w-full rounded-full bg-accent text-[14px] font-semibold text-white">Follow {interestTags.length} hashtags</button>
        <button type="button" onClick={() => answerTagConsent(false)} className="mt-2 h-11 w-full rounded-full text-[14px] font-semibold text-accent">Not now</button>
      </section></div>}
      {learnHomeOpen && <div className="fixed inset-0 z-[10001] flex items-end bg-black/45" onClick={() => setLearnHomeOpen(false)}><section role="dialog" aria-modal="true" aria-labelledby="home-server-title" onClick={(event) => event.stopPropagation()} className={`w-full bg-surface px-5 pb-[max(28px,env(safe-area-inset-bottom))] pt-5 text-ink ${ios ? "rounded-t-[14px]" : "rounded-t-[28px]"}`}><h2 id="home-server-title" className="font-serif text-[22px] font-semibold">What’s a home server?</h2><p className="mt-3 text-[14px] leading-[1.5]">The server that keeps your account, stores your posts and sets the rules you sign up to. Whichever you pick, you can follow and reply to people on any other server.</p><h3 className="mt-5 text-[14px] font-semibold">Can I change it later?</h3><p className="mt-1 text-[14px] leading-[1.5] text-ink2">Yes. You can move your account to another home in Settings and bring your followers with you.</p><button type="button" onClick={() => setLearnHomeOpen(false)} className="mt-5 h-11 w-full rounded-full bg-accent text-[14px] font-semibold text-white">Got it</button></section></div>}
    </main>
  );
}
