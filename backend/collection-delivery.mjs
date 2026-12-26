import webPush from "web-push";
import { publicKey } from "../src/push-key.json";
import { japanToday } from "../src/model.ts";
import {
  buildCollectionMessage,
  collectionStart,
} from "../scripts/collection-message.mjs";
import { validatePhone } from "../scripts/validate-push-phone.mjs";

const scheduleUrl =
  "https://raw.githubusercontent.com/Viriscorpius/gomical/main/public/daito.json";
const subject = "https://viriscorpius.github.io/gomical/";

export function preparePush(subscription, payload, ttl, privateKey) {
  return webPush.generateRequestDetails(subscription, JSON.stringify(payload), {
    vapidDetails: { subject, publicKey, privateKey },
    TTL: ttl,
    urgency: "high",
    topic: "gomical-collection",
  });
}

export async function sendPush(
  subscription,
  payload,
  ttl,
  privateKey,
  request = fetch,
) {
  const details = preparePush(subscription, payload, ttl, privateKey);
  // Fetch sets Content-Length for the encrypted body in Workers.
  const headers = new Headers(details.headers);
  headers.delete("Content-Length");
  const response = await request(details.endpoint, {
    method: "POST",
    headers,
    body: details.body,
    // Workers on this compatibility date reject redirect: "error" before
    // making the request. Never follow push-service redirects (credentials).
    redirect: "manual",
    signal: AbortSignal.timeout(12_000),
  });
  let reason;
  if (!response.ok) {
    try {
      const body = await response.json();
      if (/^[A-Za-z][A-Za-z0-9_ -]{0,79}$/.test(body.reason))
        reason = body.reason;
    } catch {
      /* Some providers return no JSON error. */
    }
  }
  return { status: response.status, reason };
}

export async function deliverCollectionAlerts(
  env,
  now = new Date(),
  request = fetch,
) {
  const date = japanToday(now);
  if (env.DELIVERY_START_DAY && date < env.DELIVERY_START_DAY) return 0;
  const cutoff = Date.parse(date + "T07:00:00+09:00");
  const remaining = Math.floor((cutoff - now.getTime()) / 1000);
  if (now.getTime() < collectionStart(date) || remaining <= 0) return 0;
  if (!env.VAPID_PRIVATE_KEY)
    throw new Error("Missing collection push signing key.");

  const database = env.PHONES;
  const staleBefore = now.getTime() - 4 * 60_000;
  const { results: phones } = await database
    .prepare(
      `
    SELECT phones.id, phones.phone FROM phones
    LEFT JOIN collection_deliveries AS receipt
      ON receipt.device_id = phones.id AND receipt.day = ?
    WHERE receipt.device_id IS NULL OR (receipt.sent = 0 AND receipt.claimed_at <= ?)
    ORDER BY phones.id
  `,
    )
    .bind(date, staleBefore)
    .all();
  if (!phones.length) return 0;

  const res = await request(scheduleUrl, {
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok)
    throw new Error("The reviewed collection schedule could not be loaded.");
  const schedule = await res.json();
  const reviewed = new Set(
    schedule.addresses
      .filter((area) => area.profile_id && schedule.profiles[area.profile_id])
      .map((area) => area.id),
  );
  const due = [];
  for (const entry of phones) {
    const phone = JSON.parse(entry.phone);
    if (!reviewed.has(phone.areaId)) continue;
    const message = buildCollectionMessage(schedule, phone, now);
    if (message) due.push({ id: entry.id, phone, message });
    // Leave time and subrequests for recording receipts on the free plan.
    if (due.length === 10) break;
  }

  let accepted = 0;
  let failed = 0;
  for (const { id, phone, message } of due) {
    const claim = crypto.randomUUID();
    const subscription = validatePhone(phone);
    const claimed = await database
      .prepare(
        `
      INSERT INTO collection_deliveries (device_id, day, claim, claimed_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(device_id, day) DO UPDATE SET
        claim = excluded.claim, claimed_at = excluded.claimed_at
      WHERE collection_deliveries.sent = 0 AND collection_deliveries.claimed_at <= ?
    `,
      )
      .bind(id, date, claim, now.getTime(), staleBefore)
      .run();
    if (!claimed.meta.changes) continue;

    let status;
    try {
      const result = await sendPush(
        subscription,
        message.payload,
        Math.min(message.ttl, remaining),
        env.VAPID_PRIVATE_KEY,
        request,
      );
      status = result.status;
      if (status < 200 || status > 299)
        console.error(
          "Collection push rejected",
          status,
          result.reason ?? "UnknownReason",
        );
    } catch (error) {
      console.error(
        "Collection push preparation/transport failed",
        error.name,
        String(error.message).includes("Invalid redirect value")
          ? "UnsupportedRedirectMode"
          : "RequestFailed",
      );
      // A later tick can retry transport failures.
    }
    if (status >= 200 && status <= 299) {
      await database
        .prepare(
          "UPDATE collection_deliveries SET sent = 1 WHERE device_id = ? AND day = ? AND claim = ?",
        )
        .bind(id, date, claim)
        .run();
      accepted++;
    } else {
      if (status === 404 || status === 410) {
        await database
          .prepare("DELETE FROM phones WHERE id = ? AND endpoint = ?")
          .bind(id, subscription.endpoint)
          .run();
      } else failed++;
      await database
        .prepare(
          "DELETE FROM collection_deliveries WHERE device_id = ? AND day = ? AND claim = ?",
        )
        .bind(id, date, claim)
        .run();
    }
  }
  const retention = japanToday(new Date(now.getTime() - 14 * 86_400_000));
  await database
    .prepare("DELETE FROM collection_deliveries WHERE day < ?")
    .bind(retention)
    .run();
  console.log(
    "Collection alerts accepted: " + accepted + ". Failed: " + failed + ".",
  );
  if (failed)
    throw Object.assign(
      new Error("Some alerts failed; the next morning tick can retry."),
      { accepted },
    );
  return accepted;
}
