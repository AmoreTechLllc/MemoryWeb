import { t } from "@lingui/core/macro";
import { useEffect, useSyncExternalStore } from "react";
import { apiRequest, MemoryApiRequestError } from "./client";
import { markFeedsStale } from "./feed";
import { safeApprovalUrl } from "./memoryApp";
import { readApiSession, subscribeToSession } from "./session";

/**
 * The account's content label settings, kept on its Pod and read and changed through the Memory API
 * (GET and PATCH /at/moderation/labels): the labelers it subscribes to (Bluesky's and Blacksky's unless it changed
 * them), Off / Warn / Hide per label, Bluesky style, and the Mastodon-style settings for media marked sensitive and
 * content warnings. Adult content is the owner's to turn on, on the Pod's own website (settingsUrl), never here.
 *
 * One copy per signed-in session, shared by every screen that shows posts or settings; another account never sees
 * it. Labeler definitions (GET /at/moderation/labelers) give each label's name, description and severity.
 */

export type LabelVisibility = "ignore" | "warn" | "hide";
export type SensitiveMediaSetting = "hide" | "warn" | "off";

export type PodLabeler = { did: string; name: string | null; enabled: boolean; builtin: boolean };
export type LabelPreference = { labeler: string | null; label: string; visibility: LabelVisibility };
export type GlobalLabelSetting = { label: string; adultOnly: boolean; defaultVisibility: LabelVisibility; visibility: LabelVisibility | null; effective: LabelVisibility };

export type ContentLabelSettings = {
  labelers: PodLabeler[];
  labels: LabelPreference[];
  globalLabels: GlobalLabelSetting[];
  adultContentEnabled: boolean;
  /** Whether the owner told the Pod they are 18 or over, which adult content needs; never the birth date. Left out by an older Pod. */
  adultAge?: "over" | "under" | "unknown";
  sensitiveMedia: SensitiveMediaSetting;
  expandContentWarnings: boolean;
  /** The Pod's own page where the owner turns adult content on, or null when the Pod didn't give one. */
  settingsUrl: string | null;
};

export type LabelSettingsChange = {
  labels?: { labeler: string | null; label: string; visibility: LabelVisibility | null }[];
  sensitiveMedia?: SensitiveMediaSetting;
  expandContentWarnings?: boolean;
  labelers?: { add?: string[]; remove?: string[] };
};

export const CHANGE_EVENT = "paper-content-labels-change";
export const MAX_LABELERS = 20;

const VISIBILITIES = new Set(["ignore", "warn", "hide"]);
const SENSITIVE = new Set(["hide", "warn", "off"]);
const DID = /^did:[a-z]+:[a-zA-Z0-9._:%-]*[a-zA-Z0-9._-]$/;

export function isLabelerDid(value: string) {
  return value.length <= 2048 && DID.test(value);
}

type Raw = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const objects = (value: unknown): Raw[] => (Array.isArray(value) ? value.filter((item): item is Raw => !!item && typeof item === "object") : []);
const visibilityOf = (value: unknown): LabelVisibility | null => (typeof value === "string" && VISIBILITIES.has(value) ? (value as LabelVisibility) : null);

/** Bluesky's global labels and their defaults (the Pod's GLOBAL_LABEL_DEFINITIONS), for before the Pod answers. */
export const GLOBAL_LABEL_DEFAULTS: GlobalLabelSetting[] = [
  { label: "porn", adultOnly: true, defaultVisibility: "hide", visibility: null, effective: "hide" },
  { label: "sexual", adultOnly: true, defaultVisibility: "warn", visibility: null, effective: "hide" },
  { label: "graphic-media", adultOnly: true, defaultVisibility: "warn", visibility: null, effective: "hide" },
  { label: "nudity", adultOnly: false, defaultVisibility: "ignore", visibility: null, effective: "ignore" },
];

