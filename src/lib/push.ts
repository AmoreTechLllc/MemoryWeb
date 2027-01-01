import { useSyncExternalStore } from "react";
import { f7ready } from "framework7-react";
import { apiRequest } from "./api/client";
import { readApiSession, subscribeToSession } from "./api/session";
import { writePushActor } from "./e2ee/store";
import { go } from "./nav";

/**
 * Push notifications on this device. The account's Pod sends them (Web Push, the one standard every browser's
 * push service takes, Apple's included); Memory passes this device's subscription on with the kinds the
 * account chose; public/sw.js shows them. Nothing about a push is kept here but whether it is on.
 */
export type PushState = "on" | "off" | "denied" | "unsupported" | "home-screen";
export type NotificationChoices = { replies: boolean; followers: boolean; requests: boolean; likes: boolean };

const WANTED_KEY = "paper-push";
/** The account push was turned on for: another account signing in here starts with push off. */
const ACCOUNT_KEY = "paper-push-account";
/** The account this browser's subscription was made for: another one never takes it over. */
const SUBSCRIBED_KEY = "paper-push-subscribed";
const CHANGE_EVENT = "paper:push-change";

function announce() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/**
 * Turning push on, off and refreshing it run one after another, so a refresh that started before the switch was
 * turned off can't subscribe this device again after it: each step checks what is wanted when its turn comes.
 */
let work: Promise<unknown> = Promise.resolve();
function inTurn<T>(step: () => Promise<T>): Promise<T> {
  const next = work.catch(() => undefined).then(step);
  work = next.catch(() => undefined);
  return next;
}

function standalone(): boolean {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** iPhone and iPad give web apps push only once they are on the Home Screen (iOS 16.4 and later). */
function appleMobile(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function pushState(): PushState {
  const capable = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!capable) return appleMobile() && !standalone() ? "home-screen" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && localStorage.getItem(WANTED_KEY) === "on" ? "on" : "off";
}

export function usePushState(): PushState {
  return useSyncExternalStore(
    (onChange) => {
      // A change in another tab arrives as a storage event (the custom event reaches this tab only).
      const onStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === WANTED_KEY || event.key === ACCOUNT_KEY) onChange();
      };
      window.addEventListener(CHANGE_EVENT, onChange);
      window.addEventListener("storage", onStorage);
      return () => {
        window.removeEventListener(CHANGE_EVENT, onChange);
        window.removeEventListener("storage", onStorage);
      };
    },
    pushState,
  );
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function sameKey(subscription: PushSubscription, key: Uint8Array): boolean {
  const current = subscription.options?.applicationServerKey;
  if (!current) return false;
  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((value, i) => value === key[i]);
}

async function worker(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return navigator.serviceWorker.ready;
}

/** Subscribes this browser (with the Pod's key) and tells Memory, which asks the Pod for the account's kinds. */
async function subscribeHere(): Promise<boolean> {
  // Only for the account that turned pushes on here, and only while it is signed in.
  const account = readApiSession()?.user.id;
  if (localStorage.getItem(WANTED_KEY) !== "on" || account === undefined || localStorage.getItem(ACCOUNT_KEY) !== String(account)) return false;
  const registration = await worker();
  const { data } = await apiRequest<{ data: { publicKey: string } }>("activity/push/key");
  const key = keyBytes(data.publicKey);
  let subscription = await registration.pushManager.getSubscription();
  const madeFor = localStorage.getItem(SUBSCRIBED_KEY);
  // A subscription made with another key (another Pod, or keys that changed) can't receive this Pod's pushes, and one
  // made for another account still receives that account's.
  if (subscription && (!sameKey(subscription, key) || (madeFor !== null && madeFor !== String(account)))) {
    await subscription.unsubscribe().catch(() => false);
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  localStorage.setItem(SUBSCRIBED_KEY, String(account));
  // The service worker checks pushes against this account's keyword filters only.
  await writePushActor(readApiSession()?.user.webId ?? null).catch(() => undefined);
  const json = subscription.toJSON();
  await apiRequest("activity/push", {
    method: "POST",
    body: JSON.stringify({ subscription: { endpoint: json.endpoint, keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth } } }),
  });
  return true;
}

/**
 * Turns push on here. Call it straight from a tap: the browser shows its own question, and only for a tap.
 * Resolves to what came of it.
 */
export async function enablePush(): Promise<PushState> {
  const state = pushState();
  if (state === "unsupported" || state === "home-screen") return state;
  // The account that asked: the browser's question can stay open while the session ends or another account
  // signs in, and that account hasn't asked for pushes.
  const asking = readApiSession()?.user.id;
  if (asking === undefined) return pushState();
  const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
  if (permission !== "granted" || readApiSession()?.user.id !== asking) {
    announce();
    return pushState();
  }
  localStorage.setItem(WANTED_KEY, "on");
  localStorage.setItem(ACCOUNT_KEY, String(asking));
  try {
    if (!(await inTurn(subscribeHere))) throw new Error("The account that asked is no longer signed in here");
  } catch (error) {
    localStorage.setItem(WANTED_KEY, "off");
    localStorage.removeItem(ACCOUNT_KEY);
    announce();
    // Memory may have saved the device before the answer was lost: take it back, here and there.
    await inTurn(unsubscribeWithMemory).catch(() => undefined);
    throw error;
  }
  announce();
  return "on";
}

