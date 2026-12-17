import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import webPush from "web-push";
import { categories, japanToday } from "../src/model.ts";
import { validatePhone } from "./validate-push-phone.mjs";
export { validatePhone } from "./validate-push-phone.mjs";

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

async function registry(method, body) {
  const endpoint = new URL(
    "/v1/deliveries",
    process.env.GOMICAL_ALERTS_API_URL,
  );
  if (endpoint.protocol !== "https:" || !process.env.GOMICAL_DELIVERY_TOKEN)
    throw new Error(
      "The pairing backend needs an HTTPS URL and a delivery token.",
    );
  const result = await fetch(endpoint, {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
    headers: {
      Authorization: "Bearer " + process.env.GOMICAL_DELIVERY_TOKEN,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!result.ok) throw new Error("The pairing backend rejected the request.");
  if (method === "GET") return result.json();
}

async function sendPhone(entry, schedule, vapidDetails, test) {
  const subscription = validatePhone(entry.phone);
  const message = buildCollectionMessage(
    schedule,
    entry.phone,
    new Date(),
    test,
  );
  if (!message) return "skip";
  try {
    await webPush.sendNotification(
      subscription,
      JSON.stringify(message.payload),
      {
        vapidDetails,
        TTL: message.ttl,
        urgency: "high",
        topic: test ? "gomical-test" : "gomical-collection",
        timeout: 15_000,
      },
    );
    return "sent";
  } catch (error) {
    const status = Number(error?.statusCode);
    if (status !== 404 && status !== 410)
      throw new Error("Apple push delivery failed.");
    if (entry.id)
      await registry("DELETE", {
        id: entry.id,
        endpoint: subscription.endpoint,
      });
    return "expired";
  }
}

async function main() {
  const test = process.argv.includes("--test");
  const managed = Boolean(process.env.GOMICAL_ALERTS_API_URL);
  const phoneCode = process.env.GOMICAL_PHONE;
  const privateKey = process.env.GOMICAL_VAPID_PRIVATE_KEY;

  if (!privateKey || (!managed && !phoneCode)) {
    console.log("No paired iPhone or notification key has been configured.");
    if (test) process.exitCode = 1;
    return;
  }

  let entries;
  if (managed) entries = await registry("GET");
  else {
    try {
      const phone = JSON.parse(phoneCode);
      validatePhone(phone);
      entries = [{ phone }];
    } catch {
      throw new Error(
        "Replace GOMICAL_PHONE with the setup code copied from the iPhone.",
      );
    }
  }
  if (test && entries.length !== 1)
    throw new Error("The test workflow requires exactly one paired iPhone.");

  const schedule = await readJson("../public/daito.json");
  const { publicKey } = await readJson("../src/push-key.json");
  const vapidDetails = { subject: appUrl, publicKey, privateKey };
  let sent = 0,
    failed = 0,
    expired = 0;
  for (let offset = 0; offset < entries.length; offset += 6) {
    const results = await Promise.allSettled(
      entries
        .slice(offset, offset + 6)
        .map((entry) => sendPhone(entry, schedule, vapidDetails, test)),
    );
    for (const result of results) {
      if (result.status === "rejected") failed++;
      else if (result.value === "sent") sent++;
      else if (result.value === "expired") expired++;
    }
  }
  console.log(
    "Notifications accepted: " +
      sent +
      ". Expired subscriptions: " +
      expired +
      ".",
  );
  if (failed || (test && !sent))
    throw new Error("One or more notifications could not be delivered.");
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
