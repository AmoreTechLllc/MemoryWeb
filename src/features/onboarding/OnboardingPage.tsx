import { useEffect, useState } from "react";
import Icon from "../../components/ui/Icon";
import { getPlatform } from "../../lib/platform";
import { useTheme } from "../../theme/themeContext";

type Step = "cover" | "welcome" | "type" | "home" | "signin" | "id" | "password" | "rules" | "account" | "handle" | "verify" | "profile" | "interests" | "feed" | "people" | "topics" | "safety" | "notify" | "touches" | "accounts" | "done";
type Network = "paper" | "atmo" | "fedi";
type FediverseServer = { domain: string; language: string; region: string; categories: string[]; users: number };

type DetectedIdentity = { network: Network; host: string; label: string; subtitle: string } | null;

function detectIdentity(value: string): DetectedIdentity {
  const input = value.trim().toLowerCase();
  if (!input) return null;

  const fediverse = input.match(/^@([^@\s]+)@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/);
  if (fediverse) return { network: "fedi", host: fediverse[2], label: "Fediverse", subtitle: `${fediverse[2]} · fediverse server` };
  if (/^[^@\s]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(input)) return { network: "paper", host: "papersns.social", label: "Email address", subtitle: "Paper will find the account it belongs to" };

  const account = input.replace(/^@/, "");
  if (input.startsWith("@") && account.includes("@")) return null;
  if (!account.includes(".") || account.endsWith(".")) return null;
  if (/\.paper(?:sns\.social)?$/.test(account)) return { network: "paper", host: "papersns.social", label: "Paper", subtitle: "papersns.social · both networks" };
  if (account.endsWith(".bsky.social")) return { network: "atmo", host: "bsky.social", label: "Bluesky", subtitle: "bsky.social · ATmosphere" };
  if (account.endsWith(".blacksky.app")) return { network: "atmo", host: "blacksky.app", label: "Blacksky", subtitle: "blacksky.app · ATmosphere" };
  return { network: "atmo", host: account, label: "ATmosphere", subtitle: `${account} · your own domain` };
}

const interests = ["Photography", "Science", "Books & Literature", "TV & Film", "Music", "Sports", "Food", "Climate", "Design", "Politics", "Art", "Tech", "NBA", "NFL", "Parenting", "Anime", "AI", "World News", "Apple", "Console Gaming", "PC Gaming", "Open Source", "K-Pop", "Entertainment", "Fashion", "Leisure & Travel", "Fitness", "Mental Health", "Pets & Wildlife", "Academia", "Business & Finance", "Cars & EVs", "Crafts & DIY", "History", "Beauty", "Social Media", "Open Social Web", "WWE"];
const interestSuggestions: Record<string, { people: string[]; packs: string[] }> = {
  "Photography": { people: ["Priya Raman", "Della Nwankwo"], packs: ["Film photographers"] },
  "Science": { people: ["Steve Haroz"], packs: ["Astronomy community"] },
  "Books & Literature": { people: ["Dana Whitfield"], packs: ["Book lovers, authors and publishers"] },
  "TV & Film": { people: ["Robert Daniels"], packs: ["Film Critic Starter Pack"] },
  "Music": { people: ["Aya Mori"], packs: ["Music Writers"] },
  "Design": { people: ["Theo Park"], packs: ["Type & Layout"] },
  "Climate": { people: ["Elin Berg"], packs: ["Climate Solutions experts"] },
  "Tech": { people: ["Omar Siddiqui"], packs: ["Starter pack for developers"] },
  "Food": { people: ["Greer Jackson"], packs: ["Pro Food Writers"] },
  "Sports": { people: ["Josh Landon"], packs: ["Sports on Bluesky"] },
  "Art": { people: ["Hana Kim"], packs: ["Dark Surrealists"] },
  "Politics": { people: ["Ruth Adeyemi"], packs: ["Politics reporters"] },
  "NBA": { people: ["Marcus Bell"], packs: ["NBA writers"] },
  "NFL": { people: ["Kyle Ortega"], packs: ["NFL on Paper"] },
  "Parenting": { people: ["Lena Fischer"], packs: ["Parents of Paper"] },
  "Anime": { people: ["Ren Takahashi"], packs: ["Anime fans"] },
  "AI": { people: ["Nadia Haddad"], packs: ["AI researchers"] },
  "World News": { people: ["Tomas Varga"], packs: ["Foreign correspondents"] },
  "Apple": { people: ["Jess Moreno"], packs: ["Apple watchers"] },
  "Console Gaming": { people: ["Dev Patel"], packs: ["Console gamers"] },
  "PC Gaming": { people: ["Ilya Petrov"], packs: ["PC gaming"] },
  "Open Source": { people: ["Sofia Lindqvist"], packs: ["Open source maintainers"] },
  "K-Pop": { people: ["Min-ji Seo"], packs: ["K-Pop fans"] },
  "Entertainment": { people: ["Chloe Grant"], packs: ["Entertainment writers"] },
  "Fashion": { people: ["Amara Okafor"], packs: ["Fashion & style"] },
  "Leisure & Travel": { people: ["Luca Romano"], packs: ["Travel writers"] },
  "Fitness": { people: ["Jordan Hale"], packs: ["Runners and lifters"] },
  "Mental Health": { people: ["Priscilla Dunn"], packs: ["Mental health voices"] },
  "Pets & Wildlife": { people: ["Owen Price"], packs: ["Pets and wildlife"] },
  "Academia": { people: ["Helen Achebe"], packs: ["Academics on Paper"] },
  "Business & Finance": { people: ["Victor Lam"], packs: ["Markets and money"] },
  "Cars & EVs": { people: ["Rosa Delgado"], packs: ["Cars and EVs"] },
  "Crafts & DIY": { people: ["Maggie Thorne"], packs: ["Makers and crafters"] },
  "History": { people: ["Felix Adler"], packs: ["Historians"] },
  "Beauty": { people: ["Zara Malik"], packs: ["Beauty creators"] },
  "Social Media": { people: ["Ben Carter"], packs: ["Social media watchers"] },
  "Open Social Web": { people: ["Iris Novak"], packs: ["Open social web builders"] },
  "WWE": { people: ["Tony Reyes"], packs: ["Wrestling fans"] },
};
const collectionSuggestions: Record<string, string> = {
  Photography: "Fediverse photographers", "Local news": "Local newsrooms", Science: "Scientists on Mastodon", "Books & Literature": "Bookstodon", "TV & Film": "Film & TV people", Music: "Musicians on the fediverse", Sports: "Sports fans", Food: "Cooks & food writers", Climate: "Climate voices", Design: "Designers", Politics: "Politics & policy", Art: "Mastoart", Tech: "Tech people", NBA: "Basketball", NFL: "Football", Parenting: "Parents", Anime: "Anime & manga", AI: "AI researchers", "World News": "World news", Apple: "Apple & Mac folks", "Console Gaming": "Console gamers", "PC Gaming": "PC gamers", "Open Source": "FOSS maintainers", "K-Pop": "K-Pop fans", Entertainment: "Pop culture", Fashion: "Fashion & style", "Leisure & Travel": "Travel", Fitness: "Fitness", "Mental Health": "Mental health", "Pets & Wildlife": "Pets & wildlife",
};
const fediverseFallback: FediverseServer[] = [
  { domain: "mastodon.social", language: "en", region: "", categories: ["general"], users: 921100 },
  { domain: "social.vivaldi.net", language: "en", region: "europe", categories: ["general"], users: 21985 },
  { domain: "mstdn.ca", language: "en", region: "north_america", categories: ["regional"], users: 32508 },
  { domain: "mastodon.au", language: "en", region: "oceania", categories: ["regional"], users: 24670 },
  { domain: "pouet.chapril.org", language: "fr", region: "europe", categories: ["general"], users: 4437 },
  { domain: "mast.lat", language: "es", region: "south_america", categories: ["general"], users: 2231 },
  { domain: "organica.social", language: "pt", region: "south_america", categories: ["regional"], users: 0 },
];
const fediverseLanguageCodes: Record<string, string> = { English: "en", "Espa\u00f1ol": "es", "Fran\u00e7ais": "fr", Deutsch: "de", "Portugu\u00eas": "pt", "日本語": "ja" };
const fediverseRegionCodes: Record<string, string> = { Europe: "europe", "North America": "north_america", "Latin America": "south_america", Asia: "asia", Africa: "africa", Oceania: "oceania" };
const fediverseCategoryTopics: Record<string, string[]> = {
  tech: ["Tech", "AI", "Open Source", "Apple", "Open Social Web", "Social Media"], academia: ["Science", "Academia", "History"],
  art: ["Art", "Design", "Photography", "Crafts & DIY", "Fashion", "Beauty"], music: ["Music", "K-Pop"], games: ["Console Gaming", "PC Gaming", "Anime"],
  journalism: ["World News", "Politics", "Local news"], activism: ["Climate"], books: ["Books & Literature"], food: ["Food"], sports: ["Sports", "NBA", "NFL", "WWE"],
};

function readCachedFediverseServers() {
  try {
    const cached = JSON.parse(localStorage.getItem("paper-guided-instances-v2") ?? "null") as { t?: number; list?: FediverseServer[] } | null;
    if (cached?.t && Date.now() - cached.t < 86400000 && Array.isArray(cached.list)) {
      const valid = cached.list.filter((server) => server && typeof server.domain === "string" && typeof server.language === "string" && typeof server.region === "string" && Array.isArray(server.categories));
      if (valid.length) return valid;
    }
  } catch {
    // Use the bundled server list when there is no valid cache.
  }
  return fediverseFallback;
}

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

