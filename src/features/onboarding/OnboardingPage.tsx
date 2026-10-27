import { useEffect, useState } from "react";
import Icon from "../../components/ui/Icon";
import { getPlatform } from "../../lib/platform";

type Step = "welcome" | "home" | "id" | "password" | "rules" | "account" | "handle" | "verify" | "profile" | "interests" | "people" | "topics" | "notify" | "accounts" | "done";
type Network = "paper" | "atmo" | "fedi";

const interests = ["Photography", "Local news", "Science", "Books", "TV & Film", "Music", "Sports", "Food", "Climate", "Design", "Politics", "Art", "Tech", "NBA", "NFL", "Parenting", "Anime", "AI", "World News", "Apple", "Console Gaming", "PC Gaming", "Open Source", "K-Pop", "Entertainment", "Fashion", "Leisure & Travel", "Fitness", "Mental Health", "Pets & Wildlife"];
const suggestedPeople = ["Mara Okonjo", "Leticia Gonzales", "Wayne Tsai", "Priya Raman"];
const suggestedFeeds = ["Harbour Watch", "Expired Film", "Quiet Posters", "Local news"];
const helloWords = ["Hello", "Hola", "Bonjour", "Ciao", "Hej"];
const communityRules = [
  "Treat people as people. No harassment, threats or hate.",
  "Put a content warning on sensitive media and spoilers.",
  "No spam or scams. Automated accounts carry the bot label.",
  "Don’t impersonate anyone. Parody accounts say so in their name.",
  "Posts here also reach Bluesky and the fediverse, and other servers keep their own copies.",
];

const networkInfo: Record<Network, { title: string; subtitle: string; logo?: string }> = {
  paper: { title: "Sign in with Paper", subtitle: "papersns.social or your own domain" },
  atmo: { title: "Sign in to the ATmosphere", subtitle: "Bluesky, Blacksky and other hosts", logo: "/brand/bluesky-white.svg" },
  fedi: { title: "Sign in to the Fediverse", subtitle: "Mastodon and compatible servers", logo: "/brand/mastodon-white.svg" },
};

