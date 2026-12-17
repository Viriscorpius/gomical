const collectionAlert = "gomical-collection";

function clearCollectionBadge() {
  return self.navigator.clearAppBadge?.().catch(() => {});
}

self.addEventListener("push", (event) => {
  let message;
  try {
    message = event.data?.json();
  } catch {
    return;
  }
  if (message?.type !== collectionAlert || typeof message.body !== "string")
    return;

  event.waitUntil(
    Promise.all([
      self.registration.showNotification("GomiCal", {
        body: message.body,
        lang: message.language,
        tag: message.test ? "gomical-test" : collectionAlert,
        icon: new URL("icon-192.png", self.registration.scope).href,
        data: { type: collectionAlert },
      }),
      self.navigator.setAppBadge?.(1).catch(() => {}),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  if (event.notification.data?.type !== collectionAlert) return;
  event.notification.close();
  event.waitUntil(
    (async () => {
      await clearCollectionBadge();
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const existing = windows.find((client) =>
        client.url.startsWith(self.registration.scope),
      );
      if (existing) await existing.focus();
      else await self.clients.openWindow(self.registration.scope);
    })(),
  );
});