export function settingsOf(input: unknown): ContentLabelSettings | null {
  const root = input && typeof input === "object" ? (input as Raw) : null;
  const data = root && root.data && typeof root.data === "object" ? (root.data as Raw) : root;
  if (!data || (!Array.isArray(data.labels) && !Array.isArray(data.labelers))) return null;
  const labelers: PodLabeler[] = [];
  for (const entry of objects(data.labelers)) {
    const did = text(entry.did);
    if (!isLabelerDid(did) || labelers.some((item) => item.did === did)) continue;
    // The Pod writes "ATProto labeler did:plc:..." when nobody gave a name: the labeler's own profile says it better.
    const name = text(entry.name);
    labelers.push({ did, name: name && !name.includes(did) ? name : null, enabled: entry.enabled !== false, builtin: entry.default === true });
  }
  const labels: LabelPreference[] = [];
  for (const entry of objects(data.labels)) {
    const label = text(entry.label);
    const visibility = visibilityOf(entry.visibility);
    if (!label || !visibility) continue;
    const labeler = text(entry.labeler);
    labels.push({ labeler: labeler && isLabelerDid(labeler) ? labeler : null, label, visibility });
  }
  const globalLabels: GlobalLabelSetting[] = [];
  for (const entry of objects(data.globalLabels)) {
    const label = text(entry.label);
    const defaultVisibility = visibilityOf(entry.defaultVisibility);
    const effective = visibilityOf(entry.effective);
    if (!label || !defaultVisibility || !effective) continue;
    globalLabels.push({ label, adultOnly: entry.adultOnly === true, defaultVisibility, visibility: visibilityOf(entry.visibility), effective });
  }
  return {
    labelers,
    labels,
    globalLabels: globalLabels.length > 0 ? globalLabels : GLOBAL_LABEL_DEFAULTS,
    // Only an explicit true: adult content stays off otherwise.
    adultContentEnabled: data.adultContentEnabled === true,
    ...(data.adultAge === "over" || data.adultAge === "under" || data.adultAge === "unknown" ? { adultAge: data.adultAge } : {}),
    sensitiveMedia: typeof data.sensitiveMedia === "string" && SENSITIVE.has(data.sensitiveMedia) ? (data.sensitiveMedia as SensitiveMediaSetting) : "warn",
    expandContentWarnings: data.expandContentWarnings === true,
    settingsUrl: safeApprovalUrl(root?.settingsUrl ?? data.settingsUrl),
  };
}

/** What a label does for this account: the Pod's rule (effectiveLabelVisibility) for what Paper shows on screen. */
export function labelSetting(settings: ContentLabelSettings, label: string, labeler: string | null, definition?: { adultOnly?: boolean; defaultSetting?: LabelVisibility } | null): { value: LabelVisibility; locked: boolean } {
  const global = settings.globalLabels.find((item) => item.label === label);
  const adultOnly = definition?.adultOnly ?? global?.adultOnly ?? false;
  if (adultOnly && !settings.adultContentEnabled) return { value: "hide", locked: true };
  const own = labeler ? settings.labels.find((item) => item.labeler === labeler && item.label === label) : undefined;
  if (own) return { value: own.visibility, locked: false };
  const every = settings.labels.find((item) => item.labeler === null && item.label === label);
  if (every) return { value: every.visibility, locked: false };
  return { value: definition?.defaultSetting ?? global?.defaultVisibility ?? "ignore", locked: false };
}

/**
 * The change for picking a label setting. Dropping the account's own setting (null) only when what it would fall
 * back to (the account-wide setting for a labeler's label, else the label's default) is the value picked; any
 * other pick is saved as it is, so the saved setting is always the one chosen.
 */
export function labelChange(settings: ContentLabelSettings, labeler: string | null, label: string, next: LabelVisibility, definition?: { adultOnly?: boolean; defaultSetting?: LabelVisibility } | null): LabelSettingsChange {
  const own = settings.labels.some((item) => item.labeler === labeler && item.label === label);
  const without = { ...settings, labels: settings.labels.filter((item) => !(item.labeler === labeler && item.label === label)) };
  const inherited = labelSetting(without, label, labeler, definition).value;
  return { labels: [{ labeler, label, visibility: own && inherited === next ? null : next }] };
}

