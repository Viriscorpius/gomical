import { readFileSync } from "node:fs";
import { createECDH } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import webPush from "web-push";
import worker from "./worker.mjs";
import { deliverCollectionAlerts } from "./collection-delivery.mjs";

const origin = "https://viriscorpius.github.io";
const host = "https://worker.test";
const deviceA = "a".repeat(64);
const deviceB = "b".repeat(64);
const admin = "c".repeat(64);
const phone = {
  areaId: "osaka-daito-morofuku-3",
  language: "en",
  subscription: {
    endpoint: "https://web.push.apple.com/test-device",
    keys: {
      auth: Buffer.alloc(16).toString("base64url"),
      p256dh: Buffer.alloc(65).toString("base64url"),
    },
  },
};
let db, env;

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec(
    readFileSync(
      new URL("./migrations/0001_phones.sql", import.meta.url),
      "utf8",
    ),
  );
  db.exec(
    readFileSync(
      new URL("./migrations/0002_collection_deliveries.sql", import.meta.url),
      "utf8",
    ),
  );
  db.exec(
    readFileSync(
      new URL("./migrations/0003_collection_runs.sql", import.meta.url),
      "utf8",
    ),
  );
  env = {
    APP_ORIGIN: origin,
    DELIVERY_TOKEN: admin,
    PHONES: {
      prepare(sql) {
        const statement = db.prepare(sql);
        return {
          bind(...values) {
            return {
              run: async () => ({ meta: statement.run(...values) }),
              all: async () => ({ results: statement.all(...values) }),
            };
          },
        };
      },
    },
  };
});
afterEach(() => db.close());

it("retries a failed morning push and does not resend an accepted notification", async () => {
  const ecdh = createECDH("prime256v1");
  const testPhone = {
    ...phone,
    subscription: {
      ...phone.subscription,
      keys: {
        ...phone.subscription.keys,
        p256dh: ecdh.generateKeys("base64url"),
      },
    },
  };
  expect((await call("/v1/phone", "PUT", deviceA, testPhone)).status).toBe(204);
  env.VAPID_PRIVATE_KEY = webPush.generateVAPIDKeys().privateKey;
  const schedule = JSON.parse(
    readFileSync(new URL("../public/daito.json", import.meta.url), "utf8"),
  );
  let attempts = 0;
  const request = vi.fn(async (url, options) => {
    if (url.startsWith("https://raw.githubusercontent.com/"))
      return Response.json(schedule);
    expect(url).toBe(phone.subscription.endpoint);
    expect(options.headers.get("content-encoding")).toBe("aes128gcm");
    expect(options.redirect).toBe("manual");
    return new Response(null, { status: ++attempts === 1 ? 503 : 201 });
  });
  const morning = (minute) => new Date(`2026-12-12T05:${minute}:00+09:00`);
  await expect(
    deliverCollectionAlerts(
      env,
      new Date("2026-12-12T04:59:59+09:00"),
      request,
    ),
  ).resolves.toBe(0);
  await expect(
    deliverCollectionAlerts(env, morning("00"), request),
  ).rejects.toThrow("Some alerts failed");
  await expect(
    deliverCollectionAlerts(env, morning("05"), request),
  ).resolves.toBe(1);
  await expect(
    deliverCollectionAlerts(env, morning("10"), request),
  ).resolves.toBe(0);
  await expect(
    deliverCollectionAlerts(
      env,
      new Date("2026-12-12T07:00:00+09:00"),
      request,
    ),
  ).resolves.toBe(0);
  expect(attempts).toBe(2);
});

it("records a scheduled failure so it cannot look like an uneventful morning", async () => {
  const now = new Date("2026-12-12T05:00:00+09:00");
  vi.useFakeTimers();
  vi.setSystemTime(now);
  try {
    await expect(worker.scheduled({}, env)).rejects.toThrow(
      "Missing collection push signing key",
    );
    expect(
      db.prepare("SELECT outcome, accepted FROM collection_runs").all(),
    ).toEqual([{ outcome: "failed", accepted: 0 }]);
  } finally {
    vi.useRealTimers();
  }
});

it("records a healthy scheduled run when no delivery window is active", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-12T07:00:00+09:00"));
  try {
    await worker.scheduled({}, env);
    expect(
      db.prepare("SELECT outcome, accepted FROM collection_runs").all(),
    ).toEqual([{ outcome: "ok", accepted: 0 }]);
  } finally {
    vi.useRealTimers();
  }
});

function call(path, method, token, body, site = origin) {
  return worker.fetch(
    new Request(host + path, {
      method,
      headers: { Origin: site, Authorization: "Bearer " + token },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    env,
  );
}

describe("automatic pairing backend", () => {
  it("pairs an iPhone and updates its area and language without a duplicate", async () => {
    expect((await call("/v1/phone", "PUT", deviceA, phone)).status).toBe(204);
    const updated = { ...phone, language: "ja", areaId: "osaka-daito-updated" };
    expect((await call("/v1/phone", "PUT", deviceA, updated)).status).toBe(204);
    const result = await call("/v1/deliveries", "GET", admin);
    expect(await result.json()).toEqual([
      { id: expect.stringMatching(/^[a-f0-9]{64}$/), phone: updated },
    ]);
    expect(result.headers.get("Cache-Control")).toBe("no-store");
  });

  it("isolates individual pairing credentials and keeps the list private", async () => {
    await call("/v1/phone", "PUT", deviceA, phone);
    expect((await call("/v1/deliveries", "GET", deviceA)).status).toBe(401);
    expect((await call("/v1/phone", "PUT", deviceB, phone)).status).toBe(409);
    expect((await call("/v1/phone", "DELETE", deviceB)).status).toBe(204);
    expect(
      await (await call("/v1/deliveries", "GET", admin)).json(),
    ).toHaveLength(1);
    await call("/v1/phone", "DELETE", deviceA);
    expect(await (await call("/v1/deliveries", "GET", admin)).json()).toEqual(
      [],
    );
  });

  it("rejects the wrong origin and invalid push destinations", async () => {
    expect(
      (await call("/v1/phone", "PUT", deviceA, phone, "https://another.test"))
        .status,
    ).toBe(403);
    const invalid = {
      ...phone,
      subscription: { ...phone.subscription, endpoint: "https://example.com" },
    };
    expect((await call("/v1/phone", "PUT", deviceA, invalid)).status).toBe(400);
  });

  it("prunes expired subscriptions without deleting a recently replaced endpoint", async () => {
    await call("/v1/phone", "PUT", deviceA, phone);
    const [old] = await (await call("/v1/deliveries", "GET", admin)).json();
    const replacement = {
      ...phone,
      subscription: {
        ...phone.subscription,
        endpoint: "https://web.push.apple.com/replacement",
      },
    };
    await call("/v1/phone", "PUT", deviceA, replacement);
    await call("/v1/deliveries", "DELETE", admin, {
      id: old.id,
      endpoint: old.phone.subscription.endpoint,
    });
    expect(
      await (await call("/v1/deliveries", "GET", admin)).json(),
    ).toHaveLength(1);
    await call("/v1/deliveries", "DELETE", admin, {
      id: old.id,
      endpoint: replacement.subscription.endpoint,
    });
    expect(await (await call("/v1/deliveries", "GET", admin)).json()).toEqual(
      [],
    );
  });
});
