import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import worker from "./worker.mjs";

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