/** The settings with a change applied, as the Pod will have them: shown at once while the change is sent. */
function applied(settings: ContentLabelSettings, change: LabelSettingsChange): ContentLabelSettings {
  let labels = settings.labels;
  for (const item of change.labels ?? []) {
    labels = labels.filter((pref) => !(pref.labeler === item.labeler && pref.label === item.label));
    if (item.visibility) labels = [...labels, { labeler: item.labeler, label: item.label, visibility: item.visibility }];
  }
  const removed = new Set(change.labelers?.remove ?? []);
  const labelers = [
    ...settings.labelers.filter((item) => !removed.has(item.did)),
    ...(change.labelers?.add ?? []).filter((did) => !settings.labelers.some((item) => item.did === did)).map((did) => ({ did, name: null, enabled: true, builtin: false })),
  ];
  const next = {
    ...settings,
    labels,
    labelers,
    ...(change.sensitiveMedia ? { sensitiveMedia: change.sensitiveMedia } : {}),
    ...(change.expandContentWarnings !== undefined ? { expandContentWarnings: change.expandContentWarnings } : {}),
  };
  return {
    ...next,
    globalLabels: next.globalLabels.map((item) => {
      const visibility = labels.find((pref) => pref.labeler === null && pref.label === item.label)?.visibility ?? null;
      return { ...item, visibility, effective: item.adultOnly && !next.adultContentEnabled ? "hide" : visibility ?? item.defaultVisibility };
    }),
  };
}

// ---- The shared copy -------------------------------------------------------------------------------------------

type Status = "idle" | "loading" | "ready" | "error";
type Snapshot = {
  /** The session the copy belongs to; nothing of it is shown to another. */
  session: string | null;
  settings: ContentLabelSettings | null;
  status: Status;
  error: string | null;
  /** Memory hasn't been allowed the account's moderation settings on the Pod: the Pod page to approve it. */
  accessNeeded: { url: string | null } | null;
  saving: boolean;
};

const EMPTY: Snapshot = { session: null, settings: null, status: "idle", error: null, accessNeeded: null, saving: false };
let snapshot: Snapshot = EMPTY;
const listeners = new Set<() => void>();
const REFRESH_AFTER_MS = 2 * 60_000;
const RETRY_AFTER_MS = 30_000;
let readAt = 0;
let failedAt = 0;
let reading: { session: string; sequence: number } | null = null;
let sequence = 0;
let changes: Promise<unknown> = Promise.resolve();

const token = () => readApiSession()?.token ?? null;

function publish(next: Snapshot) {
  snapshot = next;
  for (const listener of listeners) listener();
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
}

function own(): Snapshot {
  const session = token();
  return snapshot.session === session ? snapshot : { ...EMPTY, session };
}

function failureOf(error: unknown): Pick<Snapshot, "error" | "accessNeeded"> {
  if (error instanceof MemoryApiRequestError && error.code === "MODERATION_ACCESS_REQUIRED") {
    const details = error.details as unknown as Raw | undefined;
    return { error: null, accessNeeded: { url: safeApprovalUrl(details?.settingsUrl) } };
  }
  return { error: error instanceof Error && error.message ? error.message : t`Your Pod didn't answer.`, accessNeeded: null };
}

/** Reads the settings from the Pod; the answer is kept only if it is the newest read for the same session. */
export function reloadLabelSettings(options: { keepError?: boolean } = {}): Promise<boolean> {
  const session = token();
  if (!session) return Promise.resolve(false);
  const mine = ++sequence;
  reading = { session, sequence: mine };
  const current = own();
  if (current.status === "idle" || current.status === "error") publish({ ...current, status: current.settings ? "ready" : "loading" });
  return apiRequest<unknown>("at/moderation/labels").then(
    (answer) => {
      if (reading?.sequence === mine) reading = null;
      if (token() !== session || mine !== sequence) return false;
      const settings = settingsOf(answer);
      if (!settings) {
        failedAt = Date.now();
        publish({ ...own(), status: "error", error: t`Your Pod's answer couldn't be read.` });
        return false;
      }
      readAt = Date.now();
      failedAt = 0;
      const before = own();
      // After a refused change the read shows what the Pod has, and the refusal stays on screen.
      publish({ ...before, session, settings, status: "ready", error: options.keepError ? before.error : null, accessNeeded: options.keepError ? before.accessNeeded : null });
      return true;
    },
    (error: unknown) => {
      if (reading?.sequence === mine) reading = null;
      if (token() !== session || mine !== sequence) return false;
      failedAt = Date.now();
      publish({ ...own(), status: "error", ...failureOf(error) });
      return false;
    },
  );
}

/** Starts a read when this session has no copy, or an old one; never more often than a failed read allows. */
export function ensureLabelSettings() {
  const session = token();
  if (!session || (reading && reading.session === session)) return;
  const current = own();
  if (failedAt && Date.now() - failedAt < RETRY_AFTER_MS) return;
  if (current.settings && Date.now() - readAt < REFRESH_AFTER_MS) return;
  if (current.saving) return;
  void reloadLabelSettings();
}

