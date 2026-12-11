import { describe, it, expect } from "vitest";
import {
  addresses,
  bundledSchedule,
  defaultAddress,
  searchAddresses,
  sourceRowCount,
} from "./data";
import { csv } from "./model";
const address = (ja: string) => addresses.find((a) => a.label_ja === ja)!;
const dates = (ja: string, cat: string) =>
  bundledSchedule(address(ja).id)
    .records.filter((r) => r.category_id === cat)
    .map((r) => r.date);
describe("Daito citywide address coverage", () => {
  it("includes every official source row and flags unlisted addresses", () => {
    expect(sourceRowCount).toBe(57);
    expect(addresses.filter((a) => a.profile_id)).toHaveLength(122);
    expect(
      addresses
        .filter((a) => !a.profile_id)
        .map((a) => a.label_ja)
        .sort(),
    ).toEqual(["三洋町", "大字寺川", "大字野崎"].sort());
  });
  it("keeps the original saved address valid", () =>
    expect(defaultAddress.label_ja).toBe("諸福3丁目"));
  it("supports full-width and kanji chome in pasted addresses", () => {
    expect(
      searchAddresses("大阪府大東市諸福３丁目1-2").map((a) => a.id),
    ).toEqual([address("諸福3丁目").id]);
    expect(searchAddresses("諸福三丁目").map((a) => a.id)).toEqual([
      address("諸福3丁目").id,
    ]);
    expect(searchAddresses("Morofuku 3").map((a) => a.id)).toEqual([
      address("諸福3丁目").id,
    ]);
  });
  it("does not accept an outside-city address as Daito", () =>
    expect(searchAddresses("大阪府大阪市北区")).toEqual([]));
  it("requires choosing a side for Shimmachi", () => {
    expect(
      searchAddresses("新町").filter((a) => a.neighbourhood_ja === "新町"),
    ).toHaveLength(2);
    expect(dates("新町（商店街西側）", "small")).toContain("2026-11-10");
    expect(dates("新町（商店街東側）", "small")).toContain("2026-11-09");
  });
  it("does not reuse Morofuku 1–3 PET dates for 4–8", () => {
    expect(
      dates("諸福3丁目", "pet").filter((d) => d.startsWith("2026-10")),
    ).toEqual(["2026-10-14", "2026-10-28"]);
    for (const chome of [4, 5, 6, 7, 8])
      expect(
        dates(`諸福${chome}丁目`, "pet").filter((d) => d.startsWith("2026-10")),
      ).toEqual(["2026-10-07", "2026-10-21"]);
  });
  it("keeps Shinden Higashihommachi distinct from the other six Shinden neighbourhoods", () => {
    expect(dates("新田東本町", "pet")).toContain("2026-10-28");
    expect(dates("新田本町", "pet")).not.toContain("2026-10-28");
    expect(dates("新田旭町", "pet")).toContain("2026-10-21");
  });
  it("uses different rules for Nakagaito 7 and 1–6", () => {
    expect(dates("中垣内7丁目", "general")).toContain("2026-10-19");
    expect(dates("中垣内6丁目", "general")).not.toContain("2026-10-19");
  });
  it("supports unnumbered and oaza localities and the Hojo spelling alias", () => {
    expect(address("曙町").chome).toBeNull();
    expect(address("大字中垣内").profile_id).toBeTruthy();
    expect(searchAddresses("大字北條").map((a) => a.id)).toContain(
      address("大字北条").id,
    );
  });
  it("never leaks records from another address", () => {
    for (const a of addresses) {
      const schedule = bundledSchedule(a.id);
      expect(schedule.area_id).toBe(a.id);
      expect(schedule.records.every((r) => r.area_id === a.id)).toBe(true);
    }
  });
  it("never generates dates for unlisted addresses", () => {
    for (const a of addresses.filter((a) => !a.profile_id)) {
      const schedule = bundledSchedule(a.id);
      expect(schedule.records).toEqual([]);
      expect(schedule.coverage).toBeNull();
      expect(schedule.status).toBe("pending_review");
    }
  });
  it("retains January-only cans exceptions and their explicit status", () => {
    expect(
      dates("曙町", "cans").filter((d) => d.startsWith("2027-01")),
    ).toEqual(["2027-01-08"]);
    expect(
      dates("明美の里町", "cans").filter((d) => d.startsWith("2027-01")),
    ).toEqual(["2027-01-14"]);
    expect(
      bundledSchedule(address("曙町").id).records.find(
        (r) => r.date === "2027-01-08" && r.category_id === "cans",
      )?.status,
    ).toBe("verified");
  });
  it("exports the chosen address provenance rather than the default address", () => {
    const a = address("中垣内7丁目"),
      schedule = bundledSchedule(a.id);
    expect(csv(schedule, ["2026-10-19"], ["general"])).toContain(
      schedule.version_id,
    );
    expect(csv(schedule, ["2026-10-19"], ["general"])).not.toContain(
      "morofuku",
    );
  });
});
