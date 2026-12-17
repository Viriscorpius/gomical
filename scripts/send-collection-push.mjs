import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import webPush from "web-push";
import { categories, japanToday } from "../src/model.ts";

const appUrl = "https://viriscorpius.github.io/gomical/";
const readJson = async (path) =>
  JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));

export function buildCollectionMessage(bundle, phone, now, test = false) {
  const area = bundle.addresses.find(({ id }) => id === phone.areaId);
  const profile = area?.profile_id && bundle.profiles[area.profile_id];
  if (!profile) throw new Error("Pair an area with a reviewed schedule.");
  const language = phone.language === "ja" ? "ja" : "en";
  const date = japanToday(now);
  const cutoff = Date.parse(date + "T10:00:00+09:00");
  const start = Date.parse(date + "T06:05:00+09:00");
  const expiry = test ? now.getTime() + 600_000 : cutoff;
  if (
    !test &&
    (now.getTime() < start ||
      now.getTime() >= cutoff ||
      date < bundle.coverage.start ||
      date > bundle.coverage.end)
  )
    return null;

  const ids = new Set(
    profile.dates
      .filter(([day]) => day === date)
      .map(([, index]) => bundle.category_order[index]),
  );
  const names = categories
    .filter(({ id }) => ids.has(id))
    .map((category) => category[language]);
  if (!test && !names.length) return null;

  const body = test
    ? language === "ja"
      ? "収集通知のテストです。"
      : "Your collection alerts are set up."
    : language === "ja"
      ? "今日の収集：" + names.join("、")
      : "Today's collection: " + names.join(", ");

  return {
    payload: { type: "gomical-collection", body, test, language },
    ttl: Math.ceil((expiry - now.getTime()) / 1000),
  };
}

export function validatePhone(phone) {
  const subscription = phone?.subscription;
  const endpoint = new URL(subscription?.endpoint);
  const validKey = (key, length) =>
    typeof key === "string" &&
    /^[A-Za-z0-9_-]+$/.test(key) &&
    Buffer.from(key, "base64url").length === length;
  if (
    typeof phone.areaId !== "string" ||
    !["en", "ja"].includes(phone.language) ||
    endpoint.protocol !== "https:" ||
    !endpoint.hostname.endsWith(".push.apple.com") ||
    endpoint.port ||
    endpoint.username ||
    endpoint.password ||
    endpoint.hash ||
    !validKey(subscription?.keys?.auth, 16) ||
    !validKey(subscription?.keys?.p256dh, 65)
  ) {
    throw new Error("Invalid iPhone setup code.");
  }
  return subscription;
}

async function main() {
  const test = process.argv.includes("--test");
  const phoneCode = process.env.GOMICAL_PHONE;
  const privateKey = process.env.GOMICAL_VAPID_PRIVATE_KEY;
  if (!phoneCode || !privateKey) {
    console.log("No paired iPhone or notification key has been configured.");
    if (test) process.exitCode = 1;
    return;
  }
  let phone, subscription;
  try {
    phone = JSON.parse(phoneCode);
    subscription = validatePhone(phone);
  } catch {
    // Avoid including a subscription endpoint or keys in public workflow logs.
    throw new Error(
      "Replace GOMICAL_PHONE with the setup code copied from the iPhone.",
    );
  }
  const schedule = await readJson("../public/daito.json");
  const { publicKey } = await readJson("../src/push-key.json");
  const message = buildCollectionMessage(schedule, phone, new Date(), test);
  if (!message) {
    console.log("No collection alert is due in the morning delivery window.");
    return;
  }
  try {
    await webPush.sendNotification(
      subscription,
      JSON.stringify(message.payload),
      {
        vapidDetails: { subject: appUrl, publicKey, privateKey },
        TTL: message.ttl,
        urgency: "high",
        topic: test ? "gomical-test" : "gomical-collection",
        timeout: 15_000,
      },
    );
    console.log("Apple accepted the notification.");
  } catch (error) {
    const status = Number(error?.statusCode);
    if (status === 404 || status === 410) {
      console.log(
        "The iPhone subscription has expired. Pair it again to receive alerts.",
      );
      if (test) process.exitCode = 1;
      return;
    }
    throw new Error(
      "Apple push delivery failed" +
        (Number.isInteger(status) && status >= 100 && status <= 599
          ? " (HTTP " + status + ")."
          : "."),
    );
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
