import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import {
  buildCollectionMessage,
  validatePhone,
} from "./send-collection-push.mjs";

const bundle = JSON.parse(
  readFileSync(new URL("../public/daito.json", import.meta.url), "utf8"),
);
const phone = { areaId: "osaka-daito-morofuku-3", language: "en" };
const dateAt = (day, time = "06:05:00") => new Date(`${day}T${time}+09:00`);

describe("iPhone collection alerts", () => {
  it("schedules an alert from the paired area's calendar and language", () => {
    const now = dateAt("2026-12-12");
    expect(buildCollectionMessage(bundle, phone, now)).toEqual({
      payload: {
        type: "gomical-collection",
        body: "Today's collection: Plastic packaging",
        language: "en",
        test: false,
      },
      ttl: 3 * 3600 + 55 * 60,
    });
    expect(
      buildCollectionMessage(bundle, { ...phone, language: "ja" }, now).payload
        .body,
    ).toBe("今日の収集：プラスチック製容器包装");
    const other = bundle.addresses.find(
      (candidate) =>
        candidate.profile_id &&
        !bundle.profiles[candidate.profile_id].dates.some(
          ([date]) => date === "2026-12-12",
        ),
    );
    expect(
      buildCollectionMessage(bundle, { ...phone, areaId: other.id }, now),
    ).toBeNull();
  });

  it("skips noncollection days, uncovered dates, and mornings past the cutoff", () => {
    expect(
      buildCollectionMessage(bundle, phone, dateAt("2026-12-13")),
    ).toBeNull();
    expect(
      buildCollectionMessage(bundle, phone, dateAt("2027-04-02")),
    ).toBeNull();
    expect(
      buildCollectionMessage(bundle, phone, dateAt("2026-12-12", "10:00:00")),
    ).toBeNull();
    expect(
      buildCollectionMessage(bundle, phone, dateAt("2026-12-12", "06:04:59")),
    ).toBeNull();
    expect(
      buildCollectionMessage(
        bundle,
        phone,
        dateAt("2026-12-13", "15:00:00"),
        true,
      ).payload.test,
    ).toBe(true);
  });

  it("sends subscriptions only to Apple's push service", () => {
    const subscription = {
      endpoint: "https://web.push.apple.com/example",
      keys: {
        auth: Buffer.alloc(16).toString("base64url"),
        p256dh: Buffer.alloc(65).toString("base64url"),
      },
    };
    expect(validatePhone({ ...phone, subscription })).toEqual(subscription);
    expect(() =>
      validatePhone({
        ...phone,
        subscription: {
          ...subscription,
          endpoint: "https://web.push.apple.com.example.org/path",
        },
      }),
    ).toThrow("Invalid iPhone subscription");
  });

  it("shows a notification and sets the Home Screen badge in the worker, with no page open", async () => {
    const handlers = {};
    const self = {
      addEventListener: (event, listener) => {
        handlers[event] = listener;
      },
      registration: {
        scope: "https://viriscorpius.github.io/gomical/",
        showNotification: vi.fn().mockResolvedValue(undefined),
      },
      navigator: {
        setAppBadge: vi.fn().mockResolvedValue(undefined),
        clearAppBadge: vi.fn().mockResolvedValue(undefined),
      },
      clients: {
        matchAll: vi.fn().mockResolvedValue([]),
        openWindow: vi.fn().mockResolvedValue(undefined),
      },
    };
    runInNewContext(
      readFileSync(
        new URL("../public/collection-push.js", import.meta.url),
        "utf8",
      ),
      { self, URL },
    );
    const { payload } = buildCollectionMessage(
      bundle,
      phone,
      dateAt("2026-12-12"),
    );
    const push = { data: { json: () => payload }, waitUntil: vi.fn() };
    handlers.push(push);
    await push.waitUntil.mock.calls[0][0];
    expect(self.registration.showNotification).toHaveBeenCalledWith(
      "GomiCal",
      expect.objectContaining({
        body: "Today's collection: Plastic packaging",
      }),
    );
    expect(self.navigator.setAppBadge).toHaveBeenCalledWith(1);
    const click = {
      notification: { data: { type: payload.type }, close: vi.fn() },
      waitUntil: vi.fn(),
    };
    handlers.notificationclick(click);
    await click.waitUntil.mock.calls[0][0];
    expect(self.navigator.clearAppBadge).toHaveBeenCalledOnce();
    expect(self.clients.openWindow).toHaveBeenCalledWith(
      self.registration.scope,
    );
  });
});
