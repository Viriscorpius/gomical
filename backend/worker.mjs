import { timingSafeEqual } from "node:crypto";
import { validatePhone } from "../scripts/validate-push-phone.mjs";
import { deliverCollectionAlerts } from "./collection-delivery.mjs";

const deviceLimit = 100;
const tokenPattern = /^[a-f0-9]{64}$/;
const encoder = new TextEncoder();

function response(status, data, headers = {}) {
  const options = {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  };
  return data === undefined
    ? new Response(null, options)
    : Response.json(data, options);
}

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

function bearer(request) {
  return /^Bearer ([a-f0-9]{64})$/.exec(
    request.headers.get("Authorization") ?? "",
  )?.[1];
}

async function deviceId(token) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(token));
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function deliveries(request, env) {
  const token = bearer(request);
  if (
    !token ||
    !tokenPattern.test(env.DELIVERY_TOKEN) ||
    !timingSafeEqual(encoder.encode(token), encoder.encode(env.DELIVERY_TOKEN))
  )
    return response(401);

  if (request.method === "GET") {
    const { results } = await env.PHONES.prepare(
      "SELECT id, phone FROM phones ORDER BY id LIMIT ?",
    )
      .bind(deviceLimit)
      .all();
    return response(
      200,
      results.map((row) => ({ id: row.id, phone: JSON.parse(row.phone) })),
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
    // A delayed delivery failure must not remove a newer subscription.
    await env.PHONES.prepare("DELETE FROM phones WHERE id = ? AND endpoint = ?")
      .bind(entry.id, entry.endpoint)
      .run();
    return response(204);
  }
  return response(405);
}

async function pairing(request, env) {
  const origin = request.headers.get("Origin");
  if (origin !== env.APP_ORIGIN) return response(403);
  const cors = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    Vary: "Origin",
  };
  if (request.method === "OPTIONS") return response(204, undefined, cors);
  const token = bearer(request);
  if (!token) return response(401, undefined, cors);
  const id = await deviceId(token);
  if (request.method === "DELETE") {
    await env.PHONES.prepare("DELETE FROM phones WHERE id = ?").bind(id).run();
    return response(204, undefined, cors);
  }
  if (request.method !== "PUT") return response(405, undefined, cors);

  let phone;
  try {
    const body = await readBody(request);
    phone = {
      areaId: body.areaId,
      language: body.language,
      subscription: validatePhone(body),
    };
  } catch {
    return response(400, undefined, cors);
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
  `,
  )
    .bind(id, endpoint, JSON.stringify(phone), endpoint, id, id, deviceLimit)
    .run();
  return response(meta.changes ? 204 : 409, undefined, cors);
}

export default {
  async scheduled(_event, env) {
    const now = new Date();
    let accepted = 0;
    let outcome = "ok";
    try {
      accepted = await deliverCollectionAlerts(env, now);
    } catch (error) {
      accepted = error.accepted ?? 0;
      outcome = "failed";
      throw error;
    } finally {
      await env.PHONES.prepare(
        "INSERT INTO collection_runs (started_at, outcome, accepted) VALUES (?, ?, ?)",
      )
        .bind(now.toISOString(), outcome, accepted)
        .run();
      await env.PHONES.prepare(
        "DELETE FROM collection_runs WHERE started_at < ?",
      )
        .bind(new Date(now.getTime() - 14 * 86_400_000).toISOString())
        .run();
    }
  },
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
  },
};
