import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { addresses, bundledSchedule } from "./data";
let db: PGlite;
const selected = addresses.filter((a) =>
  ["諸福3丁目", "新町（商店街西側）", "新町（商店街東側）", "曙町"].includes(
    a.label_ja,
  ),
);
const payloads = () =>
  selected.map((a) => ({
    ...bundledSchedule(a.id),
    address: a,
    records: bundledSchedule(a.id).records.map((r) => ({
      ...r,
      source_page: bundledSchedule(a.id).source_page,
    })),
    rules: Object.fromEntries(
      Object.entries(bundledSchedule(a.id).rules || {}).map(([key, value]) => [
        key,
        { ...value, evidence: "Reviewed source row" },
      ]),
    ),
  }));
const audit = {
  status: "validated",
  checked_at: new Date().toISOString(),
  source_url: "https://www.city.daito.lg.jp/soshiki/17/2163.html",
  changes: {},
  issues: [],
};
beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    "create role anon; create role authenticated; create role service_role;",
  );
  await db.exec(
    await readFile(new URL("../supabase/schema.sql", import.meta.url), "utf8"),
  );
}, 30000);
afterAll(async () => {
  await db?.close();
});
describe("PostgreSQL citywide publication", () => {
  it("publishes exact-chome and unnumbered east/west areas atomically", async () => {
    await db.query("select publish_daito_schedules($1::jsonb,$2,$3::jsonb)", [
      JSON.stringify(payloads()),
      "a".repeat(64),
      JSON.stringify(audit),
    ]);
    const result = await db.query<{ count: number }>(
      "select count(*)::int as count from published_schedules",
    );
    expect(result.rows[0].count).toBe(4);
    const rules = await db.query<{ count: number }>(
      "select count(*)::int as count from collection_rules",
    );
    expect(rules.rows[0].count).toBe(20);
  });
  it("allows anonymous read RPC but denies anonymous publication", async () => {
    await db.exec("set role anon");
    try {
      const result = await db.query<{ data: { area_id: string } }>(
        "select get_published_schedule($1) as data",
        [selected[0].id],
      );
      expect(result.rows[0].data.area_id).toBe(selected[0].id);
      await expect(
        db.query("select publish_daito_schedules($1::jsonb,$2,$3::jsonb)", [
          JSON.stringify(payloads()),
          "a".repeat(64),
          JSON.stringify(audit),
        ]),
      ).rejects.toThrow(/permission denied/i);
    } finally {
      await db.exec("reset role");
    }
  });
  it("rolls back the entire batch if one area has invalid provenance", async () => {
    const before = await db.query<{ count: number }>(
      "select count(*)::int as count from update_history",
    );
    const bad = payloads();
    bad[1].records[0].area_id = "another-address";
    await expect(
      db.query("select publish_daito_schedules($1::jsonb,$2,$3::jsonb)", [
        JSON.stringify(bad),
        "a".repeat(64),
        JSON.stringify(audit),
      ]),
    ).rejects.toThrow(/provenance/i);
    const after = await db.query<{ count: number }>(
      "select count(*)::int as count from update_history",
    );
    expect(after.rows[0].count).toBe(before.rows[0].count);
  });
});