export default function OnboardingPage({ onComplete }: { onComplete: () => void }) {
  const ios = getPlatform() === "ios";
  const [step, setStep] = useState<Step>("welcome");
  const [network, setNetwork] = useState<Network>("paper");
  const [oauthPrompt, setOauthPrompt] = useState<"confirm" | "browser" | null>(null);
  const [notificationPrompt, setNotificationPrompt] = useState(false);
  const [addingAccount, setAddingAccount] = useState(false);
  const [connectedAccounts, setConnectedAccounts] = useState<Array<{ network: Network; handle: string }>>([]);
  const [mode, setMode] = useState<"in" | "new">("in");
  const [handle, setHandle] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("ada@mensah.studio");
  const [newPassword, setNewPassword] = useState("tidetables");
  const [dateOfBirth, setDateOfBirth] = useState("1994-03-14");
  const [host, setHost] = useState("papersns.social");
  const [hostPickerOpen, setHostPickerOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [selectedPeople, setSelectedPeople] = useState<string[]>([]);
  const [selectedFeeds, setSelectedFeeds] = useState<string[]>([]);
  const [notificationPrefs, setNotificationPrefs] = useState({ replies: true, followers: true, likes: false });
  const [hello, setHello] = useState(0);
  const fediverseHost = handle.match(/@([^@.]+(?:\.[^@.]+)+)$/)?.[1] ?? "coast.social";
  const accountCount = connectedAccounts.length || 1;
  const normalizedHandle = handle.trim().replace(/^@/, "").toLowerCase();
  const atmoHost = normalizedHandle.endsWith(".bsky.social")
    ? "bsky.social"
    : normalizedHandle.endsWith(".blacksky.app")
      ? "blacksky.app"
      : null;

  useEffect(() => {
    if (step !== "welcome") return;
    const timer = window.setInterval(() => setHello((value) => (value + 1) % helloWords.length), 1800);
    return () => window.clearInterval(timer);
  }, [step]);

  const finish = () => {
    localStorage.setItem("paper-onboarding-complete", "yes");
    onComplete();
  };
  const startCreate = () => { setMode("new"); setNetwork("paper"); setStep("rules"); };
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

  const title: Partial<Record<Step, string>> = {
    home: "Sign in", id: ({ paper: "Sign in with Paper", atmo: "Sign in to the ATmosphere", fedi: "Sign in to the Fediverse" } as const)[network], password: "Enter your password", rules: "A few ground rules", account: "Your account", accounts: "Your accounts",
    handle: "Choose a username", verify: "Confirm your email", profile: "Your profile", interests: "What are your interests?",
    people: "People to follow", topics: "Feeds, groups and hashtags", notify: "Notifications", done: mode === "new" ? `Welcome${name ? `, ${name.split(" ")[0]}` : ""}` : "You’re all set",
  };
  const description: Partial<Record<Step, string>> = {
    home: "Use an account you already have. You can add more afterwards.",
    id: "Enter your handle or email. Paper works out where your account lives.",
    password: `For ${handle ? `@${handle.replace(/^@/, "")}` : "your account"} on ${network === "paper" ? "papersns.social" : network === "atmo" ? atmoHost ?? "your ATmosphere host" : fediverseHost}.`,
    rules: "papersns.social is moderated by the Paper team. These apply to everyone it hosts.",
    account: "Only you see this. Your email is used to sign in and to recover the account.",
    handle: "This is your handle on the ATmosphere and the fediverse.", verify: `Enter the 6-digit code sent to ${email || "your email"}.`,
    profile: "People see this next to everything you post.",
    interests: "Pick a few. Paper uses them to suggest feeds, groups, hashtags and people.", people: "Based on what you picked. You can unfollow anyone later.",
    topics: "Based on your interests. Follow a few to fill your home timeline.", notify: "Choose what Paper may tell you about. You can change this per account later.",
    done: mode === "new" ? "Your account is ready. Your first posts reach the ATmosphere and the fediverse." : `Your timeline is ready, built from ${accountCount} ${accountCount === 1 ? "account" : "accounts"}.`,
  };

  const canContinue = () => {
    if (step === "id") return handle.trim().length > 2;
    if (step === "password") return password.length > 0;
    if (step === "account") return /.+@.+\..+/.test(email) && newPassword.length >= 8 && !!dateOfBirth;
    if (step === "handle") return /^[a-zA-Z0-9._-]{3,24}$/.test(username);
    if (step === "verify") return code.length === 6;
    if (step === "profile") return name.trim().length > 0;
    return true;
  };
  const next = () => {
    switch (step) {
      case "welcome": setStep("home"); break;
      case "home": startSignIn(network); break;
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
      case "account": setStep("handle"); break;
      case "handle": setStep("verify"); break;
      case "verify": setStep("profile"); break;
      case "profile": setStep("interests"); break;
      case "interests": setStep("people"); break;
      case "people": setStep("topics"); break;
      case "topics": setStep("notify"); break;
      case "notify": setNotificationPrompt(true); break;
      case "done": finish(); break;
    }
  };
  const back = () => {
    const prior: Partial<Record<Step, Step>> = { home: "welcome", id: "home", password: "id", accounts: "id", account: "rules", handle: "account", verify: "handle", profile: "verify", interests: "profile", people: "interests", topics: "people", notify: mode === "in" ? "accounts" : "topics" };
    if (prior[step]) setStep(prior[step]!);
    else if (step === "done") setStep(mode === "new" ? "notify" : "password");
  };

  const fieldClass = `h-[54px] w-full px-4 text-ink outline-none placeholder:text-ink2 focus:border-accent ${ios ? "rounded-[12px] border-0 bg-surface text-[17px]" : "rounded-[4px] border border-ink2 bg-transparent text-[16px]"}`;
  const choiceClass = "flex min-h-[62px] w-full items-center gap-3 rounded-[14px] border border-rule bg-surface px-4 text-left text-ink transition-colors active:bg-chip";
  const primaryLabel = step === "welcome" ? "Continue" : step === "password" ? "Sign in" : step === "rules" ? "I agree" : step === "verify" ? "Confirm" : step === "notify" ? "Allow notifications" : step === "done" ? "Start reading" : "Continue";
  const systemFont = ios ? "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif" : "Roboto, system-ui, sans-serif";
  const titleStyle = { fontFamily: systemFont, fontSize: 32, lineHeight: 1.15, fontWeight: ios ? 700 : 400, letterSpacing: ios ? "0.01em" : "0", textAlign: ios ? "center" as const : "left" as const };
  const bodyStyle = { fontFamily: systemFont, fontSize: ios ? 17 : 16, lineHeight: 1.35, textAlign: ios ? "center" as const : "left" as const };
  const headingIcons: Partial<Record<Step, string>> = { password: "lock-key", rules: "shield-check", account: "user", accounts: "users", handle: "at", verify: "envelope-simple", interests: "sparkle", people: "user-plus", topics: "list-bullets", notify: "bell", done: "check-circle" };

  return (
    <main className="fixed inset-0 z-[10000] flex flex-col bg-bg text-ink" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)", fontFamily: systemFont }}>
      {step !== "welcome" && step !== "done" && <header className={`flex shrink-0 items-center ${ios ? "h-[44px] px-2" : "h-[56px] px-1"}`}>
        <button type="button" onClick={back} aria-label="Back" className={`flex items-center gap-1 text-accent ${ios ? "min-h-[44px] px-2 text-[17px]" : "h-12 w-12 justify-center rounded-full text-ink"}`}>
          <Icon name="arrow-left" size={ios ? 22 : 24}/>{ios && "Back"}
        </button>
        <span className="flex-1" />
        <span className="w-12" />
      </header>}

      {step === "welcome" ? <section className="flex flex-1 flex-col items-center justify-between px-7 pb-3 pt-[120px] text-center">
        <div className="flex flex-col items-center gap-4">
          <div className="min-h-[84px] font-serif text-[78px] italic leading-[1.05] tracking-[-0.03em] text-ink">{helloWords[hello]}</div>
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink2">Paper.</span>
        </div>
        <button type="button" onClick={next} aria-label="Get started" className="flex flex-col items-center gap-3 text-[13px] text-ink2">
          <span className="grid h-[60px] w-[60px] place-items-center rounded-full bg-accent text-white"><Icon name="arrow-right" size={24}/></span>Get started
        </button>
      </section> : <>
        <section className="flex-1 overflow-y-auto px-0 pb-5 pt-0">
          {(step === "home" || step === "id" || step === "password" || step === "rules" || step === "account" || step === "accounts" || step === "handle" || step === "verify" || step === "profile" || step === "interests" || step === "people" || step === "topics" || step === "notify" || step === "done") && <div className={`mx-auto flex w-full max-w-[560px] flex-col px-6 ${ios ? "items-center pt-2 text-center" : "items-start pt-3 text-left"}`}>
            {step === "home" && <span className="mb-[10px] grid h-[72px] w-[72px] place-items-center rounded-[17px] bg-accent font-serif text-[44px] font-semibold text-white">P</span>}
            {step === "id" && <span className={`mb-[10px] grid h-[72px] w-[72px] place-items-center rounded-full text-white ${network === "paper" ? "bg-accent font-serif text-[42px] font-semibold" : network === "atmo" ? "bg-[#0a7aff]" : "bg-[#6364ff]"}`}>{network === "paper" ? "P" : <img src={networkInfo[network].logo} alt="" className="h-10 w-10 object-contain"/>}</span>}
            {headingIcons[step] && <Icon name={headingIcons[step]!} size={ios ? 58 : 34} filled={step === "done"} className="mb-[10px] text-accent"/>}
            <h1 style={titleStyle}>{title[step]}</h1>
            <p className="mt-2 max-w-[320px] text-ink2" style={bodyStyle}>{description[step]}</p>
          </div>}

          <div className="mx-auto mt-6 flex w-full max-w-[560px] flex-col gap-0 px-[18px]">
            {step === "home" && <div className="overflow-hidden rounded-[16px] bg-surface">
              {(["paper", "atmo", "fedi"] as Network[]).map((item) => {
                return <button key={item} type="button" onClick={() => startSignIn(item)} className="flex min-h-[78px] w-full items-center gap-[14px] border-b border-rule bg-surface px-4 text-left text-ink last:border-0">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-white ${item === "paper" ? "bg-accent font-serif text-[21px] font-semibold" : item === "atmo" ? "bg-[#0a7aff]" : "bg-[#6364ff]"}`}>{item === "paper" ? "P" : <img src={networkInfo[item].logo} alt="" className="h-[25px] w-[25px] object-contain"/>}</span>
                  <span className="min-w-0 flex-1"><span className="block" style={{ fontSize: ios ? 17 : 16, fontWeight: ios ? 400 : 500 }}>{networkInfo[item].title}</span><span className="mt-0.5 block text-ink2" style={{ fontSize: ios ? 15 : 14 }}>{networkInfo[item].subtitle}</span></span>
                  <Icon name="arrow-right" size={14} className="text-ink2"/>
                </button>;
              })}
            </div>}
            {step === "id" && <>
              <input autoComplete="username" autoCapitalize="none" spellCheck={false} value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="Handle or email" className={fieldClass}/>
              {handle.trim().length > 2 && <div className="flex min-h-[36px] items-center gap-[10px] px-1" aria-live="polite">
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-white ${network === "paper" ? "bg-accent font-serif text-[19px] font-semibold" : network === "atmo" ? "bg-[#0a7aff]" : "bg-[#6364ff]"}`}>
                  {network === "paper" ? "P" : <img src={networkInfo[network].logo} alt="" className="h-[18px] w-[18px] object-contain"/>}
                </span>
                <span className="min-w-0 text-left">
                  <span className="block text-[13px] font-semibold">{network === "paper" ? "Paper" : network === "atmo" ? atmoHost === "bsky.social" ? "Bluesky" : atmoHost === "blacksky.app" ? "Blacksky" : "The ATmosphere" : "Fediverse"}</span>
                  <span className="block truncate font-mono text-[11px] tracking-[0.02em] text-ink2">{network === "paper" ? "papersns.social · ATmosphere and fediverse" : network === "atmo" ? atmoHost ? `${atmoHost} · ATmosphere` : "Bluesky · Blacksky · any PDS" : `${fediverseHost} · Mastodon server`}</span>
                </span>
              </div>}
            </>}
            {step === "password" && <><div className="flex items-center gap-2 self-center rounded-full bg-chip px-3 py-1.5 text-[13px]">
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-white ${network === "paper" ? "bg-accent font-serif font-semibold" : network === "atmo" ? "bg-[#0a7aff]" : "bg-[#6364ff]"}`}>
                {network === "paper" ? "P" : <img src={networkInfo[network].logo} alt="" className="h-[15px] w-[15px] object-contain"/>}
              </span>
              @{handle.replace(/^@/, "")}
            </div><input autoComplete="current-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className={fieldClass}/></>}
            {step === "accounts" && <div className="flex flex-col gap-[18px]">
              <div className="overflow-hidden rounded-[14px] border border-rule bg-surface">
              {(connectedAccounts.length ? connectedAccounts : [{ network, handle }]).map((account) => {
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
              <button type="button" onClick={() => setHostPickerOpen(true)} className={`flex items-center gap-3 border border-rule bg-surface px-[14px] py-[10px] text-left ${ios ? "min-h-[44px] rounded-[12px]" : "min-h-[56px] rounded-[16px]"}`}>
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-white ${host === "papersns.social" ? "bg-accent font-serif text-[17px] font-semibold" : host === "bsky.social" ? "bg-[#0a7aff]" : "bg-[#16150f] text-[15px] font-semibold"}`}>
                  {host === "papersns.social" ? "P" : host === "blacksky.app" ? "B" : <img src="/brand/bluesky-white.svg" alt="" className="h-4 w-4 object-contain"/>}
                </span>
                <span className="min-w-0 flex-1"><span className="block font-mono text-[11px] uppercase tracking-[0.05em] text-ink2">Hosted on</span><span className="block text-[15px] font-semibold">{host}</span></span>
                <span className="text-[15px] font-medium text-accent">Change</span>
              </button>
              <div className={`overflow-hidden border border-rule bg-surface ${ios ? "rounded-[12px]" : "rounded-[16px]"}`}>
                <label className={`flex items-center gap-3 border-b border-rule px-4 last:border-0 ${ios ? "min-h-[44px]" : "min-h-[56px]"}`}>
                  <span className="w-[92px] shrink-0 text-left" style={{ fontSize: ios ? 17 : 16 }}>Email</span>
                  <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-ink2" style={{ fontSize: ios ? 17 : 16 }} />
                </label>
                <label className={`flex items-center gap-3 border-b border-rule px-4 last:border-0 ${ios ? "min-h-[44px]" : "min-h-[56px]"}`}>
                  <span className="w-[92px] shrink-0 text-left" style={{ fontSize: ios ? 17 : 16 }}>Password</span>
                  <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-ink2" style={{ fontSize: ios ? 17 : 16 }} />
                </label>
                <label className={`flex items-center gap-3 px-4 ${ios ? "min-h-[44px]" : "min-h-[56px]"}`}>
                  <span className="w-[92px] shrink-0 text-left" style={{ fontSize: ios ? 17 : 16 }}>Birth date</span>
                  <input type="date" lang="en-GB" aria-label="Birth date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className="onboarding-date-input ml-auto w-[120px] flex-none bg-transparent text-right outline-none" style={{ fontSize: ios ? 17 : 16 }} />
                </label>
              </div>
              <p className="px-1 text-[13px] leading-[1.45] text-ink2">By continuing you agree to the <button type="button" className="text-accent">Terms of Service</button> and <button type="button" className="text-accent">Privacy Policy</button>.</p>
            </div>}
            {step === "handle" && <><div className="flex h-[54px] items-center rounded-[14px] border border-rule bg-surface px-4"><span className="text-ink2">@</span><input autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="username" className="h-full min-w-0 flex-1 bg-transparent pl-1 text-[15px] outline-none"/><span className="text-[12px] text-ink2">.paper</span></div><p className="px-1 text-left text-[12px] text-ink2">Use 3–24 letters, numbers, dots, underscores or hyphens.</p></>}
            {step === "verify" && <><input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" className={`${fieldClass} text-center font-mono text-[24px] tracking-[0.35em]`}/><button type="button" className="self-center py-2 text-[13px] text-accent">Send a new code</button></>}
            {step === "profile" && <><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className={fieldClass}/><button type="button" className={`${choiceClass} justify-center text-[13px] text-ink2`}><Icon name="image" size={19}/>Add a profile photo</button><button type="button" onClick={() => setStep("interests")} className="self-center py-1 text-[13px] text-accent">Set up later</button></>}
            {step === "interests" && <div className="flex flex-wrap justify-center gap-[7px]">
              {interests.map((item) => {
                const selected = selectedInterests.includes(item);
                return <button key={item} type="button" onClick={() => toggle(item, selectedInterests, setSelectedInterests)} className={`min-h-[38px] rounded-full border px-[14px] text-[14px] font-medium transition-colors ${selected ? "border-accent bg-accent text-white" : "border-rule bg-surface text-ink"}`}>{item}</button>;
              })}
            </div>}
            {step === "people" && suggestedPeople.map((item) => <button key={item} type="button" onClick={() => toggle(item, selectedPeople, setSelectedPeople)} className={`${choiceClass} min-h-[58px] ${selectedPeople.includes(item) ? "border-accent" : ""}`}><span className="grid h-9 w-9 place-items-center rounded-full bg-chip font-serif font-semibold">{item.split(" ").map((part) => part[0]).join("")}</span><span className="flex-1 text-[14px] font-semibold">{item}</span><span className="text-[12px] font-semibold text-accent">{selectedPeople.includes(item) ? "Following" : "Follow"}</span></button>)}
            {step === "topics" && suggestedFeeds.map((item) => <button key={item} type="button" onClick={() => toggle(item, selectedFeeds, setSelectedFeeds)} className={`${choiceClass} min-h-[58px] ${selectedFeeds.includes(item) ? "border-accent" : ""}`}><Icon name="squares-four" size={19} className="text-accent"/><span className="flex-1 text-[14px] font-semibold">{item}</span><span className="text-[12px] font-semibold text-accent">{selectedFeeds.includes(item) ? "Following" : "Follow"}</span></button>)}
            {step === "notify" && <div className="overflow-hidden bg-surface" style={{ borderRadius: ios ? 12 : 16 }}>
              {([
                ["replies", "Replies and mentions"],
                ["followers", "New followers"],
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
            </div>}
            {step === "done" && <div className="mt-[22px] overflow-hidden rounded-[14px] border border-rule bg-surface">
              {(connectedAccounts.length ? connectedAccounts : [{ network, handle }]).map((account) => {
                const local = account.handle.replace(/^@/, "").split(/[.@]/)[0];
                const accountName = account.network === "fedi" && local === "mara" ? "Mara Okonjo" : local.charAt(0).toUpperCase() + local.slice(1);
                const networkLabel = account.network === "paper" ? "Paper" : account.network === "atmo" ? "ATmosphere" : "Fediverse";
                return <div key={`${account.network}:${account.handle}`} className="flex min-h-[62px] items-center gap-3 border-b border-rule px-4 py-[10px] last:border-0">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-[13px] font-semibold text-white ${account.network === "paper" ? "bg-accent font-serif" : account.network === "atmo" ? "bg-[#0a7aff]" : "bg-[#2f6f8f]"}`}>{accountName.split(" ").map((part) => part[0]).join("")}</span>
                  <span className="min-w-0 flex-1 text-left"><span className="block text-[15px] font-semibold">{accountName}</span><span className="block truncate text-[13px] text-ink2">{account.handle.startsWith("@") ? account.handle : `@${account.handle}`}</span></span>
                  <span className="shrink-0 font-mono text-[11px] uppercase tracking-[0.04em] text-ink2">{networkLabel}</span>
                </div>;
              })}
            </div>}
          </div>
        </section>
        <footer className={`mx-auto flex w-full max-w-[560px] shrink-0 ${ios ? "flex-col items-center gap-0 px-6 pb-2 pt-1" : step === "home" ? "items-center justify-center px-6 pb-1 pt-1" : "flex-row-reverse items-center justify-between gap-2 px-6 pb-1 pt-1"}`}>
          {step === "home" && <button type="button" onClick={startCreate} className={`text-accent ${ios ? "min-h-[40px] px-4 text-[17px]" : "h-10 rounded-full px-3 text-[14px] font-medium"}`}>New to Paper? Create an account</button>}
          {step !== "home" && <button type="button" onClick={next} disabled={!canContinue()} className={`h-10 rounded-full bg-accent text-white disabled:opacity-45 ${ios ? "min-w-[160px] px-8 text-[17px] font-semibold" : "px-6 text-[14px] font-medium"}`}>{primaryLabel}</button>}
          {step === "rules" && <button type="button" className={`text-accent ${ios ? "min-h-[40px] px-4 text-[17px]" : "h-10 rounded-full px-3 text-[14px] font-medium"}`}>Privacy policy</button>}
          {step === "password" && <button type="button" className={`text-accent ${ios ? "min-h-[40px] px-4 text-[17px]" : "h-10 rounded-full px-3 text-[14px] font-medium"}`}>Forgot password?</button>}
          {step === "id" && network === "paper" && <button type="button" onClick={startCreate} className={`text-accent ${ios ? "min-h-[40px] px-4 text-[17px]" : "h-10 rounded-full px-3 text-[14px] font-medium"}`}>Create a Paper account</button>}
          {["interests", "people", "topics"].includes(step) && <button type="button" onClick={next} className={`min-h-10 text-accent ${ios ? "px-4 text-[17px]" : "rounded-full px-3 text-[14px] font-medium"}`}>Skip</button>}
          {step === "notify" && <button type="button" onClick={() => setStep("done")} className={`min-h-10 text-accent ${ios ? "px-4 text-[17px]" : "rounded-full px-3 text-[14px] font-medium"}`}>Not now</button>}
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
              <button type="button" onClick={() => { addConnectedAccount("fedi", handle); setAddingAccount(false); setOauthPrompt(null); setStep("accounts"); }} className="h-[46px] rounded-[8px] bg-[#6364ff] text-[16px] font-semibold text-white">Authorize</button>
              <button type="button" onClick={() => setOauthPrompt(null)} className="h-[46px] rounded-[8px] text-[16px] font-semibold text-[#6364ff]">Deny</button>
            </div>
          </div>
        </section>}
      </div>}
      {notificationPrompt && <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/45 px-6" onClick={() => setNotificationPrompt(false)}>
        {ios ? <section role="dialog" aria-modal="true" aria-labelledby="notification-prompt-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-[270px] overflow-hidden rounded-[14px] bg-surface text-center text-ink shadow-2xl">
          <div className="flex flex-col gap-1 px-4 pb-4 pt-[19px]"><h2 id="notification-prompt-title" className="text-[17px] font-semibold leading-[1.3]">“Paper” Would Like to Send You Notifications</h2><p className="text-[13px] leading-[1.4]">Notifications may include alerts, sounds and icon badges. You can change this in Settings.</p></div>
          <div className="flex border-t border-rule"><button type="button" onClick={() => { setNotificationPrompt(false); setStep("done"); }} className="h-11 flex-1 border-r border-rule text-[17px] text-accent">Don’t Allow</button><button type="button" onClick={() => { setNotificationPrompt(false); setStep("done"); }} className="h-11 flex-1 text-[17px] font-semibold text-accent">Allow</button></div>
        </section> : <section role="dialog" aria-modal="true" aria-labelledby="notification-prompt-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-[360px] rounded-[28px] bg-surface px-6 py-6 text-center text-ink shadow-2xl">
          <Icon name="bell" size={24} className="mx-auto text-accent"/><h2 id="notification-prompt-title" className="mt-4 text-[22px] leading-[1.3]">Allow Paper to send you notifications?</h2>
          <div className="mt-5 flex flex-col gap-2"><button type="button" onClick={() => { setNotificationPrompt(false); setStep("done"); }} className="h-11 rounded-full bg-accent text-[14px] font-medium text-white">Allow</button><button type="button" onClick={() => { setNotificationPrompt(false); setStep("done"); }} className="h-11 rounded-full bg-chip text-[14px] font-medium text-ink">Don’t allow</button></div>
        </section>}
      </div>}
      {hostPickerOpen && <div className="fixed inset-0 z-[10001] flex items-end bg-black/45" onClick={() => setHostPickerOpen(false)}>
        <section role="dialog" aria-modal="true" aria-labelledby="host-picker-title" onClick={(event) => event.stopPropagation()} className={`w-full bg-surface px-[18px] pb-[max(34px,env(safe-area-inset-bottom))] pt-[10px] text-ink ${ios ? "rounded-t-[14px]" : "rounded-t-[28px]"}`}>
          <span className="mx-auto mb-[14px] block h-[5px] w-9 rounded-full bg-rule" />
          <div className="mb-[14px] text-center"><h2 id="host-picker-title" className="font-serif text-[22px] font-semibold">Choose a host</h2><p className="mt-1 text-[13px] text-ink2">Your handle and posts live here. You can move later.</p></div>
          <div className="overflow-hidden rounded-[14px] border border-rule bg-surface">
            {[
              ["papersns.social", "paper", "ATmosphere and fediverse. Run by Paper."],
              ["bsky.social", "bsky", "ATmosphere. Run by Bluesky."],
              ["blacksky.app", "blacksky", "ATmosphere. Community-run."],
            ].map(([domain, kind, note]) => <button key={domain} type="button" onClick={() => { setHost(domain); setHostPickerOpen(false); }} className="flex min-h-[62px] w-full items-center gap-3 border-b border-rule px-4 py-[11px] text-left last:border-0">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-white ${kind === "paper" ? "bg-accent font-serif text-[21px] font-semibold" : kind === "bsky" ? "bg-[#0a7aff]" : "bg-[#16150f] text-[18px] font-semibold"}`}>{kind === "paper" ? "P" : kind === "blacksky" ? "B" : <img src="/brand/bluesky-white.svg" alt="" className="h-5 w-5 object-contain"/>}</span>
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{domain}</span><span className="block text-[13px] text-ink2">{note}</span></span>
              {host === domain && <Icon name="check" size={20} className="text-accent"/>}
            </button>)}
          </div>
        </section>
      </div>}
    </main>
  );
}