/** A change went through whose decisions loaded feeds and threads don't show yet. */
let decisionsStale = false;

/** Once the last queued change has answered, loaded feeds and threads read again, so posts follow the new settings. */
function refreshDecisionsWhenDone(run: Promise<boolean>) {
  if (changes !== run || !decisionsStale) return;
  decisionsStale = false;
  markFeedsStale();
}

/**
 * Sends one change to the Pod (changes go one after another) and shows it at once; the Pod's answer replaces it.
 * False when it didn't go through: the screen then shows what the Pod has. After the last change in a row goes
 * through, loaded feeds and threads are read again, since Memory's decisions for their posts came from the old ones.
 */
export function changeLabelSettings(change: LabelSettingsChange): Promise<boolean> {
  const session = token();
  const start = own();
  if (!session || !start.settings) return Promise.resolve(false);
  // Any read in flight predates this change.
  sequence += 1;
  reading = null;
  publish({ ...start, settings: applied(start.settings, change), saving: true, error: null });
  const run: Promise<boolean> = changes.catch(() => undefined).then(async () => {
    if (token() !== session) return false;
    try {
      const answer = settingsOf(await apiRequest<unknown>("at/moderation/labels", { method: "PATCH", body: JSON.stringify(change) }));
      if (token() !== session) return false;
      readAt = Date.now();
      sequence += 1;
      publish({ ...own(), ...(answer ? { settings: answer } : {}), status: "ready", saving: false, error: null, accessNeeded: null });
      if (!answer) void reloadLabelSettings();
      decisionsStale = true;
      refreshDecisionsWhenDone(run);
      return true;
    } catch (error) {
      if (token() !== session) return false;
      const failure = failureOf(error);
      publish({ ...own(), saving: false, ...failure, error: failure.accessNeeded ? null : t`Your Pod didn't take the change. ${failure.error ?? ""}`.trim() });
      // What the Pod has now.
      void reloadLabelSettings({ keepError: true });
      // An earlier change in the row may have gone through.
      refreshDecisionsWhenDone(run);
      return false;
    }
  });
  changes = run;
  return run;
}

/** Another screen (onboarding) changed the settings on the Pod: read them again. */
export function invalidateLabelSettings() {
  readAt = 0;
  failedAt = 0;
  void reloadLabelSettings();
}

