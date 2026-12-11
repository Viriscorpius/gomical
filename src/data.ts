import bundle from "../public/daito.json";
import { areaId, type CategoryId, type Schedule } from "./model";

export type Address = {
  id: string;
  neighbourhood_ja: string;
  neighbourhood_en: string;
  chome: number | null;
  sector: string | null;
  label_ja: string;
  label_en: string;
  aliases: string[];
  profile_id: string | null;
  status: string;
};
export const addresses = bundle.addresses as Address[];
export const sourceRowCount = Object.keys(bundle.profiles).length;
export function getAddress(id: string) {
  return (
    addresses.find((a) => a.id === id) ??
    addresses.find((a) => a.id === areaId)!
  );
}
export const defaultAddress = getAddress(areaId);
export function bundledSchedule(id: string): Schedule {
  const address = getAddress(id);
  const profiles = bundle.profiles as unknown as Record<
    string,
    {
      label_ja: string;
      source_page: number;
      rules: Record<string, { evidence: string; source_rule: string }>;
      dates: [string, number, number][];
    }
  >;
  const profile = address.profile_id ? profiles[address.profile_id] : undefined;
  const version = bundle.version_id + "-" + address.id;
  return {
    area_id: address.id,
    records: profile
      ? profile.dates.map(([date, category, verified]) => ({
          date,
          category_id: bundle.category_order[category] as CategoryId,
          status: verified ? "verified" : "source_derived",
          area_id: address.id,
          source_id: bundle.source_id,
          version_id: version,
          evidence: profile.rules[bundle.category_order[category]].evidence,
          source_page: profile.source_page,
        }))
      : [],
    coverage: profile ? bundle.coverage : null,
    verified_at: profile ? bundle.reviewed_at : null,
    checked_at: bundle.checked_at,
    source_url: bundle.source_url,
    pdf_url: bundle.pdf_url,
    publication_date: bundle.publication_date,
    page_updated_at: bundle.page_updated_at,
    version_id: profile ? version : null,
    status: profile ? "verified" : "pending_review",
    rules: profile?.rules,
    source_page: profile?.source_page,
    source_row: profile?.label_ja,
    note: profile
      ? "Dates calculated from reviewed official rules and New Year changes; not individually confirmed by the city."
      : "This address is not explicitly assigned a household-calendar row. Confirm collection with Daito City Environment Office (072-870-9265).",
  };
}

export function normalizeAddress(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(
      /([一二三四五六七八九])丁目/g,
      (_, n) => String("一二三四五六七八九".indexOf(n) + 1) + "丁目",
    )
    .replace(
      /大阪府|大東市|osaka(?:prefecture)?|daitocity|[\s・()（）.,-]/g,
      "",
    )
    .replace(/北條/g, "北条");
}
export function searchAddresses(query: string) {
  const key = normalizeAddress(query);
  if (!key) return [];
  return addresses.filter((a) => {
    const ja = normalizeAddress(a.label_ja),
      en = normalizeAddress(a.label_en);
    return (
      ja.includes(key) ||
      en.includes(key) ||
      a.aliases.some((alias) => normalizeAddress(alias).includes(key)) ||
      (a.chome !== null && key.startsWith(ja)) ||
      (a.chome === null &&
        !a.sector &&
        new RegExp("^" + ja + "[0-9]").test(key))
    );
  });
}
