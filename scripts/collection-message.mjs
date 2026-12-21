import { categories, japanToday } from "../src/model.ts";

export function collectionStart(date) {
  return Date.parse(date + "T05:00:00+09:00");
}

export function buildCollectionMessage(bundle, phone, now, test = false) {
  const area = bundle.addresses.find(({ id }) => id === phone.areaId);
  const profile = area?.profile_id && bundle.profiles[area.profile_id];
  if (!profile) throw new Error("Pair an area with a reviewed schedule.");
  const language = phone.language === "ja" ? "ja" : "en";
  const date = japanToday(now);
  const cutoff = Date.parse(date + "T10:00:00+09:00");
  const expiry = test ? now.getTime() + 600_000 : cutoff;
  if (
    !test &&
    (now.getTime() < collectionStart(date) ||
      now.getTime() >= cutoff ||
      date < bundle.coverage.start ||
      date > bundle.coverage.end)
  )
    return null;

  const ids = new Set(
    profile.dates
      .filter(([day]) => day === date)
      .map(([, index]) => bundle.category_order[index]),
  );
  const names = categories
    .filter(({ id }) => ids.has(id))
    .map((category) => category[language]);
  if (!test && !names.length) return null;

  const body = test
    ? language === "ja"
      ? "収集通知のテストです。"
      : "Your collection alerts are set up."
    : language === "ja"
      ? "今日の収集：" + names.join("、")
      : "Today's collection: " + names.join(", ");

  return {
    payload: { type: "gomical-collection", body, test, language },
    ttl: Math.ceil((expiry - now.getTime()) / 1000),
  };
}