const networkInfo: Record<Network, { title: string; subtitle: string; logo?: string }> = {
  paper: { title: "Sign in with Paper", subtitle: "One account on Bluesky and Mastodon" },
  atmo: { title: "Sign in to the ATmosphere", subtitle: "Bluesky, Blacksky and other hosts", logo: "/brand/bluesky-white.svg" },
  fedi: { title: "Sign in to the Fediverse", subtitle: "Mastodon servers with open sign-ups", logo: "/brand/mastodon-white.svg" },
};
const signupHosts: Record<Network, Array<[string, string, string]>> = {
  paper: [["papersns.social", "paper", "Paper · reaches the ATmosphere and the fediverse"]],
  atmo: [["bsky.social", "bsky", "ATmosphere · run by Bluesky"], ["blacksky.app", "blacksky", "ATmosphere · community-run"]],
  fedi: fediverseFallback.map((server) => [server.domain, "masto", `Fediverse · ${server.categories.join(", ")}`]),
};


export default function OnboardingPage({ onComplete }: { onComplete: () => void }) {
  const ios = getPlatform() === "ios";
  const { pick: themePick, setPick: setThemePick } = useTheme();
  const [step, setStep] = useState<Step>("cover");
  const [coverIndex, setCoverIndex] = useState(0);
  const [network, setNetwork] = useState<Network>("paper");
  const [oauthPrompt, setOauthPrompt] = useState<"confirm" | "browser" | null>(null);
  const [notificationPrompt, setNotificationPrompt] = useState(false);
  const [addingAccount, setAddingAccount] = useState(false);
  const [connectedAccounts, setConnectedAccounts] = useState<Array<{ network: Network; handle: string }>>([]);
  const [mode, setMode] = useState<"in" | "new">("in");
  const [signInEntry, setSignInEntry] = useState(false);
  const [handle, setHandle] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [host, setHost] = useState("papersns.social");
  const [hostPickerOpen, setHostPickerOpen] = useState(false);
  const [learnHomeOpen, setLearnHomeOpen] = useState(false);
  const [hostPicked, setHostPicked] = useState(false);
  const [fediverseServers, setFediverseServers] = useState(readCachedFediverseServers);
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [profilePhoto, setProfilePhoto] = useState("");
  const [profileHeader, setProfileHeader] = useState("");
  const [code, setCode] = useState("");
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [language, setLanguage] = useState("English");
  const [selectedRegions, setSelectedRegions] = useState<string[]>([]);
  const [selectedPeople, setSelectedPeople] = useState<string[]>([]);
  const [selectedFeeds, setSelectedFeeds] = useState<string[]>([]);
  const [notificationPrefs, setNotificationPrefs] = useState({ replies: true, followers: true, requests: false, likes: false });
  const [mediaMode, setMediaMode] = useState<"blur" | "show" | "hide">("blur");
  const [warningMode, setWarningMode] = useState<"collapsed" | "expanded">("collapsed");
  const [keywordFilters, setKeywordFilters] = useState<string[]>([]);
  const [keywordDraft, setKeywordDraft] = useState("");
  const [safetyPrefs, setSafetyPrefs] = useState({ approveFollowers: false, followBack: true, quiet: false, directMessages: false, quotePosts: true });
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [hello, setHello] = useState(0);
  const fediverseHost = handle.match(/@([^@.]+(?:\.[^@.]+)+)$/)?.[1] ?? "coast.social";
  const normalizedHandle = handle.trim().replace(/^@/, "").toLowerCase();
  const detectedIdentity = detectIdentity(handle);
  const currentAccountHandle = mode === "new" && username
    ? network === "fedi" ? `@${username}@${host}` : `${username}.${host}`
    : handle;
  const emailDomainCorrections: Record<string, string> = { "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gamil.com": "gmail.com", "gmail.co": "gmail.com", "hotmial.com": "hotmail.com", "outlok.com": "outlook.com", "yahooo.com": "yahoo.com", "icloud.co": "icloud.com", "protonmail.co": "protonmail.com", "proton.m": "proton.me" };
  const [emailLocalPart, emailDomain = ""] = email.trim().toLowerCase().split("@");
  const correctedEmail = emailDomainCorrections[emailDomain] ? `${emailLocalPart}@${emailDomainCorrections[emailDomain]}` : "";
  const passwordStrength = newPassword.length < 8 ? 0 : 1 + (newPassword.length >= 12 ? 1 : 0) + (/[a-z]/i.test(newPassword) && /\d/.test(newPassword) ? 1 : 0) + (/[^a-z0-9]/i.test(newPassword) ? 1 : 0);
  const passwordStrengthLabel = ["Use at least 8 characters", "A start", "Getting stronger", "Strong password", "Very strong password"][passwordStrength];
  const usernameValid = /^[a-z0-9]([a-z0-9-]{1,18})[a-z0-9]$/.test(username);
  const usernameTaken = ["ada", "mara", "sam", "news", "paper"].includes(username);
  const usernameSuggestions = [`${username}-art`, `${username}-notes`].filter((candidate) => candidate.length <= 20 && !["ada", "mara", "sam", "news", "paper"].includes(candidate));
  const atmoHost = normalizedHandle.endsWith(".bsky.social")
    ? "bsky.social"
    : normalizedHandle.endsWith(".blacksky.app")
      ? "blacksky.app"
      : null;
  const suggestedPeople = [...new Set(selectedInterests.flatMap((interest) => interestSuggestions[interest]?.people ?? []))];
  const suggestedFeeds = [...new Set(selectedInterests.flatMap((interest) => {
    const packs = interestSuggestions[interest]?.packs ?? [];
    const collection = collectionSuggestions[interest];
    if (network === "atmo") return packs;
    if (network === "fedi") return collection ? [collection] : [];
    return [...packs, ...(collection ? [collection] : [])];
  }))].slice(0, network === "paper" ? 4 : 3);
  const feedFollowCount = selectedPeople.length + selectedFeeds.length;
  const feedLevel = feedFollowCount >= 10 ? 3 : feedFollowCount >= 4 ? 2 : feedFollowCount > 0 ? 1 : 0;
  const feedMeterLabel = ["Empty for now", "Quiet", "Lively", "Busy"][feedLevel];
  const feedMeterSub = feedFollowCount ? `About ${feedFollowCount * 4} posts a day in your timeline.` : "Follow 10 or more to start with a lively timeline.";
  const canFollowAllSuggested = suggestedPeople.some((person) => !selectedPeople.includes(person)) || suggestedFeeds.some((feed) => !selectedFeeds.includes(feed));
  const recommendedHosts = network === "fedi"
    ? [...fediverseServers].sort((a, b) => {
      const score = (server: FediverseServer) => {
        const topicMatches = selectedInterests.filter((interest) => server.categories.some((category) => fediverseCategoryTopics[category]?.includes(interest))).length;
        const languageMatches = server.language === (fediverseLanguageCodes[language] ?? "en");
        const regionMatches = selectedRegions.some((region) => server.region === fediverseRegionCodes[region]);
        const regional = server.categories.includes("regional");
        return topicMatches * 8 + (languageMatches ? 3 : -8) + (regionMatches ? (regional ? 0.5 : 2) : 0) - (regional ? 1.5 : 0) + Math.min(0.5, Math.log10(server.users + 10) / 12);
      };
      return score(b) - score(a);
    }).map((server): [string, string, string] => [server.domain, "masto", `Fediverse \u00b7 ${server.categories.map((category) => category === "general" ? "General" : category === "regional" ? "Regional" : category).slice(0, 2).join(", ")}`])
    : signupHosts[network];
  const activeHost = recommendedHosts.find((item) => item[0] === host) ?? recommendedHosts[0];
  const unmatchedServerTopics = selectedInterests.filter((interest) => !fediverseServers.some((server) => server.categories.some((category) => fediverseCategoryTopics[category]?.includes(interest))));
  const fediverseRecommendationReason = [
    unmatchedServerTopics.length ? `No open server matches ${unmatchedServerTopics.slice(0, 2).join(" or ")} yet.` : "Open-signup servers are ranked by your interests.",
    language,
    ...selectedRegions,
  ].join(" · ");

  useEffect(() => {
    if (step !== "cover") return;
    const timer = window.setInterval(() => setHello((value) => (value + 1) % helloWords.length), 1900);
    return () => window.clearInterval(timer);
  }, [step]);

  useEffect(() => {
    if (step !== "verify" || code.length !== 6) return;
    const timer = window.setTimeout(() => setStep("feed"), 650);
    return () => window.clearTimeout(timer);
  }, [step, code]);

  useEffect(() => {
    const cacheKey = "paper-guided-instances-v2";
    let cancelled = false;
    fetch("https://api.joinmastodon.org/servers")
      .then((response) => response.json() as Promise<Array<Record<string, unknown>>>)
      .then((rows) => {
        if (!Array.isArray(rows)) return;
        const servers = rows.flatMap((row): FediverseServer[] => {
          if (typeof row.domain !== "string" || row.approval_required) return [];
          const languages = Array.isArray(row.languages) ? row.languages : [];
          const categories = Array.isArray(row.categories) ? row.categories : [row.category];
          return [{
            domain: row.domain.toLowerCase(),
            language: typeof row.language === "string" ? row.language : typeof languages[0] === "string" ? languages[0] : "",
            region: typeof row.region === "string" ? row.region : "",
            categories: categories.filter((value): value is string => typeof value === "string"),
            users: typeof row.total_users === "number" ? row.total_users : 0,
          }];
        });
        if (!servers.length || cancelled) return;
        setFediverseServers(servers);
        try { localStorage.setItem(cacheKey, JSON.stringify({ t: Date.now(), list: servers })); } catch { /* Suggestions remain available in memory. */ }
      })
      .catch(() => { /* Keep the bundled server list when the directory is offline. */ });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => () => {
    if (profilePhoto) URL.revokeObjectURL(profilePhoto);
    if (profileHeader) URL.revokeObjectURL(profileHeader);
  }, [profilePhoto, profileHeader]);

  const finish = () => {
    localStorage.setItem("paper-onboarding-complete", "yes");
    onComplete();
  };
  const turnNotificationsOff = () => setNotificationPrefs({ replies: false, followers: false, requests: false, likes: false });
  const startCreate = () => {
    setMode("new"); setNetwork("paper"); setHost("papersns.social"); setHostPicked(false); setHostPickerOpen(false); setLearnHomeOpen(false);
    setHandle(""); setPassword(""); setEmail(""); setNewPassword(""); setUsername(""); setName(""); setBio(""); setProfilePhoto(""); setProfileHeader(""); setCode("");
    setLanguage("English"); setSelectedRegions([]); setSelectedInterests([]); setSelectedPeople([]); setSelectedFeeds([]);
    setNotificationPrefs({ replies: true, followers: true, requests: false, likes: false });
    setMediaMode("blur"); setWarningMode("collapsed"); setKeywordFilters([]); setKeywordDraft("");
    setSafetyPrefs({ approveFollowers: false, followBack: true, quiet: false, directMessages: false, quotePosts: true });
    setConnectedAccounts([]); setAddingAccount(false); setUsernameEdited(false); setSignInEntry(false); setStep("type");
  };
  const startSignInEntry = () => { setMode("in"); setSignInEntry(true); setHandle(""); setPassword(""); setAddingAccount(false); setStep("signin"); };
  const continueSignIn = () => {
    if (!detectedIdentity) return;
    setMode("in");
    setNetwork(detectedIdentity.network);
    if (detectedIdentity.network === "fedi") setOauthPrompt(ios ? "confirm" : "browser");
    else setStep("password");
  };
  const startSignIn = (selected: Network) => {
    const sampleHandles: Record<Network, string> = {
      paper: "mara.paper",
      atmo: "leticia.bsky.social",
      fedi: "@mara@coast.social",
    };
    setMode("in");
    setNetwork(selected);
    setHandle(sampleHandles[selected]);
    setAddingAccount(false);
    setStep("id");
  };
  const startAddAccount = (selected: Network) => {
    const sampleHandles: Record<Network, string> = {
      paper: "mara.paper",
      atmo: "leticia.bsky.social",
      fedi: "@mara@coast.social",
    };
    setMode("in");
    setNetwork(selected);
    setHandle(sampleHandles[selected]);
    setAddingAccount(true);
    setStep("id");
  };
  const addConnectedAccount = (accountNetwork: Network, accountHandle: string) => {
    setConnectedAccounts((current) => current.some((item) => item.network === accountNetwork && item.handle === accountHandle)
      ? current
      : [...current, { network: accountNetwork, handle: accountHandle }]);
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
    home: mode === "new" ? "Your home server" : "Sign in", type: "Choose an account", signin: "Welcome back", id: ({ paper: "Sign in with Paper", atmo: "Sign in to the ATmosphere", fedi: "Sign in to the Fediverse" } as const)[network], password: "Enter your password", rules: "A few ground rules", account: "Sign-in details", accounts: "Your accounts",
    handle: "Choose a username", verify: "Check your inbox", profile: "How should people know you?", interests: "What are you into?", feed: "Build your timeline",
    people: "People to follow", topics: "Feeds, groups and hashtags", safety: "Curation and moderation", notify: "Stay in the loop", touches: "Finishing touches", done: mode === "new" ? `You’re all set${name ? `, ${name.trim().split(/\s+/)[0]}` : ""}.` : "You’re all set",
  };
  const description: Partial<Record<Step, string>> = {
    home: mode === "new" ? "It keeps your account and sets the rules. You can follow anyone on any server, and move later." : "Use an account you already have. You can add more afterwards.", signin: "Enter your handle or email. Paper works out where your account lives.", type: "Paper reads every network. This decides where your posts and profile are stored.",
    id: "Enter your handle or email. Paper works out where your account lives.",
    password: `For ${handle.includes("@") && !handle.startsWith("@") ? handle : handle ? `@${handle.replace(/^@/, "")}` : "your account"} on ${network === "paper" ? "papersns.social" : network === "atmo" ? atmoHost ?? "your ATmosphere host" : fediverseHost}.`,
    rules: "These apply to everyone hosted on papersns.social.",
    account: "Private to you. Used to sign in and to recover your account.",
    handle: "This is your handle on the ATmosphere and the fediverse.", verify: `Enter the 6-digit code sent to ${email || "your email"}.`,
    profile: "Your photo, header, name and bio make up your profile. Your name and handle appear next to everything you post.",
    interests: "Paper uses your topics, language and region to suggest a home server and people to follow.", feed: selectedInterests.length ? "People, starter packs and collections based on your interests." : "Pick a few topics. Suggestions update as you go.", people: "Based on what you picked. You can unfollow anyone later.",
    topics: "Based on your interests. Follow a few to fill your home timeline.", safety: "Decide what reaches you and who can reach you. These apply across networks.", notify: "Choose what Paper may tell you about. Your phone asks for permission next.", touches: "Pick how Paper looks. You can change it later in Settings.",
    done: mode === "new" ? `Your account is ready. ${network === "paper" ? "Your posts reach the ATmosphere and the fediverse." : network === "atmo" ? "Your posts reach the ATmosphere." : "Your posts reach the fediverse."}` : `Signed in as ${handle.startsWith("@") ? handle : `@${handle}`}. Your timeline is ready.`,
  };

  const canContinue = () => {
    if (step === "id") return handle.trim().length > 2;
    if (step === "signin") return detectedIdentity !== null;
    if (step === "password") return password.length > 0;
    if (step === "account") return /.+@.+\..+/.test(email) && newPassword.length >= 8;
    if (step === "handle") return /^[a-zA-Z0-9._-]{3,24}$/.test(username);
    if (step === "verify") return code.length === 6;
    if (step === "profile") return name.trim().length > 0 && usernameValid && !usernameTaken;
    return true;
  };
  const next = () => {
    switch (step) {
      case "cover": setStep("welcome"); break;
      case "welcome": startCreate(); break;
      case "home": if (mode === "new") setStep("profile"); else startSignIn(network); break;
      case "type": setStep("interests"); break;
      case "signin": continueSignIn(); break;
      case "id":
        if (network === "fedi") setOauthPrompt(ios ? "confirm" : "browser");
        else setStep("password");
        break;
      case "accounts": setStep("notify"); break;
      case "password":
        if (addingAccount) {
          addConnectedAccount(network, handle);
          setAddingAccount(false);
          setStep("accounts");
        } else setStep("done");
        break;
      case "rules": setStep("account"); break;
      case "interests": if (!hostPicked) setHost(recommendedHosts[0][0]); setStep("home"); break;
      case "account": setStep("verify"); break;
      case "profile": setStep("account"); break;
      case "handle": setStep("verify"); break;
      case "verify": setStep("feed"); break;
      case "feed": setStep("safety"); break;
      case "safety": setStep("notify"); break;
      case "notify":
        if (Object.values(notificationPrefs).some(Boolean)) setNotificationPrompt(true);
        else setStep("touches");
        break;
      case "touches": setStep("done"); break;
      case "done": finish(); break;
    }
  };
  const back = () => {
    const prior: Partial<Record<Step, Step>> = { welcome: "cover", type: "welcome", home: mode === "new" ? "interests" : "welcome", signin: "welcome", id: "home", password: signInEntry ? "signin" : "id", accounts: "id", rules: "home", interests: "type", profile: "home", account: "profile", handle: "profile", verify: "account", feed: "verify", people: "feed", topics: "people", safety: "feed", notify: mode === "in" ? "accounts" : "safety", touches: "notify" };
    if (prior[step]) setStep(prior[step]!);
    else if (step === "done") setStep(mode === "new" ? "notify" : "password");
  };

  const fieldClass = `h-[54px] w-full px-4 text-ink outline-none placeholder:text-ink2 focus:border-accent ${ios ? "rounded-[12px] border-0 bg-surface text-[17px]" : "rounded-[4px] border border-ink2 bg-transparent text-[16px]"}`;
  const choiceClass = "flex min-h-[62px] w-full items-center gap-3 rounded-[14px] border border-rule bg-surface px-4 text-left text-ink transition-colors active:bg-chip";
  const primaryLabel = step === "password" ? "Sign in" : step === "home" && mode === "new" ? "Agree and continue" : step === "rules" ? "I agree" : step === "verify" ? "Verify" : step === "notify" ? Object.values(notificationPrefs).some(Boolean) ? "Allow notifications" : "Continue" : step === "done" ? "Start reading" : "Continue";
  const systemFont = ios ? "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif" : "Roboto, system-ui, sans-serif";
  const titleStyle = { fontFamily: systemFont, fontSize: 32, lineHeight: 1.15, fontWeight: ios ? 700 : 400, letterSpacing: ios ? "0.01em" : "0", textAlign: ios ? "center" as const : "left" as const };
  const bodyStyle = { fontFamily: systemFont, fontSize: ios ? 17 : 16, lineHeight: 1.35, textAlign: ios ? "center" as const : "left" as const };
  const headingIcons: Partial<Record<Step, string>> = { password: "lock-key", rules: "shield-check", account: "user", accounts: "users", handle: "at", verify: "envelope-simple", interests: "sparkle", feed: "users", people: "user-plus", topics: "list-bullets", safety: "shield-check", notify: "bell", touches: "sparkle" };
  const onboardingChapter = ["type", "interests", "home"].includes(step) ? 0 : ["profile", "account", "handle", "verify"].includes(step) ? 1 : ["feed", "people", "topics", "safety"].includes(step) ? 2 : 3;
  const chapterNames = ["Home", "You", "Feed", "Ready"];
  const chapterProgress: Partial<Record<Step, number>> = { type: 1 / 3, interests: 2 / 3, home: 1, profile: 1 / 3, account: 2 / 3, verify: 1, feed: 1 / 2, safety: 1, notify: 1 / 3, touches: 2 / 3, done: 1 };
  const effectiveTheme: "light" | "dim" | "dark" = themePick === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dim" : "light") : themePick;

  return (
    <main className="fixed inset-0 z-[10000] flex flex-col bg-bg text-ink" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)", fontFamily: systemFont }}>
      {step !== "cover" && step !== "welcome" && step !== "done" && <header className={`flex shrink-0 items-center ${ios ? "h-[44px] px-2" : "h-[56px] px-1"}`}>
        <button type="button" onClick={back} aria-label="Back" className={`flex items-center gap-1 text-accent ${ios ? "min-h-[44px] px-2 text-[17px]" : "h-12 w-12 justify-center rounded-full text-ink"}`}>
          <Icon name="arrow-left" size={ios ? 22 : 24}/>{ios && "Back"}
        </button>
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
              <span className={`grid h-5 w-5 place-items-center overflow-hidden rounded-full text-[11px] text-white ${network === "paper" ? "bg-accent font-serif" : network === "atmo" ? "bg-[#0a7aff]" : "bg-[#6364ff]"}`}>{network === "paper" ? "P" : <img src={networkInfo[network].logo} alt="" className="h-3.5 w-3.5 object-contain"/>}</span>{host}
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
              {[[selectedPeople.length, "Following"], [selectedFeeds.length, network === "fedi" ? "Collections" : network === "atmo" ? "Starter packs" : "Packs & collections"], [selectedInterests.length, "Interests"]].map(([count, label]) => <div key={label} className="flex min-w-0 flex-col gap-0.5"><span className="text-[20px] font-semibold tabular-nums">{count}</span><span className="text-[12px] leading-[1.3] text-ink2">{label}</span></div>)}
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
          {(step === "type" || step === "home" || step === "signin" || step === "id" || step === "password" || step === "rules" || step === "account" || step === "accounts" || step === "handle" || step === "verify" || step === "profile" || step === "interests" || step === "feed" || step === "people" || step === "topics" || step === "safety" || step === "notify" || step === "touches" || step === "done") && <div className={`mx-auto flex w-full max-w-[560px] flex-col px-6 ${ios ? "items-center pt-2 text-center" : "items-start pt-3 text-left"}`}>
            {step === "home" && (mode !== "new" || network === "paper") && <span className="mb-[10px] grid h-[72px] w-[72px] place-items-center rounded-[17px] bg-accent font-serif text-[44px] font-semibold text-white">P</span>}
            {step === "id" && <span className={`mb-[10px] grid h-[72px] w-[72px] place-items-center rounded-full text-white ${network === "paper" ? "bg-accent font-serif text-[42px] font-semibold" : network === "atmo" ? "bg-[#0a7aff]" : "bg-[#6364ff]"}`}>{network === "paper" ? "P" : <img src={networkInfo[network].logo} alt="" className="h-10 w-10 object-contain"/>}</span>}
            {step === "signin" && detectedIdentity && <span className={`mb-[10px] grid h-[58px] w-[58px] place-items-center rounded-full text-white ${detectedIdentity.network === "paper" ? "bg-accent font-serif text-[31px] font-semibold" : detectedIdentity.network === "atmo" ? "bg-[#0a7aff]" : "bg-[#6364ff]"}`}>{detectedIdentity.network === "paper" ? "P" : <img src={networkInfo[detectedIdentity.network].logo} alt="" className="h-8 w-8 object-contain"/>}</span>}
            {headingIcons[step] && <Icon name={headingIcons[step]!} size={ios ? 58 : 34} filled={step === "done"} className="mb-[10px] text-accent"/>}
            {mode === "new" && <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-accent">{chapterNames[onboardingChapter]} · {onboardingChapter + 1} of 4</span>}
            <h1 style={titleStyle}>{title[step]}</h1>
            <p className="mt-2 max-w-[320px] text-ink2" style={bodyStyle}>{description[step]}</p>
          </div>}

          <div className="mx-auto mt-6 flex w-full max-w-[560px] flex-col gap-0 px-[18px]">
            {step === "type" && <div className="flex flex-col gap-2">
              <p className="px-4 text-[13px] font-medium text-ink2">Where your account lives</p>
              <div className="overflow-hidden rounded-[16px] bg-surface">
              {(["paper", "atmo", "fedi"] as Network[]).map((item) => <button key={item} type="button" onClick={() => { setNetwork(item); setHost(signupHosts[item][0][0]); setHostPicked(false); }} className={`flex min-h-[72px] w-full items-center gap-3 border-b border-rule px-4 text-left text-ink last:border-0 ${network === item ? "bg-chip" : "bg-surface"}`}>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-white ${item === "paper" ? "bg-accent font-serif text-[21px] font-semibold" : item === "atmo" ? "bg-[#0a7aff]" : "bg-[#6364ff]"}`}>{item === "paper" ? "P" : <img src={networkInfo[item].logo} alt="" className="h-6 w-6 object-contain"/>}</span>
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{item === "paper" ? "Paper" : item === "atmo" ? "ATmosphere" : "Fediverse"}</span><span className="block text-[13px] text-ink2">{networkInfo[item].subtitle}</span></span>
                {network === item && <Icon name="check-circle" size={20} className="text-accent"/>}
              </button>)}
              </div>
            </div>}
            {step === "home" && mode === "new" && <div className="flex flex-col gap-4">
              <div><p className="mb-2 px-4 text-[13px] font-medium text-ink2">{hostPicked ? "Your choice" : recommendedHosts.length > 1 ? "Suggested for you" : "Your server"}</p><button type="button" onClick={() => recommendedHosts.length > 1 && setHostPickerOpen(true)} className={`flex w-full items-center gap-3 rounded-[14px] bg-surface px-4 py-3 text-left ${recommendedHosts.length > 1 ? "cursor-pointer" : "cursor-default"}`}>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-white ${network === "paper" ? "bg-accent font-serif text-[21px] font-semibold" : network === "atmo" ? host === "blacksky.app" ? "bg-[#16150f]" : "bg-[#0a7aff]" : "bg-[#6364ff]"}`}>{network === "paper" ? "P" : host === "blacksky.app" ? "B" : <img src={networkInfo[network].logo} alt="" className="h-5 w-5 object-contain"/>}</span>
                <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">{host}</span><span className="block text-[13px] text-ink2">{activeHost?.[2]}</span></span>{recommendedHosts.length > 1 && <span className="text-[14px] font-medium text-accent">Change</span>}
              </button><p className="px-4 pt-2 text-[12px] leading-[1.4] text-ink2">{network === "paper" ? "Paper’s own server. Your posts reach the ATmosphere and the fediverse." : network === "atmo" ? (host === "blacksky.app" ? "Community-run, with its own moderation." : "Bluesky’s own host, the largest on the ATmosphere.") : fediverseRecommendationReason}</p></div>
              {recommendedHosts.length > 1 && <div><p className="mb-2 px-4 text-[13px] font-medium text-ink2">{network === "atmo" ? "Other hosts" : "Other good fits"}</p><div className="overflow-hidden rounded-[14px] bg-surface">{recommendedHosts.filter((item) => item[0] !== host).slice(0, 3).map(([domain, , note]) => <button key={domain} type="button" onClick={() => { setHost(domain); setHostPicked(true); }} className="flex min-h-[58px] w-full items-center gap-3 border-b border-rule px-4 py-2 text-left last:border-0"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-chip text-[12px] font-semibold">{domain[0].toUpperCase()}</span><span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{domain}</span><span className="block text-[12px] text-ink2">{note}</span></span></button>)}</div></div>}
              <div><p className="mb-2 px-4 text-[13px] font-medium text-ink2">House rules</p><div className="overflow-hidden rounded-[14px] bg-surface text-left">
                {communityRules.map((rule, index) => <div key={rule} className="flex gap-[14px] border-b border-rule px-4 py-3 last:border-0"><span className="shrink-0 pt-0.5 font-mono text-[12px] text-accent">0{index + 1}</span><span className="text-[14px] leading-[1.4]">{rule}</span></div>)}
              </div></div>
              <button type="button" onClick={() => setLearnHomeOpen(true)} className="self-start px-4 py-1 text-[14px] text-accent"><Icon name="question" size={18} className="mr-2 inline-block"/>What’s a home server?</button>
            </div>}
            {step === "home" && mode !== "new" && <div className="overflow-hidden rounded-[16px] bg-surface">
              {(["paper", "atmo", "fedi"] as Network[]).map((item) => {
                return <button key={item} type="button" onClick={() => startSignIn(item)} className="flex min-h-[78px] w-full items-center gap-[14px] border-b border-rule bg-surface px-4 text-left text-ink last:border-0">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-white ${item === "paper" ? "bg-accent font-serif text-[21px] font-semibold" : item === "atmo" ? "bg-[#0a7aff]" : "bg-[#6364ff]"}`}>{item === "paper" ? "P" : <img src={networkInfo[item].logo} alt="" className="h-[25px] w-[25px] object-contain"/>}</span>
                  <span className="min-w-0 flex-1"><span className="block" style={{ fontSize: ios ? 17 : 16, fontWeight: ios ? 400 : 500 }}>{networkInfo[item].title}</span><span className="mt-0.5 block text-ink2" style={{ fontSize: ios ? 15 : 14 }}>{networkInfo[item].subtitle}</span></span>
                  <Icon name="arrow-right" size={14} className="text-ink2"/>
                </button>;
              })}
            </div>}
            {(step === "id" || step === "signin") && <>
              <input autoComplete="username" autoCapitalize="none" spellCheck={false} value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="Handle or email" className={fieldClass}/>
              {step === "signin" ? <div className="flex min-h-[36px] items-center gap-[10px] px-1" aria-live="polite">
                {detectedIdentity && <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-white ${detectedIdentity.network === "paper" ? "bg-accent font-serif text-[19px] font-semibold" : detectedIdentity.network === "atmo" ? "bg-[#0a7aff]" : "bg-[#6364ff]"}`}>{detectedIdentity.network === "paper" ? "P" : <img src={networkInfo[detectedIdentity.network].logo} alt="" className="h-[18px] w-[18px] object-contain"/>}</span>}
                <span className="min-w-0 text-left"><span className="block text-[13px] font-semibold">{detectedIdentity?.label ?? "Account type"}</span><span className="block truncate font-mono text-[11px] tracking-[0.02em] text-ink2">{detectedIdentity?.subtitle ?? "A handle like name.bsky.social, @name@server or your email"}</span></span>
              </div> : handle.trim().length > 2 && <div className="flex min-h-[36px] items-center gap-[10px] px-1" aria-live="polite">
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-white ${network === "paper" ? "bg-accent font-serif text-[19px] font-semibold" : network === "atmo" ? "bg-[#0a7aff]" : "bg-[#6364ff]"}`}>
                  {network === "paper" ? "P" : <img src={networkInfo[network].logo} alt="" className="h-[18px] w-[18px] object-contain"/>}
                </span>
                <span className="min-w-0 text-left"><span className="block text-[13px] font-semibold">{network === "paper" ? "Paper" : network === "atmo" ? atmoHost === "bsky.social" ? "Bluesky" : atmoHost === "blacksky.app" ? "Blacksky" : "The ATmosphere" : "Fediverse"}</span><span className="block truncate font-mono text-[11px] tracking-[0.02em] text-ink2">{network === "paper" ? "papersns.social · ATmosphere and fediverse" : network === "atmo" ? atmoHost ? `${atmoHost} · ATmosphere` : "Bluesky · Blacksky · any PDS" : `${fediverseHost} · Mastodon server`}</span></span>
              </div>}
            </>}
            {step === "password" && <><div className="flex items-center gap-2 self-center rounded-full bg-chip px-3 py-1.5 text-[13px]">
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-white ${network === "paper" ? "bg-accent font-serif font-semibold" : network === "atmo" ? "bg-[#0a7aff]" : "bg-[#6364ff]"}`}>
                {network === "paper" ? "P" : <img src={networkInfo[network].logo} alt="" className="h-[15px] w-[15px] object-contain"/>}
              </span>
              {handle.includes("@") && !handle.startsWith("@") ? handle : `@${handle.replace(/^@/, "")}`}
            </div><input autoComplete="current-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className={fieldClass}/></>}
            {step === "accounts" && <div className="flex flex-col gap-[18px]">
              <div className="overflow-hidden rounded-[14px] border border-rule bg-surface">
              {(connectedAccounts.length ? connectedAccounts : [{ network, handle: currentAccountHandle }]).map((account) => {
                const accountLocal = account.handle.replace(/^@/, "").split(/[.@]/)[0];
                const accountName = account.network === "fedi" && accountLocal === "mara" ? "Mara Okonjo" : accountLocal.charAt(0).toUpperCase() + accountLocal.slice(1);
                const badge = account.network === "paper" ? null : networkInfo[account.network].logo;
                return <div key={`${account.network}:${account.handle}`} className="flex min-h-[66px] items-center gap-3 border-b border-rule px-4 py-[11px] last:border-0">
                  <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-chip text-[14px] font-semibold text-ink">{accountName.split(" ").map((part) => part[0]).join("")}
                    <span className={`absolute -bottom-0.5 -right-0.5 grid h-[18px] w-[18px] place-items-center rounded-full border-2 border-surface text-white ${account.network === "paper" ? "bg-accent font-serif text-[10px]" : account.network === "atmo" ? "bg-[#0a7aff]" : account.handle.endsWith("@coast.social") ? "bg-[#2f6f8f] text-[9px]" : "bg-[#6364ff]"}`}>{account.network === "fedi" && account.handle.endsWith("@coast.social") ? "C" : badge ? <img src={badge} alt="" className="h-[10px] w-[10px] object-contain" /> : "P"}</span>
                  </span>
                  <span className="min-w-0 flex-1 text-left"><span className="block text-[15px] font-semibold">{accountName}</span><span className="block truncate text-[13px] text-ink2">{account.handle.startsWith("@") ? account.handle : `@${account.handle}`}</span></span>
                  <Icon name="check-circle" size={20} className="text-accent" />
                </div>;
              })}
              </div>
              <div className="flex flex-col gap-2">
                <span className="px-4 text-[13px] font-medium uppercase tracking-[0.04em] text-ink2">Add another</span>
                <div className="overflow-hidden rounded-[14px] border border-rule bg-surface">
                  {(["paper", "atmo", "fedi"] as Network[]).map((item) => <button key={item} type="button" onClick={() => startAddAccount(item)} className="flex min-h-[52px] w-full items-center gap-3 border-b border-rule px-4 py-2 text-left text-ink last:border-0">
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-white ${item === "paper" ? "bg-accent font-serif text-[17px] font-semibold" : item === "atmo" ? "bg-[#0a7aff]" : "bg-[#6364ff]"}`}>
                      {item === "paper" ? "P" : <img src={networkInfo[item].logo} alt="" className="h-[19px] w-[19px] object-contain" />}
                    </span>
                    <span className="min-w-0 flex-1 text-[15px]">{item === "paper" ? "Add an account on Paper" : item === "atmo" ? "Add an account to the ATmosphere" : "Add an account to the Fediverse"}</span>
                    <Icon name="plus" size={18} className="shrink-0 text-accent" />
                  </button>)}
                </div>
              </div>
            </div>}
            {step === "rules" && <div className="overflow-hidden rounded-[14px] border border-rule bg-surface text-left">
              {communityRules.map((rule, index) => <div key={rule} className="flex gap-[14px] border-b border-rule px-4 py-3 last:border-0">
                <span className="shrink-0 pt-0.5 font-mono text-[12px] text-accent">0{index + 1}</span>
                <span className="text-[15px] leading-[1.35]">{rule}</span>
              </div>)}
            </div>}
            {step === "account" && <div className="flex flex-col gap-[14px]">
              <div className={`overflow-hidden border border-rule bg-surface ${ios ? "rounded-[12px]" : "rounded-[16px]"}`}>
                <label className={`flex items-center gap-3 border-b border-rule px-4 last:border-0 ${ios ? "min-h-[44px]" : "min-h-[56px]"}`}>
                  <span className="w-[92px] shrink-0 text-left" style={{ fontSize: ios ? 17 : 16 }}>Email</span>
                  <input type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" className="min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-ink2" style={{ fontSize: ios ? 17 : 16 }} />
                </label>
                <label className={`flex items-center gap-3 border-b border-rule px-4 last:border-0 ${ios ? "min-h-[44px]" : "min-h-[56px]"}`}>
                  <span className="w-[92px] shrink-0 text-left" style={{ fontSize: ios ? 17 : 16 }}>Password</span>
                  <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="8 characters or more" className="min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-ink2" style={{ fontSize: ios ? 17 : 16 }} />
                </label>
                <div className={`flex items-center gap-3 px-4 ${ios ? "min-h-[44px]" : "min-h-[56px]"}`}><span className="w-[92px] shrink-0 text-left" style={{ fontSize: ios ? 17 : 16 }}>Age</span><span className="flex-1 text-right text-ink2" style={{ fontSize: ios ? 17 : 16 }}>18 or over</span><Icon name="lock-key" size={16} className="text-ink2"/></div>
              </div>
              <div className="flex flex-col gap-1.5 px-4"><div className="flex gap-1">{[0, 1, 2, 3].map((level) => <span key={level} className={`h-1 flex-1 rounded-full ${passwordStrength > level ? "bg-accent" : "bg-rule"}`} />)}</div><span className="text-[12px] text-ink2">{passwordStrengthLabel}</span></div>
              <div className="flex flex-col gap-1 px-1 text-left text-[12px] leading-[1.4] text-ink2"><span>{ios ? "iOS" : "Google Play"} shares only your age range with Paper, never your birth date. You need to be 13 or older to join.</span><span>By continuing you agree to the <button type="button" className="text-accent">Terms</button> and <button type="button" className="text-accent">Privacy Policy</button>.</span></div>
              {correctedEmail && <button type="button" onClick={() => setEmail(correctedEmail)} className="self-start px-1 text-[13px] text-accent">Use {correctedEmail}</button>}
            </div>}
            {step === "handle" && <><div className="flex h-[54px] items-center rounded-[14px] border border-rule bg-surface px-4"><span className="text-ink2">@</span><input autoCapitalize="none" value={username} onChange={(e) => { setUsername(e.target.value); setUsernameEdited(true); }} placeholder="username" className="h-full min-w-0 flex-1 bg-transparent pl-1 text-[15px] outline-none"/><span className="text-[12px] text-ink2">.{host}</span></div><p className="px-1 text-left text-[12px] text-ink2">Use 3–20 letters, numbers and hyphens.</p></>}
            {step === "verify" && <><input autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" className={`${fieldClass} text-center font-mono text-[24px] tracking-[0.35em]`}/>{code.length === 6 ? <span className="flex items-center justify-center gap-1 py-2 text-[13px] text-accent"><Icon name="check-circle" size={16}/>Email confirmed</span> : <button type="button" onClick={() => setCode("482107")} className="self-center py-2 text-[13px] text-accent"><Icon name="envelope-simple" size={16} className="mr-2 inline-block"/>From Mail · 482107</button>}</>}
            {step === "profile" && <>
              <div className="flex w-full flex-col gap-3">
                <label className="relative grid aspect-[3/1] w-full cursor-pointer place-items-center overflow-hidden rounded-[14px] border border-rule bg-surface text-[13px] text-ink2">
                  {profileHeader ? <img src={profileHeader} alt="Profile header preview" className="absolute inset-0 h-full w-full object-cover" /> : <span className="flex items-center gap-2"><Icon name="image" size={19}/>Add a header</span>}
                  <input type="file" accept="image/*" aria-label="Upload profile header" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const file = e.target.files?.[0]; if (file) { if (profileHeader) URL.revokeObjectURL(profileHeader); setProfileHeader(URL.createObjectURL(file)); } }} />
                </label>
                <div className="flex items-center gap-3">
                  <label className="relative grid h-14 w-14 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full border border-rule bg-surface text-ink2">
                    {profilePhoto ? <img src={profilePhoto} alt="Profile photo preview" className="absolute inset-0 h-full w-full object-cover" /> : <Icon name="camera" size={20}/>}
                    <input type="file" accept="image/*" aria-label="Upload profile photo" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const file = e.target.files?.[0]; if (file) { if (profilePhoto) URL.revokeObjectURL(profilePhoto); setProfilePhoto(URL.createObjectURL(file)); } }} />
                  </label>
                  <span className="text-[12px] text-ink2">Photo and header are optional.</span>
                </div>
              </div>
              <input autoComplete="name" value={name} onChange={(e) => { setName(e.target.value); if (!usernameEdited) setUsername(e.target.value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 20)); }} placeholder="Name" className={fieldClass}/>
              <div className="flex h-[54px] w-full items-center rounded-[14px] border border-rule bg-surface px-4"><span className="text-ink2">@</span><input autoCapitalize="none" autoComplete="username" value={username} onChange={(e) => { setUsername(e.target.value.toLowerCase()); setUsernameEdited(true); }} placeholder="handle" className="h-full min-w-0 flex-1 bg-transparent pl-1 text-[15px] outline-none"/><span className="max-w-[140px] truncate text-[12px] text-ink2">{network === "fedi" ? `@${host}` : `.${host}`}</span></div>
              {username && (usernameTaken ? <div className="flex flex-col gap-2 px-1 text-left"><p className="text-[12px] text-red-600">That handle is taken. These are free:</p><div className="flex flex-wrap gap-2">{usernameSuggestions.map((suggestion) => <button key={suggestion} type="button" onClick={() => { setUsername(suggestion); setUsernameEdited(true); }} className="rounded-full border border-rule px-3 py-1.5 text-[12px] text-accent">{suggestion}</button>)}</div></div> : usernameValid ? <p className="px-1 text-left text-[12px] text-accent">@{username} is available</p> : <p className="px-1 text-left text-[12px] text-ink2">Use 3 to 20 letters, numbers or hyphens.</p>)}
              <textarea value={bio} onChange={(e) => setBio(e.target.value.slice(0, 160))} placeholder="Bio (optional)" rows={3} className="w-full resize-none rounded-[14px] border border-rule bg-surface p-4 text-[15px] text-ink outline-none placeholder:text-ink2" aria-label="Bio" />
              <p className="px-1 text-right text-[11px] text-ink2">{bio.length}/160</p>
              <p className="px-1 text-left text-[11px] font-mono uppercase tracking-[0.06em] text-ink2">How you’ll appear</p>
              <div className="overflow-hidden rounded-[14px] bg-surface text-left"><div className="relative h-20 bg-chip">{profileHeader && <img src={profileHeader} alt="" className="h-full w-full object-cover"/>}<span className="absolute -bottom-5 left-4 grid h-12 w-12 place-items-center overflow-hidden rounded-full border-2 border-surface bg-accent font-serif text-[19px] font-semibold text-white">{profilePhoto ? <img src={profilePhoto} alt="" className="h-full w-full object-cover"/> : name.trim().charAt(0).toUpperCase() || "?"}</span></div><div className="px-4 pb-4 pt-7"><p className="text-[15px] font-semibold">{name || "Your name"}</p><p className="text-[12px] text-ink2">@{username || "handle"}{network === "fedi" ? `@${host}` : `.${host}`}</p>{bio && <p className="mt-2 whitespace-pre-wrap text-[13px]">{bio}</p>}</div></div>
            </>}
            {step === "interests" && <>
              <div className="mb-5 flex w-full flex-col gap-3 rounded-[14px] border border-rule bg-surface p-4 text-left">
                <div><p className="mb-2 px-1 text-[13px] text-ink2">Language</p><div className="flex flex-wrap gap-[7px]">{["English", "Español", "Français", "Deutsch", "Português", "日本語"].map((item) => <button key={item} type="button" aria-pressed={language === item} onClick={() => setLanguage(item)} className={`min-h-[38px] rounded-full border px-[14px] text-[14px] font-medium ${language === item ? "border-accent bg-accent text-white" : "border-rule bg-surface text-ink"}`}>{item}</button>)}</div></div>
                <div><p className="mb-2 px-1 text-[13px] text-ink2">Region · up to two</p><div className="flex flex-wrap gap-2">{["Europe", "North America", "Latin America", "Asia", "Africa", "Oceania"].map((item) => { const selected = selectedRegions.includes(item); return <button key={item} type="button" aria-pressed={selected} disabled={!selected && selectedRegions.length >= 2} onClick={() => toggle(item, selectedRegions, setSelectedRegions)} className={`min-h-8 rounded-full border px-3 text-[12px] disabled:opacity-40 ${selected ? "border-accent bg-accent text-white" : "border-rule bg-bg text-ink"}`}>{item}</button>; })}</div></div>
              </div>
              <p className="mb-2 text-[11px] font-mono uppercase tracking-[0.08em] text-ink2">Interests</p>
              <div className="mb-5 flex flex-wrap justify-center gap-[7px]">
              {interests.map((item) => {
                const selected = selectedInterests.includes(item);
                return <button key={item} type="button" onClick={() => toggle(item, selectedInterests, setSelectedInterests)} className={`min-h-[38px] rounded-full border px-[14px] text-[14px] font-medium transition-colors ${selected ? "border-accent bg-accent text-white" : "border-rule bg-surface text-ink"}`}>{item}</button>;
              })}
              </div>
            </>}
            {step === "feed" && <>
              <section className="mb-5 flex flex-col gap-3 rounded-[14px] bg-surface p-4">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1"><p className="font-serif text-[20px] font-medium tracking-[-0.01em]">{feedMeterLabel}{feedFollowCount > 0 && ` · ${feedFollowCount} following`}</p><p className="mt-0.5 text-[13px] leading-[1.4] text-ink2">{feedMeterSub}</p></div>
                  {canFollowAllSuggested && selectedInterests.length > 0 && <button type="button" onClick={() => { setSelectedPeople(suggestedPeople); setSelectedFeeds(suggestedFeeds); }} className="shrink-0 rounded-full border border-accent px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.04em] text-accent">Follow all</button>}
                </div>
                <div className="flex gap-1" role="progressbar" aria-label="Timeline activity" aria-valuemin={0} aria-valuemax={3} aria-valuenow={feedLevel}>{[0, 1, 2].map((level) => <span key={level} className={`h-1 flex-1 rounded-full ${level < feedLevel ? "bg-accent" : "bg-rule"}`} />)}</div>
              </section>
              {selectedInterests.length === 0 ? <><p className="mb-3 text-[13px] text-ink2">Pick a few topics to see people and collections suggested for you.</p><div className="flex flex-wrap gap-[7px]">{interests.map((item) => { const selected = selectedInterests.includes(item); return <button key={item} type="button" onClick={() => toggle(item, selectedInterests, setSelectedInterests)} className={`min-h-[36px] rounded-full border px-3 text-[13px] ${selected ? "border-accent bg-accent text-white" : "border-rule bg-surface text-ink"}`}>{item}</button>; })}</div></> : <>
                <div className="mb-3 flex items-center justify-between"><p className="text-[11px] font-mono uppercase tracking-[0.08em] text-ink2">People</p>{suggestedPeople.length > 0 && <button type="button" onClick={() => setSelectedPeople(suggestedPeople)} className="text-[12px] font-semibold text-accent">Follow all</button>}</div>
                {suggestedPeople.map((item) => <button key={item} type="button" onClick={() => toggle(item, selectedPeople, setSelectedPeople)} className={`${choiceClass} min-h-[54px] ${selectedPeople.includes(item) ? "border-accent" : ""}`}><span className="grid h-9 w-9 place-items-center rounded-full bg-chip font-serif font-semibold">{item.split(" ").map((part) => part[0]).join("")}</span><span className="flex-1 text-[14px] font-semibold">{item}</span><span className="text-[12px] font-semibold text-accent">{selectedPeople.includes(item) ? "Following" : "Follow"}</span></button>)}
                <p className="mb-2 mt-5 text-[11px] font-mono uppercase tracking-[0.08em] text-ink2">{network === "fedi" ? "Collections" : network === "atmo" ? "Starter packs" : "Starter packs and collections"}</p>
                {suggestedFeeds.map((item) => <button key={item} type="button" onClick={() => toggle(item, selectedFeeds, setSelectedFeeds)} className={`${choiceClass} min-h-[54px] ${selectedFeeds.includes(item) ? "border-accent" : ""}`}><Icon name="squares-four" size={19} className="text-accent"/><span className="flex-1 text-[14px] font-semibold">{item}</span><span className="text-[12px] font-semibold text-accent">{selectedFeeds.includes(item) ? "Following" : "Follow"}</span></button>)}
                <p className="mt-3 text-center text-[13px] text-ink2">Your timeline starts with {selectedPeople.length + selectedFeeds.length} follows.</p>
              </>}
            </>}
            {step === "people" && suggestedPeople.map((item) => <button key={item} type="button" onClick={() => toggle(item, selectedPeople, setSelectedPeople)} className={`${choiceClass} min-h-[58px] ${selectedPeople.includes(item) ? "border-accent" : ""}`}><span className="grid h-9 w-9 place-items-center rounded-full bg-chip font-serif font-semibold">{item.split(" ").map((part) => part[0]).join("")}</span><span className="flex-1 text-[14px] font-semibold">{item}</span><span className="text-[12px] font-semibold text-accent">{selectedPeople.includes(item) ? "Following" : "Follow"}</span></button>)}
            {step === "topics" && suggestedFeeds.map((item) => <button key={item} type="button" onClick={() => toggle(item, selectedFeeds, setSelectedFeeds)} className={`${choiceClass} min-h-[58px] ${selectedFeeds.includes(item) ? "border-accent" : ""}`}><Icon name="squares-four" size={19} className="text-accent"/><span className="flex-1 text-[14px] font-semibold">{item}</span><span className="text-[12px] font-semibold text-accent">{selectedFeeds.includes(item) ? "Following" : "Follow"}</span></button>)}
            {step === "safety" && <div className="flex w-full flex-col gap-3">
              <section className="flex flex-col gap-2 rounded-[14px] bg-surface p-4">
                <p className="text-[13px] font-semibold">Sensitive media</p>
                <div className="flex rounded-[10px] bg-chip p-[3px]">{([ ["blur", "Blur"], ["show", "Show"], ["hide", "Hide"] ] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={mediaMode === value} onClick={() => setMediaMode(value)} className={`h-[34px] flex-1 rounded-[8px] text-[11px] font-mono uppercase ${mediaMode === value ? "bg-surface font-semibold text-ink shadow-sm" : "text-ink2"}`}>{label}</button>)}</div>
                <p className="text-[12px] leading-[1.4] text-ink2">{{ blur: "Marked photos and videos stay blurred until you tap them.", show: "Marked photos and videos show as posted.", hide: "Posts with marked photos or videos don?t appear." }[mediaMode]}</p>
                <p className="pt-2 text-[13px] font-semibold">Content warnings</p>
                <div className="flex rounded-[10px] bg-chip p-[3px]">{([ ["collapsed", "Collapsed"], ["expanded", "Expanded"] ] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={warningMode === value} onClick={() => setWarningMode(value)} className={`h-[34px] flex-1 rounded-[8px] text-[11px] font-mono uppercase ${warningMode === value ? "bg-surface font-semibold text-ink shadow-sm" : "text-ink2"}`}>{label}</button>)}</div>
                <p className="text-[12px] leading-[1.4] text-ink2">{warningMode === "collapsed" ? "You see the warning first and the post on tap." : "Posts open with the warning shown above them."}</p>
              </section>
              <section className="flex flex-col gap-2 rounded-[14px] bg-surface p-4">
                <div><p className="text-[13px] font-semibold">Keyword filters</p><p className="mt-1 text-[12px] text-ink2">Filter a word, phrase or whole topic. Smart matching also catches related words: ?Spoilers? covers ?finale? and #spoilers too.</p></div>
                <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); addKeywordFilter(); }}><input value={keywordDraft} onChange={(event) => setKeywordDraft(event.target.value)} placeholder="Add a word or phrase" className="h-10 min-w-0 flex-1 rounded-full border border-rule bg-bg px-3 text-[13px] outline-none"/><button type="submit" disabled={!keywordDraft.trim()} className="h-10 rounded-full bg-chip px-4 text-[13px] font-semibold text-accent disabled:opacity-45">Add</button></form>
                {keywordFilters.length > 0 && <div className="flex flex-wrap gap-2">{keywordFilters.map((term) => <button key={term} type="button" aria-label={`Remove ${term} filter`} onClick={() => setKeywordFilters((current) => current.filter((item) => item !== term))} className="rounded-full bg-chip px-3 py-1.5 text-[12px]">{term} <span className="pl-1 text-ink2">?</span></button>)}</div>}
                <p className="text-[12px] font-medium text-ink2">Suggested</p><div className="flex flex-wrap gap-2">{["Spoilers", "Politics", "Crypto"].filter((term) => !keywordFilters.includes(term)).map((term) => <button key={term} type="button" onClick={() => { setKeywordFilters((current) => [...current, term]); }} className="rounded-full border border-rule px-3 py-1.5 text-[12px] text-ink2">+ {term}</button>)}</div>
              </section>
              <section className="flex flex-col gap-1 rounded-[14px] bg-surface p-4"><p className="mb-1 text-[13px] font-semibold">Requests</p>
                <label className="flex min-h-[48px] items-center gap-3 text-[13px]"><input type="checkbox" checked={safetyPrefs.approveFollowers} onChange={(event) => setSafetyPrefs((current) => ({ ...current, approveFollowers: event.target.checked }))} className="accent-accent"/><span>Approve new followers</span></label>
                {safetyPrefs.approveFollowers && <label className="flex min-h-[48px] items-center gap-3 text-[13px]"><input type="checkbox" checked={safetyPrefs.followBack} onChange={(event) => setSafetyPrefs((current) => ({ ...current, followBack: event.target.checked }))} className="accent-accent"/><span>Follow back when I approve</span></label>}
                <p className="border-t border-rule pt-3 text-[12px] leading-[1.4] text-ink2">Moderators on {host} handle spam, abuse and blocking whole servers. You can report any post or account, and block or mute anyone from the post menu.</p>
              </section>
              <section className="flex flex-col gap-1 rounded-[14px] bg-surface p-4"><p className="mb-1 text-[13px] font-semibold">Who can reach you</p>
                {([["quiet", "Filter notifications from accounts newer than 30 days"], ["directMessages", "Only people you follow can message you"], ["quotePosts", "Let people quote your posts"]] as const).map(([key, label]) => <label key={key} className="flex min-h-[48px] items-center gap-3 text-[13px]"><input type="checkbox" checked={safetyPrefs[key]} onChange={(event) => setSafetyPrefs((current) => ({ ...current, [key]: event.target.checked }))} className="accent-accent"/><span>{label}</span></label>)}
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
          {step === "home" && mode !== "new" && <button type="button" onClick={startCreate} className={`text-accent ${ios ? "min-h-[40px] px-4 text-[17px]" : "h-10 rounded-full px-3 text-[14px] font-medium"}`}>New to Paper? Create an account</button>}
          {(step !== "home" || mode === "new") && <button type="button" onClick={next} disabled={!canContinue()} className={`h-10 rounded-full bg-accent text-white disabled:opacity-45 ${ios ? "min-w-[160px] px-8 text-[17px] font-semibold" : "px-6 text-[14px] font-medium"}`}>{primaryLabel}</button>}
          {step === "rules" && <button type="button" className={`text-accent ${ios ? "min-h-[40px] px-4 text-[17px]" : "h-10 rounded-full px-3 text-[14px] font-medium"}`}>Privacy policy</button>}
          {step === "password" && <button type="button" className={`text-accent ${ios ? "min-h-[40px] px-4 text-[17px]" : "h-10 rounded-full px-3 text-[14px] font-medium"}`}>Forgot password?</button>}
          {step === "signin" && <button type="button" onClick={startCreate} className={`text-accent ${ios ? "min-h-[40px] px-4 text-[17px]" : "h-10 rounded-full px-3 text-[14px] font-medium"}`}>Create an account instead</button>}
          {step === "id" && network === "paper" && <button type="button" onClick={startCreate} className={`text-accent ${ios ? "min-h-[40px] px-4 text-[17px]" : "h-10 rounded-full px-3 text-[14px] font-medium"}`}>Create a Paper account</button>}
          {["interests", "feed", "people", "topics"].includes(step) && <button type="button" onClick={next} className={`min-h-10 text-accent ${ios ? "px-4 text-[17px]" : "rounded-full px-3 text-[14px] font-medium"}`}>Skip</button>}
          {step === "notify" && <button type="button" onClick={() => { turnNotificationsOff(); setStep("touches"); }} className={`min-h-10 text-accent ${ios ? "px-4 text-[17px]" : "rounded-full px-3 text-[14px] font-medium"}`}>Not now</button>}
        </footer>
      </>}
      {oauthPrompt && <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/45 px-6" onClick={() => setOauthPrompt(null)}>
        {oauthPrompt === "confirm" ? <section role="dialog" aria-modal="true" aria-labelledby="oauth-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-[270px] overflow-hidden rounded-[14px] bg-surface text-center text-ink shadow-2xl">
          <div className="flex flex-col gap-1 px-4 pb-4 pt-[19px]">
            <h2 id="oauth-title" className="text-[17px] font-semibold leading-[1.3]">“Paper” Wants to Use “{fediverseHost}” to Sign In</h2>
            <p className="text-[13px] leading-[1.4] text-ink2">This lets the app and website share information about you.</p>
          </div>
          <div className="flex border-t border-rule">
            <button type="button" onClick={() => setOauthPrompt(null)} className="h-11 flex-1 border-r border-rule text-[17px] text-accent">Cancel</button>
            <button type="button" onClick={() => setOauthPrompt("browser")} className="h-11 flex-1 text-[17px] font-semibold text-accent">Continue</button>
          </div>
        </section> : <section role="dialog" aria-modal="true" aria-labelledby="oauth-browser-title" onClick={(event) => event.stopPropagation()} className="absolute inset-x-0 bottom-0 top-[58px] flex flex-col overflow-hidden rounded-t-[20px] bg-white text-[#16150f] shadow-2xl">
          <header className="flex h-[58px] shrink-0 items-center gap-2 border-b border-[#ddd] bg-[#f2f2f4] px-[14px]">
            <button type="button" onClick={() => setOauthPrompt(null)} className="min-h-11 text-[17px] text-[#0a7aff]">Cancel</button>
            <h2 id="oauth-browser-title" className="flex flex-1 items-center justify-center gap-1 text-[14px] font-normal"><Icon name="lock-key" size={13}/>{fediverseHost}</h2>
            <span className="w-[52px]" />
          </header>
          <div className="flex flex-1 flex-col items-center gap-[14px] px-[26px] pb-5 pt-9 text-center font-sans">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-[#6364ff] text-white"><img src="/brand/mastodon-white.svg" alt="" className="h-8 w-8 object-contain"/></span>
            <p className="text-[21px] font-bold">Authorize Paper</p>
            <p className="text-[14px] leading-[1.45] text-[#555]">Signed in as <strong>{handle.startsWith("@") ? handle : `@${handle}`}</strong>. Paper is asking to use this account.</p>
            <div className="w-full overflow-hidden rounded-[10px] border border-[#e3e3e6] text-left text-[14px]">
              <div className="border-b border-[#e3e3e6] px-[14px] py-[11px]"><strong>Read</strong> <span className="text-[#666]">your timeline, profile and lists</span></div>
              <div className="border-b border-[#e3e3e6] px-[14px] py-[11px]"><strong>Write</strong> <span className="text-[#666]">posts, replies and follows</span></div>
              <div className="px-[14px] py-[11px]"><strong>Push</strong> <span className="text-[#666]">notifications to this device</span></div>
            </div>
            <div className="mt-auto flex w-full flex-col gap-2">
              <button type="button" onClick={() => { addConnectedAccount("fedi", handle); const adding = addingAccount; setAddingAccount(false); setOauthPrompt(null); setStep(adding ? "accounts" : "done"); }} className="h-[46px] rounded-[8px] bg-[#6364ff] text-[16px] font-semibold text-white">Authorize</button>
              <button type="button" onClick={() => setOauthPrompt(null)} className="h-[46px] rounded-[8px] text-[16px] font-semibold text-[#6364ff]">Deny</button>
            </div>
          </div>
        </section>}
      </div>}
      {notificationPrompt && <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/45 px-6" onClick={() => setNotificationPrompt(false)}>
        {ios ? <section role="dialog" aria-modal="true" aria-labelledby="notification-prompt-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-[270px] overflow-hidden rounded-[14px] bg-surface text-center text-ink shadow-2xl">
          <div className="flex flex-col gap-1 px-4 pb-4 pt-[19px]"><h2 id="notification-prompt-title" className="text-[17px] font-semibold leading-[1.3]">“Paper” Would Like to Send You Notifications</h2><p className="text-[13px] leading-[1.4]">Notifications may include alerts, sounds and icon badges. You can change this in Settings.</p></div>
          <div className="flex border-t border-rule"><button type="button" onClick={() => { setNotificationPrompt(false); turnNotificationsOff(); setStep("touches"); }} className="h-11 flex-1 border-r border-rule text-[17px] text-accent">Don’t Allow</button><button type="button" onClick={() => { setNotificationPrompt(false); setStep("touches"); }} className="h-11 flex-1 text-[17px] font-semibold text-accent">Allow</button></div>
        </section> : <section role="dialog" aria-modal="true" aria-labelledby="notification-prompt-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-[360px] rounded-[28px] bg-surface px-6 py-6 text-center text-ink shadow-2xl">
          <Icon name="bell" size={24} className="mx-auto text-accent"/><h2 id="notification-prompt-title" className="mt-4 text-[22px] leading-[1.3]">Allow Paper to send you notifications?</h2>
          <div className="mt-5 flex flex-col gap-2"><button type="button" onClick={() => { setNotificationPrompt(false); setStep("touches"); }} className="h-11 rounded-full bg-accent text-[14px] font-medium text-white">Allow</button><button type="button" onClick={() => { setNotificationPrompt(false); turnNotificationsOff(); setStep("touches"); }} className="h-11 rounded-full bg-chip text-[14px] font-medium text-ink">Don’t allow</button></div>
        </section>}
      </div>}
      {hostPickerOpen && <div className="fixed inset-0 z-[10001] flex items-end bg-black/45" onClick={() => setHostPickerOpen(false)}>
        <section role="dialog" aria-modal="true" aria-labelledby="host-picker-title" onClick={(event) => event.stopPropagation()} className={`w-full bg-surface px-[18px] pb-[max(34px,env(safe-area-inset-bottom))] pt-[10px] text-ink ${ios ? "rounded-t-[14px]" : "rounded-t-[28px]"}`}>
          <span className="mx-auto mb-[14px] block h-[5px] w-9 rounded-full bg-rule" />
          <div className="mb-[14px] text-center"><h2 id="host-picker-title" className="font-serif text-[22px] font-semibold">Choose a host</h2><p className="mt-1 text-[13px] text-ink2">Your handle and posts live here. You can move later.</p></div>
          <div className="overflow-hidden rounded-[14px] border border-rule bg-surface">
            {recommendedHosts.map(([domain, kind, note]) => <button key={domain} type="button" onClick={() => { setHost(domain); setHostPicked(true); setHostPickerOpen(false); }} className="flex min-h-[62px] w-full items-center gap-3 border-b border-rule px-4 py-[11px] text-left last:border-0">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-white ${kind === "paper" ? "bg-accent font-serif text-[21px] font-semibold" : kind === "bsky" ? "bg-[#0a7aff]" : kind === "masto" ? "bg-[#6364ff]" : "bg-[#16150f] text-[18px] font-semibold"}`}>{kind === "paper" ? "P" : kind === "blacksky" ? "B" : <img src={kind === "masto" ? "/brand/mastodon-white.svg" : "/brand/bluesky-white.svg"} alt="" className="h-5 w-5 object-contain"/>}</span>
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{domain}</span><span className="block text-[13px] text-ink2">{note}</span></span>
              {host === domain && <Icon name="check" size={20} className="text-accent"/>}
            </button>)}
          </div>
        </section>
      </div>}
      {learnHomeOpen && <div className="fixed inset-0 z-[10001] flex items-end bg-black/45" onClick={() => setLearnHomeOpen(false)}><section role="dialog" aria-modal="true" aria-labelledby="home-server-title" onClick={(event) => event.stopPropagation()} className={`w-full bg-surface px-5 pb-[max(28px,env(safe-area-inset-bottom))] pt-5 text-ink ${ios ? "rounded-t-[14px]" : "rounded-t-[28px]"}`}><h2 id="home-server-title" className="font-serif text-[22px] font-semibold">What’s a home server?</h2><p className="mt-3 text-[14px] leading-[1.5]">The server that keeps your account, stores your posts and sets the rules you sign up to. Whichever you pick, you can follow and reply to people on any other server.</p><h3 className="mt-5 text-[14px] font-semibold">Can I change it later?</h3><p className="mt-1 text-[14px] leading-[1.5] text-ink2">Yes. You can move your account to another home in Settings and bring your followers with you.</p><button type="button" onClick={() => setLearnHomeOpen(false)} className="mt-5 h-11 w-full rounded-full bg-accent text-[14px] font-semibold text-white">Got it</button></section></div>}
    </main>
  );
}