/** Turns push off here: Memory and the Pod forget this device, and the browser drops the subscription. */
export async function disablePush(): Promise<void> {
  localStorage.setItem(WANTED_KEY, "off");
  localStorage.removeItem(ACCOUNT_KEY);
  announce();
  // No push will come to keep the icon's number right, so it goes.
  void (navigator as Navigator & { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => undefined);
  return inTurn(unsubscribeWithMemory);
}

async function unsubscribeWithMemory(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await apiRequest("activity/push", { method: "DELETE", body: JSON.stringify({ endpoint: subscription.endpoint }) }).catch(() => undefined);
  await subscription.unsubscribe().catch(() => false);
}

const LEAVE_MS = 4_000;

/**
 * Another account is about to be shown: this device stops getting the pushes of the one that leaves. Its own switch
 * stays as it was, so they come back with it.
 */
export async function leavePush(): Promise<void> {
  void (navigator as Navigator & { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => undefined);
  if (pushState() !== "on") return;
  await Promise.race([inTurn(unsubscribeWithMemory).catch(() => undefined), new Promise((resolve) => setTimeout(resolve, LEAVE_MS))]);
}

/** Sends this device's subscription again, so its pushes follow the account's choices (and a lost one comes back). */
export async function refreshPush(): Promise<void> {
  if (pushState() !== "on" || !readApiSession()) return;
  await inTurn(subscribeHere);
}

let choiceSaves: Promise<unknown> = Promise.resolve();

/** The saved choices, read after any save still under way (from this screen or one that closed), never before it. */
export function fetchNotificationChoices() {
  return choiceSaves
    .catch(() => undefined)
    .then(() => apiRequest<{ data: NotificationChoices }>("activity/choices"))
    .then((result) => result.data);
}
let choiceSeq = 0;

/**
 * Saves the choices after any earlier save, so the last switch touched is the one kept. Resolves to the saved
 * choices, or null when a newer save was asked for meanwhile (its answer is the one to show).
 */
export function saveNotificationChoices(choices: NotificationChoices): Promise<NotificationChoices | null> {
  const seq = ++choiceSeq;
  const account = readApiSession()?.user.id;
  const save = choiceSaves.catch(() => undefined).then(async () => {
    // Another account signed in while this save waited its turn: these choices aren't that account's.
    if (account === undefined || readApiSession()?.user.id !== account) return null;
    const result = await apiRequest<{ data: NotificationChoices }>("activity/choices", { method: "PUT", body: JSON.stringify(choices) });
    await refreshPush().catch(() => undefined);
    return seq === choiceSeq ? result.data : null;
  });
  choiceSaves = save;
  return save;
}

let started = false;

/**
 * Once at start: open the screen a tapped push names, keep this device's subscription current, and drop it when
 * the account signs out (the Pod then hears from the push service that it is gone, and forgets it).
 */
export function startPush() {
  if (started) return;
  started = true;
  const open = (to: unknown) => {
    if (to === "activity") go("/activity/");
    else if (to === "messages") go("/messages/");
  };
  const asked = new URLSearchParams(window.location.search).get("open");
  if (asked) {
    const url = new URL(window.location.href);
    url.searchParams.delete("open");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    // Once Framework7 has made the views.
    f7ready(() => setTimeout(() => open(asked), 0));
  }
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("message", (event) => {
    if ((event.data as { type?: unknown })?.type === "paper-open") open((event.data as { open?: unknown }).open);
  });
  let expiry: number | undefined;
  const check = () => {
    const session = readApiSession();
    const account = session?.user.id;
    // Looked at again the moment the session runs out, even with nothing else happening in this tab.
    window.clearTimeout(expiry);
    if (session) {
      const left = Date.parse(session.expiresAt) - Date.now();
      expiry = window.setTimeout(check, Math.min(Math.max(left + 1000, 1000), 2_000_000_000));
    }
    if (account === undefined) {
      // Signed out, or the session ended: this device stops getting the account's pushes (also a subscription
      // left from a try that failed).
      void dropHere();
      return;
    }
    if (localStorage.getItem(WANTED_KEY) === "on" && localStorage.getItem(ACCOUNT_KEY) !== String(account)) {
      // Another account signed in here: pushes stop for the one that left, and this one turns them on itself.
      void dropHere();
      return;
    }
    if (localStorage.getItem(WANTED_KEY) !== "on") {
      // Pushes are off here: a browser subscription left from an earlier try goes (checked again in turn, so a
      // tap on the switch meanwhile wins).
      void inTurn(async () => { if (localStorage.getItem(WANTED_KEY) !== "on") await unsubscribeWithMemory(); }).catch(() => undefined);
      return;
    }
    void refreshPush().catch(() => undefined);
  };
  check();
  subscribeToSession(check);
}

/** Stops pushes on this browser without asking Memory (signed out: the Pod forgets the device once it bounces). */
export async function dropHere(): Promise<void> {
  localStorage.setItem(WANTED_KEY, "off");
  localStorage.removeItem(ACCOUNT_KEY);
  announce();
  // The Home Screen badge showed the account's unread count; nothing will update it now.
  const badge = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
  void badge.clearAppBadge?.().catch(() => undefined);
  if (!("serviceWorker" in navigator)) return;
  return inTurn(async () => {
    const registration = await navigator.serviceWorker.getRegistration("/").catch(() => undefined);
    const subscription = await registration?.pushManager.getSubscription();
    await subscription?.unsubscribe().catch(() => false);
  });
}
