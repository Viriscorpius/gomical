export const categories = [
  {
    id: "general",
    en: "General garbage",
    ja: "一般ごみ",
    short: "General",
    color: "#248360",
    tint: "#e8f4ed",
    icon: "trash",
  },
  {
    id: "plastic",
    en: "Plastic packaging",
    ja: "プラスチック製容器包装",
    short: "Plastic",
    color: "#c38829",
    tint: "#fbf1db",
    icon: "package",
  },
  {
    id: "pet",
    en: "PET bottles",
    ja: "ペットボトル",
    short: "PET bottles",
    color: "#478abc",
    tint: "#e9f2fa",
    icon: "bottle",
  },
  {
    id: "cans",
    en: "Cans & glass bottles",
    ja: "空き缶・空きびん",
    short: "Cans & glass",
    color: "#8a6bb1",
    tint: "#f0ebf7",
    icon: "glass",
  },
  {
    id: "small",
    en: "Small non-burnable items",
    ja: "燃えない小物",
    short: "Non-burnable",
    color: "#bf7761",
    tint: "#f8eee8",
    icon: "plug",
  },
] as const;
export type CategoryId = (typeof categories)[number]["id"];
export type Pickup = {
  date: string;
  category_id: CategoryId;
  area_id: string;
  source_id: string;
  version_id: string;
  status: "verified" | "source_derived";
  evidence: string;
};
export type Schedule = {
  area_id: string;
  records: Pickup[];
  coverage: { start: string; end: string } | null;
  verified_at: string | null;
  checked_at: string | null;
  source_url: string;
  pdf_url: string;
  publication_date: string | null;
  page_updated_at: string;
  version_id: string | null;
  status: "pending_review" | "verified";
  note: string;
  source_page?: number;
  source_row?: string;
  rules?: Record<string, { source_rule: string }>;
};
export const areaId = "osaka-daito-morofuku-3";
export function japanToday(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(
    now,
  );
}
export function monthDays(month: string) {
  const [y, m] = month.split("-").map(Number);
  return Array.from(
    { length: new Date(y, m, 0).getDate() },
    (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`,
  );
}
export function filteredDates(
  schedule: Schedule,
  month: string,
  start: string,
  end: string,
  selected: CategoryId[],
  empty: boolean,
) {
  return monthDays(month).filter(
    (d) =>
      (!start || d >= start) &&
      (!end || d <= end) &&
      (empty ||
        schedule.records.some(
          (r) => r.date === d && selected.includes(r.category_id),
        )),
  );
}
export function csv(
  schedule: Schedule,
  dates: string[],
  selected: CategoryId[],
) {
  return (
    "\ufeff" +
    [
      [
        "Date",
        ...selected.map((id) => categories.find((c) => c.id === id)!.en),
        "Verification methods",
        "Source",
        "Source PDF",
        "Version",
      ],
      ...dates.map((d) => [
        d,
        ...selected.map((id) =>
          schedule.records.some((r) => r.date === d && r.category_id === id)
            ? "✓"
            : "",
        ),
        schedule.coverage &&
        d >= schedule.coverage.start &&
        d <= schedule.coverage.end
          ? schedule.records
              .filter((r) => r.date === d && selected.includes(r.category_id))
              .map((r) => r.category_id + ": " + r.status)
              .join("; ") || "No selected collection under reviewed rules"
          : "Unverified",
        schedule.source_url,
        schedule.pdf_url,
        schedule.version_id || "",
      ]),
    ]
      .map((row) =>
        row.map((v) => '"' + v.replaceAll('"', '""') + '"').join(","),
      )
      .join("\r\n")
  );
}
