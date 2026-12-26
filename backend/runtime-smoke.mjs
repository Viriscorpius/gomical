// Synthetic subscription only. Requests are sent to the local test HTTP server.
import { createECDH } from "node:crypto";
import webPush from "web-push";
import collection from "../public/daito.json";
import { deliverCollectionAlerts } from "./collection-delivery.mjs";

export default {
  async fetch(_request, env) {
    const ecdh = createECDH("prime256v1");
    const phone = {
      areaId: "osaka-daito-morofuku-3",
      language: "en",
      subscription: {
        endpoint: "https://web.push.apple.com/synthetic-runtime-check",
        keys: {
          auth: "AAAAAAAAAAAAAAAAAAAAAA",
          p256dh: ecdh.generateKeys("base64url"),
        },
      },
    };
    await env.PHONES.prepare(
      "INSERT OR REPLACE INTO phones (id, endpoint, phone) VALUES (?, ?, ?)",
    )
      .bind("runtime-check", phone.subscription.endpoint, JSON.stringify(phone))
      .run();
    env.VAPID_PRIVATE_KEY = webPush.generateVAPIDKeys().privateKey;
    const request = async (url, options) => {
      if (url.startsWith("https://raw.githubusercontent.com/"))
        return Response.json(collection);
      // Exercise Workers' native fetch with the REAL delivery request options.
      // The former redirect: error throws here, before contacting the server.
      return fetch(env.PUSH_TEST_URL, options);
    };
    const at = (time) => new Date(`2026-12-12T${time}+09:00`);
    const before = await deliverCollectionAlerts(env, at("04:59:59"), request);
    let rejected = false;
    try {
      await deliverCollectionAlerts(env, at("05:00:00"), request);
    } catch {
      rejected = true;
    }
    const retried = await deliverCollectionAlerts(env, at("05:05:00"), request);
    const duplicate = await deliverCollectionAlerts(
      env,
      at("05:10:00"),
      request,
    );
    const cutoff = await deliverCollectionAlerts(env, at("07:00:00"), request);
    return Response.json({ before, rejected, retried, duplicate, cutoff });
  },
};
