export function validatePhone(phone) {
  const subscription = phone?.subscription;
  const endpoint = new URL(subscription?.endpoint);
  const validKey = (key, length) =>
    typeof key === "string" &&
    /^[A-Za-z0-9_-]+$/.test(key) &&
    atob(key.replace(/-/g, "+").replace(/_/g, "/")).length === length;
  if (
    typeof phone.areaId !== "string" ||
    !/^[a-z0-9-]{1,100}$/.test(phone.areaId) ||
    !["en", "ja"].includes(phone.language) ||
    endpoint.href.length > 2048 ||
    endpoint.protocol !== "https:" ||
    !endpoint.hostname.endsWith(".push.apple.com") ||
    endpoint.port ||
    endpoint.username ||
    endpoint.password ||
    endpoint.hash ||
    !validKey(subscription?.keys?.auth, 16) ||
    !validKey(subscription?.keys?.p256dh, 65)
  ) {
    throw new Error("Invalid iPhone subscription.");
  }
  return {
    endpoint: endpoint.href,
    keys: { auth: subscription.keys.auth, p256dh: subscription.keys.p256dh },
  };
}
