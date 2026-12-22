/*
 * Paper's service worker: shows the pushes the account's Pod sends (Web Push, encrypted for this device;
 * the browser decrypts them), keeps the Home Screen badge at the unread count, and opens Activity on a tap.
 * It caches nothing.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const text = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = {};
  }
  const title = text(message.title, 140) || "Paper";
  const unread = Number.isInteger(message.unread_count) && message.unread_count >= 0 ? message.unread_count : null;
  const shown = self.registration.showNotification(title, {
    body: text(message.body, 280),
    icon: "/favicon.svg",
    badge: "/favicon.svg",
    // Likes of one post replace each other on the lock screen, as they do in Activity.
    tag: text(message.group_key, 200) || undefined,
    renotify: message.kind === "reply" || message.kind === "mention" || message.kind === "quote" || message.kind === "direct",
    data: { kind: text(message.kind, 32), id: text(message.notification_id, 32) },
  });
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
