var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker.mjs
import { timingSafeEqual } from "node:crypto";

// ../scripts/validate-push-phone.mjs
function validatePhone(phone) {
  const subscription = phone?.subscription;
  const endpoint = new URL(subscription?.endpoint);
  const validKey = /* @__PURE__ */ __name((key, length) => typeof key === "string" && /^[A-Za-z0-9_-]+$/.test(key) && atob(key.replace(/-/g, "+").replace(/_/g, "/")).length === length, "validKey");
  if (typeof phone.areaId !== "string" || !/^[a-z0-9-]{1,100}$/.test(phone.areaId) || !["en", "ja"].includes(phone.language) || endpoint.href.length > 2048 || endpoint.protocol !== "https:" || !endpoint.hostname.endsWith(".push.apple.com") || endpoint.port || endpoint.username || endpoint.password || endpoint.hash || !validKey(subscription?.keys?.auth, 16) || !validKey(subscription?.keys?.p256dh, 65)) {
    throw new Error("Invalid iPhone subscription.");
  }
  return {
    endpoint: endpoint.href,
    keys: { auth: subscription.keys.auth, p256dh: subscription.keys.p256dh }
  };
}
__name(validatePhone, "validatePhone");

// worker.mjs
var deviceLimit = 100;
var tokenPattern = /^[a-f0-9]{64}$/;
var encoder = new TextEncoder();
function response(status, data, headers = {}) {
  const options = {
    status,
    headers: { "Cache-Control": "no-store", ...headers }
  };
  return data === void 0 ? new Response(null, options) : Response.json(data, options);
}
__name(response, "response");
async function readBody(request) {
  const limit = 4096;
  if (Number(request.headers.get("Content-Length")) > limit)
    throw new Error("Too large");
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = "";
  for await (const chunk of request.body) {
    bytes += chunk.byteLength;
    if (bytes > limit) throw new Error("Too large");
    body += decoder.decode(chunk, { stream: true });
  }
  return JSON.parse(body + decoder.decode());
}
__name(readBody, "readBody");
function bearer(request) {
  return /^Bearer ([a-f0-9]{64})$/.exec(
    request.headers.get("Authorization") ?? ""
  )?.[1];
}
__name(bearer, "bearer");
async function deviceId(token) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(token));
  return Array.from(
    new Uint8Array(digest),
    (byte) => byte.toString(16).padStart(2, "0")
  ).join("");
}
__name(deviceId, "deviceId");
async function deliveries(request, env) {
  const token = bearer(request);
  if (!token || !tokenPattern.test(env.DELIVERY_TOKEN) || !timingSafeEqual(encoder.encode(token), encoder.encode(env.DELIVERY_TOKEN)))
    return response(401);
  if (request.method === "GET") {
    const { results } = await env.PHONES.prepare(
      "SELECT id, phone FROM phones ORDER BY id LIMIT ?"
    ).bind(deviceLimit).all();
    return response(
      200,
      results.map((row) => ({ id: row.id, phone: JSON.parse(row.phone) }))
    );
  }
  if (request.method === "DELETE") {
    let entry;
    try {
      entry = await readBody(request);
      if (!tokenPattern.test(entry.id) || typeof entry.endpoint !== "string")
        return response(400);
    } catch {
      return response(400);
    }
    await env.PHONES.prepare("DELETE FROM phones WHERE id = ? AND endpoint = ?").bind(entry.id, entry.endpoint).run();
    return response(204);
  }
  return response(405);
}
__name(deliveries, "deliveries");
async function pairing(request, env) {
  const origin = request.headers.get("Origin");
  if (origin !== env.APP_ORIGIN) return response(403);
  const cors = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    Vary: "Origin"
  };
  if (request.method === "OPTIONS") return response(204, void 0, cors);
  const token = bearer(request);
  if (!token) return response(401, void 0, cors);
  const id = await deviceId(token);
  if (request.method === "DELETE") {
    await env.PHONES.prepare("DELETE FROM phones WHERE id = ?").bind(id).run();
    return response(204, void 0, cors);
  }
  if (request.method !== "PUT") return response(405, void 0, cors);
  let phone;
  try {
    const body = await readBody(request);
    phone = {
      areaId: body.areaId,
      language: body.language,
      subscription: validatePhone(body)
    };
  } catch {
    return response(400, void 0, cors);
  }
  const endpoint = phone.subscription.endpoint;
  const { meta } = await env.PHONES.prepare(
    `
    INSERT INTO phones (id, endpoint, phone)
    SELECT ?, ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM phones WHERE endpoint = ? AND id <> ?)
      AND (EXISTS (SELECT 1 FROM phones WHERE id = ?)
        OR (SELECT COUNT(*) FROM phones) < ?)
    ON CONFLICT(id) DO UPDATE SET endpoint = excluded.endpoint, phone = excluded.phone
  `
  ).bind(id, endpoint, JSON.stringify(phone), endpoint, id, id, deviceLimit).run();
  return response(meta.changes ? 204 : 409, void 0, cors);
}
__name(pairing, "pairing");
var worker_default = {
  async fetch(request, env) {
    switch (new URL(request.url).pathname) {
      case "/health":
        return response(200, { status: "ok" });
      case "/v1/phone":
        return pairing(request, env);
      case "/v1/deliveries":
        return deliveries(request, env);
      default:
        return response(404);
    }
  }
};
export {
  worker_default as default
};
//# sourceMappingURL=worker.js.map
