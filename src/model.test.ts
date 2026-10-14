import { describe, it, expect } from "vitest";
import {
  csv,
  filteredDates,
  japanToday,
  monthDays,
  type Schedule,
} from "./model";
const pending: Schedule = {
  area_id: "test",
  records: [],
  coverage: null,
  verified_at: null,
  checked_at: null,
  source_url: "https://www.city.daito.lg.jp/soshiki/17/2163.html",
  pdf_url: "",
  publication_date: null,
  page_updated_at: "",
  version_id: null,
  status: "pending_review",
  note: "",
};
describe("calendar data integrity", () => {
  it("uses the Japan date even when UTC is on the previous day", () =>
    expect(japanToday(new Date("2026-10-14T16:00:00Z"))).toBe("2026-10-15"));
  it("handles leap years and month lengths", () => {
    expect(monthDays("2028-02")).toHaveLength(29);
    expect(monthDays("2026-02")).toHaveLength(28);
  });
  it("does not create pickups from missing data", () =>
    expect(filteredDates(pending, "2026-10", "", "", ["pet"], false)).toEqual(
      [],
    ));
  it("shows unknown days on request within an inclusive range", () =>
    expect(
      filteredDates(
        pending,
        "2026-10",
        "2026-10-14",
        "2026-10-16",
        ["pet"],
        true,
      ),
    ).toEqual(["2026-10-14", "2026-10-15", "2026-10-16"]));
  it("exports unknown coverage as unverified rather than no collection", () => {
    const text = csv(pending, ["2026-10-15"], ["pet"]);
    expect(text).toContain("Unverified");
    expect(text).not.toContain("Verified coverage");
  });
});