if (typeof window !== "undefined") {
  subscribeToSession(() => {
    sequence += 1;
    reading = null;
    readAt = 0;
    failedAt = 0;
    publish({ ...EMPTY, session: token() });
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// A stable snapshot per (session, state): useSyncExternalStore compares by reference.
let lastRead: { session: string | null; from: Snapshot; value: Snapshot } | null = null;
function read(): Snapshot {
  const session = token();
  if (lastRead && lastRead.session === session && lastRead.from === snapshot) return lastRead.value;
  const value = snapshot.session === session ? snapshot : { ...EMPTY, session };
  lastRead = { session, from: snapshot, value };
  return value;
}

/** The signed-in account's label settings (null while signed out or before the Pod answers). */
export function useContentLabelSettings() {
  const state = useSyncExternalStore(subscribe, read, read);
  const signedIn = state.session !== null;
  useEffect(() => {
    if (signedIn) ensureLabelSettings();
  }, [signedIn, state.session]);
  return {
    ...state,
    signedIn,
    change: changeLabelSettings,
    reload: () => reloadLabelSettings(),
  };
}

// ---- Labeler definitions -------------------------------------------------------------------------------------

export type LabelDefinition = {
  identifier: string;
  severity: "alert" | "inform" | "none";
  blurs: "content" | "media" | "none";
  defaultSetting: LabelVisibility;
  adultOnly: boolean;
  name: string | null;
  description: string | null;
};

export type LabelerDefinitions = {
  did: string;
  /** ok, or why the labeler couldn't be read (unavailable, backoff, timeout). */
  status: string;
  definitions: LabelDefinition[];
  /** What the labeler's own account says about it, where Bluesky gives it. */
  profile: { name: string | null; handle: string | null; avatar: string | null; description: string | null } | null;
};

/** What a label does once it isn't off or hidden: covers or warns, shows its badge only, or nothing at all. */
export function labelWarns(definition?: Pick<LabelDefinition, "severity" | "blurs"> | null): "warn" | "badge" | "nothing" {
  if (!definition || definition.blurs !== "none" || definition.severity === "alert") return "warn";
  return definition.severity === "inform" ? "badge" : "nothing";
}

/** A value a labeler names without defining it: one of Bluesky's global labels keeps its own rules, adult ones included. */
function undeclared(identifier: string): LabelDefinition {
  const global = GLOBAL_LABEL_DEFAULTS.find((item) => item.label === identifier);
  return {
    identifier,
    severity: global ? "none" : "inform",
    blurs: global ? "media" : "none",
    defaultSetting: global?.defaultVisibility ?? "warn",
    adultOnly: global?.adultOnly ?? false,
    name: null,
    description: null,
  };
}

function profileOf(raw: unknown): LabelerDefinitions["profile"] {
  if (!raw || typeof raw !== "object") return null;
  const { name, handle, avatar, description } = raw as Raw;
  return { name: text(name) || null, handle: text(handle) || null, avatar: text(avatar).startsWith("https://") ? text(avatar) : null, description: text(description) || null };
}

function definitionOf(raw: Raw): LabelDefinition | null {
  const identifier = text(raw.identifier);
  if (!/^[a-z!][a-z0-9-]{0,127}$/.test(identifier)) return null;
  const severity = raw.severity === "alert" || raw.severity === "inform" || raw.severity === "none" ? raw.severity : "inform";
  const blurs = raw.blurs === "content" || raw.blurs === "media" || raw.blurs === "none" ? raw.blurs : "none";
  const locales = objects(raw.locales);
  const english = locales.find((locale) => text(locale.lang).toLowerCase().startsWith("en")) ?? locales[0];
  return {
    identifier,
    severity,
    blurs,
    defaultSetting: visibilityOf(raw.defaultSetting) ?? "warn",
    adultOnly: raw.adultOnly === true,
    name: text(english?.name).slice(0, 80) || null,
    description: text(english?.description).slice(0, 600) || null,
  };
}

export function labelerDefinitionsOf(answer: unknown): LabelerDefinitions[] {
  const root = answer && typeof answer === "object" ? (answer as Raw) : null;
  return objects(root?.labelers).flatMap((entry) => {
    const did = text(entry.did);
    if (!isLabelerDid(did)) return [];
    const definitions = objects(entry.definitions).map(definitionOf).filter((item): item is LabelDefinition => item !== null);
    // A labeler that declares values without definitions still lists them, with Bluesky's defaults.
    const values = Array.isArray(entry.labelValues) ? entry.labelValues.map(text).filter((value) => value && !definitions.some((def) => def.identifier === value)) : [];
    return [{
      did,
      status: text(entry.status) || "ok",
      definitions: [...definitions, ...values.map(undeclared)],
      profile: profileOf(entry.profile),
    }];
  });
}

type DefinitionsEntry = { session: string; at: number; status: "loading" | "ready" | "error"; byDid: Map<string, LabelerDefinitions> };
const definitionsCache = new Map<string, DefinitionsEntry>();
const definitionListeners = new Set<() => void>();
const DEFINITIONS_FRESH_MS = 10 * 60_000;

function definitionsKey(dids: readonly string[]) {
  return [...new Set(dids)].sort().join(",");
}

/** What other lists already told of these, so a list that gains or loses one keeps its names while it is read. */
function alreadyRead(dids: readonly string[], session: string) {
  const known = new Map<string, LabelerDefinitions>();
  for (const entry of definitionsCache.values()) {
    if (entry.session !== session) continue;
    for (const did of dids) {
      const found = entry.byDid.get(did);
      if (found) known.set(did, found);
    }
  }
  return known;
}

function loadDefinitions(dids: readonly string[]) {
  const session = token();
  const key = definitionsKey(dids);
  if (!session || !key) return;
  const cached = definitionsCache.get(key);
  if (cached && cached.session === session && (cached.status === "loading" || Date.now() - cached.at < (cached.status === "error" ? RETRY_AFTER_MS : DEFINITIONS_FRESH_MS))) return;
  definitionsCache.set(key, { session, at: Date.now(), status: "loading", byDid: cached?.session === session ? cached.byDid : alreadyRead(dids, session) });
  const notify = () => { for (const listener of definitionListeners) listener(); };
  notify();
  void apiRequest<unknown>(`at/moderation/labelers?${new URLSearchParams({ dids: key })}`).then(
    (answer) => {
      if (token() !== session) return;
      definitionsCache.set(key, { session, at: Date.now(), status: "ready", byDid: new Map(labelerDefinitionsOf(answer).map((item) => [item.did, item])) });
      notify();
    },
    () => {
      if (token() !== session) return;
      const before = definitionsCache.get(key);
      definitionsCache.set(key, { session, at: Date.now(), status: "error", byDid: before?.byDid ?? new Map() });
      notify();
    },
  );
}

const NO_DEFINITIONS: DefinitionsEntry = { session: "", at: 0, status: "loading", byDid: new Map() };

/** The definitions of these labelers (names, descriptions, severity), read once per ten minutes. */
export function useLabelerDefinitions(dids: readonly string[]) {
  const key = definitionsKey(dids.filter(isLabelerDid));
  const entry = useSyncExternalStore(
    (listener) => {
      definitionListeners.add(listener);
      return () => definitionListeners.delete(listener);
    },
    () => {
      const cached = definitionsCache.get(key);
      return cached && cached.session === token() ? cached : NO_DEFINITIONS;
    },
  );
  useEffect(() => {
    if (key) loadDefinitions(key.split(","));
  }, [key]);
  return { byDid: entry.byDid, status: key ? entry.status : ("ready" as const) };
}

// ---- Names and descriptions --------------------------------------------------------------------------------

/** Bluesky's global and system labels, in Paper's words (the design's where it has them). */
export const BUILT_IN_LABELS: Record<string, { name: string; description: string }> = {
  porn: { name: t`Adult content`, description: t`Explicit sexual images.` },
  sexual: { name: t`Sexually suggestive`, description: t`Does not include nudity.` },
  nudity: { name: t`Non-sexual nudity`, description: t`For example, artistic nudes.` },
  "graphic-media": { name: t`Graphic media`, description: t`Violent or bloody imagery.` },
  "!hide": { name: t`Hidden by moderators`, description: t`The moderators of this labeler hid this content.` },
  "!warn": { name: t`Content warning`, description: t`The moderators of this labeler put a general warning on this content.` },
};

function titleCase(value: string) {
  const words = value.replace(/^!/, "").split("-").filter(Boolean).join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function labelName(label: string, definition?: LabelDefinition | null, given?: string | null) {
  return definition?.name || given || BUILT_IN_LABELS[label]?.name || titleCase(label);
}

export function labelDescription(label: string, definition?: LabelDefinition | null) {
  return definition?.description || BUILT_IN_LABELS[label]?.description || "";
}

export function labelerDisplayName(did: string, settings?: ContentLabelSettings | null, given?: string | null) {
  return given || settings?.labelers.find((item) => item.did === did)?.name || shortDid(did);
}

export function shortDid(did: string) {
  return did.length > 26 ? `${did.slice(0, 24)}…` : did;
}

/** What someone typed to name a labeler: its DID, its handle or a link to its Bluesky profile. Null when it's none of them. */
export function labelerTyped(written: string): { did: string } | { handle: string } | null {
  const name = written.trim().replace(/^https?:\/\/(?:www\.)?bsky\.app\/profile\//i, "").replace(/[/?#].*$/, "").replace(/^@/, "");
  if (isLabelerDid(name)) return { did: name };
  return /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/i.test(name) ? { handle: name.toLowerCase() } : null;
}

/** The DID of the labeler with this handle, or why there is none to subscribe to. */
export async function labelerByHandle(handle: string): Promise<{ did: string } | "nobody" | "no-labeler" | "failed"> {
  const session = token();
  try {
    const answer = await apiRequest<{ did?: unknown }>(`at/moderation/labelers/find?${new URLSearchParams({ handle })}`);
    // Another account may have signed in meanwhile: this one's choice is not theirs.
    return token() === session && typeof answer?.did === "string" && isLabelerDid(answer.did) ? { did: answer.did } : "failed";
  } catch (error) {
    const code = error instanceof MemoryApiRequestError ? error.code : "";
    return code === "HANDLE_NOT_FOUND" ? "nobody" : code === "NOT_A_LABELER" ? "no-labeler" : "failed";
  }
}
