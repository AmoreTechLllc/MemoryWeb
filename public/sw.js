/*
 * Paper's service worker: shows the pushes the account's Pod sends (Web Push, encrypted for this device;
 * the browser decrypts them), keeps the Home Screen badge at the unread count, and opens Activity on a tap.
 * It caches nothing. When a new worker starts, it also replaces open pages from before Paper updated itself.
 *
 * The account's keyword filters are private (the Pod can't read them), so the Pod sends every push and this
 * worker checks someone's words against the filters kept on this device (IndexedDB "paper-e2ee", store "filters",
 * sealed with this device's own key; see src/lib/e2ee/filterVault.ts). A push a filter covers shows only
 * "New activity", quietly: a browser must show something for every push, so it can't be left out altogether.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim().then(replaceOldPages)));

// ---- Pages of an old version ----

/**
 * A Home Screen app could go on starting from a page the phone stored before the server said to check for a newer
 * one, so no fix reached it. Such a page still fetches this worker. Pages since then update themselves
 * (src/lib/appUpdate.ts) and say so when asked; one that doesn't answer is opened again from the server.
 */
async function replaceOldPages() {
  const pages = await self.clients.matchAll({ type: "window" });
  const old = (await Promise.all(pages.map(async (page) => ((await updatesItself(page)) ? null : page)))).filter(Boolean);
  if (old.length === 0) return;
  // Stored in place of the old one, for the next start. Offline, the old page stays.
  const fresh = await fetch("/", { cache: "reload" }).catch(() => null);
  if (!fresh || !fresh.ok) return;
  await fresh.text();
  await Promise.all(old.map(async (page) => {
    const url = new URL(page.url);
    // Signing in passes through its own addresses, whose codes work once.
    if (url.pathname !== "/" || url.search) return;
    await page.navigate(`/?fresh=${Date.now()}`).catch(() => undefined);
  }));
}

function updatesItself(page) {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(false), 4000);
    channel.port1.onmessage = () => {
      clearTimeout(timer);
      resolve(true);
    };
    page.postMessage({ type: "paper-updates-itself?" }, [channel.port2]);
  });
}

const text = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");

// ---- The device's keyword filters ----

// The same database, version and stores as src/lib/e2ee/store.ts, so whichever opens it first makes them.
const DB_NAME = "paper-e2ee";
const DB_VERSION = 2;

function openFilterDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("devices")) request.result.createObjectStore("devices", { keyPath: "actor" });
      if (!request.result.objectStoreNames.contains("filters")) request.result.createObjectStore("filters", { keyPath: "actor" });
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
}

function fromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// version(1) || nonce(12) || AES-GCM, with the account named as associated data (keys.ts `seal`).
async function openSealed(key, sealed, aad) {
  const bytes = fromBase64(sealed);
  if (bytes.length < 29 || bytes[0] !== 1) throw new Error("unknown seal");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.subarray(1, 13), additionalData: new TextEncoder().encode(aad) },
    key,
    bytes.subarray(13),
  );
  return JSON.parse(new TextDecoder().decode(plain));
}

/** Every signed-in account's push rules on this device (one account, nearly always). */
async function pushRules() {
  const db = await openFilterDb();
  try {
    const records = await new Promise((resolve, reject) => {
      const request = db.transaction("filters", "readonly").objectStore("filters").getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
    const rules = [];
    for (const record of records) {
      if (!record || !record.sealed || !record.key) continue;
      try {
        const value = await openSealed(record.key, record.sealed, `keyword-filters\n${record.actor}`);
        if (Array.isArray(value && value.rules)) rules.push(...value.rules);
      } catch {
        // A copy this worker can't open is skipped.
      }
    }
    return rules;
  } finally {
    db.close();
  }
}

const normalize = (value) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();
const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The same comparison as src/lib/keywordTerms.ts: case and accents ignored, whole words when the filter asks.
function matches(source, term, whole) {
  const t = normalize(term).trim();
  if (!t) return false;
  if (!whole) return source.includes(t);
  return new RegExp(`(^|[^\\p{L}\\p{N}_])${escape(t)}($|[^\\p{L}\\p{N}_])`, "u").test(source);
}

function covered(rules, words, context) {
  const now = Date.now();
  const all = normalize(words);
  const tags = normalize((words.match(/#[\p{L}\p{N}_]+/gu) || []).join(" "));
  return rules.some((rule) =>
    Array.isArray(rule.contexts) && rule.contexts.includes(context) &&
    !(typeof rule.endsAt === "number" && now >= rule.endsAt) &&
    Array.isArray(rule.terms) && rule.terms.some((term) => typeof term === "string" && matches(rule.tagsOnly ? tags : all, term, rule.whole === true)));
}

// Pushes that carry someone's words: replies, mentions, quotes, new posts from the bell, and direct messages.
const WORDED = new Set(["reply", "mention", "quote", "post", "status", "direct"]);

async function filtered(message) {
  const kind = text(message.kind, 32);
  // Only their words: the title is the Pod's own ("@name replied to you").
  const words = text(message.body, 280).trim();
  if (!WORDED.has(kind) || !words) return false;
  try {
    // An open tab still on the older database version can hold the upgrade up: the push isn't kept waiting for it.
    const rules = await Promise.race([pushRules(), new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 2000))]);
    return covered(rules, words, kind === "direct" ? "Messages" : "Notifications");
  } catch {
    // The filters can't be read here: the push shows as the Pod sent it, as it did before filters were private.
    return false;
  }
}

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = {};
  }
  const unread = Number.isInteger(message.unread_count) && message.unread_count >= 0 ? message.unread_count : null;
  const shown = filtered(message).then((quiet) =>
    self.registration.showNotification(quiet ? "New activity" : text(message.title, 140) || "Paper", {
      body: quiet ? "" : text(message.body, 280),
      icon: "/favicon.svg",
      badge: "/favicon.svg",
      // Likes of one post replace each other on the lock screen, as they do in Activity.
      tag: text(message.group_key, 200) || undefined,
      renotify: !quiet && (message.kind === "reply" || message.kind === "mention" || message.kind === "quote" || message.kind === "direct"),
      silent: quiet,
      data: { kind: text(message.kind, 32), id: text(message.notification_id, 32) },
    }),
  );
  const badge = unread !== null && "setAppBadge" in self.navigator
    ? (unread > 0 ? self.navigator.setAppBadge(unread) : self.navigator.clearAppBadge()).catch(() => undefined)
    : Promise.resolve();
  event.waitUntil(Promise.all([shown, badge]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Paper opens a screen by name: an open window is told which, a new one reads it from the address.
  const open = event.notification.data?.kind === "direct" ? "messages" : "activity";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const client = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (client) {
        client.postMessage({ type: "paper-open", open });
        return client.focus();
      }
      return self.clients.openWindow(new URL(`/?open=${open}`, self.location.origin).href);
    }),
  );
});
