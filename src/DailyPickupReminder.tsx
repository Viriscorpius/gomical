import { useEffect, useRef, useState } from "react";
import { Milk, Package, Plug, Trash2, Wine } from "lucide-react";
import { categories, japanToday, type Schedule } from "./model";

const icons = [Trash2, Package, Milk, Wine, Plug];

export function morningPickups(schedule: Schedule, now = new Date()) {
  const date = japanToday(now);
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Tokyo",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  if (
    hour >= 10 ||
    !schedule.coverage ||
    date < schedule.coverage.start ||
    date > schedule.coverage.end
  )
    return [];
  // Reminders cover all today's pickups, regardless of calendar display filters.
  return categories.filter((c) =>
    schedule.records.some((r) => r.date === date && r.category_id === c.id),
  );
}

export function DailyPickupReminder({
  schedule,
  ja,
  enabled,
}: {
  schedule: Schedule;
  ja: boolean;
  enabled: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const seen = useRef(new Set<string>());
  const [reminder, setReminder] = useState<{
    date: string;
    areaId: string;
    pickups: ReturnType<typeof morningPickups>;
  } | null>(null);
  const t = (en: string, jp: string) => (ja ? jp : en);

  useEffect(() => {
    if (!enabled) {
      setReminder(null);
      return;
    }
    let timer: number | undefined;
    const check = () => {
      clearTimeout(timer);
      if (document.visibilityState === "hidden") return;
      const installed =
        window.matchMedia?.("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone;
      const now = new Date(),
        date = japanToday(now);
      const cutoff = Date.parse(`${date}T10:00:00+09:00`);
      const boundary =
        now.getTime() < cutoff
          ? cutoff
          : Date.parse(`${date}T00:00:00+09:00`) + 86_400_000;
      timer = window.setTimeout(check, boundary - now.getTime());
      const pickups = morningPickups(schedule, now);
      if (!installed || !pickups.length) {
        setReminder(null);
        return;
      }
      const key = `gomical:pickup-reminder:${schedule.area_id}`;
      const token = `${key}:${date}`;
      setReminder((current) =>
        current?.areaId === schedule.area_id && current.date === date
          ? current
          : null,
      );
      if (seen.current.has(token)) return;
      try {
        if (localStorage.getItem(key) === date) return;
        localStorage.setItem(key, date);
      } catch {
        /* Keep a session fallback if browser storage is unavailable. */
      }
      seen.current.add(token);
      setReminder({ date, areaId: schedule.area_id, pickups });
    };
    check();
    // iOS often resumes the existing app instead of loading it again.
    window.addEventListener("pageshow", check);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [schedule, enabled]);

  useEffect(() => {
    const element = dialog.current;
    if (!element || !reminder) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [reminder]);

  if (!reminder) return null;
  return (
    <dialog
      ref={dialog}
      className="pickup-reminder"
      aria-labelledby="pickup-reminder-title"
      aria-describedby="pickup-reminder-note"
      onCancel={() => setReminder(null)}
    >
      <span className="eyebrow">{t("TODAY’S COLLECTION", "本日の収集")}</span>
      <h2 id="pickup-reminder-title">
        {t("Today is collection day", "今日はごみの収集日です")}
      </h2>
      <ul>
        {reminder.pickups.map((c) => {
          const Icon = icons[categories.indexOf(c)];
          return (
            <li key={c.id} style={{ color: c.color }}>
              <Icon size={24} aria-hidden="true" />
              <strong>{ja ? c.ja : c.en}</strong>
            </li>
          );
        })}
      </ul>
      <p id="pickup-reminder-note">
        {t(
          "Put your waste out by 7 am. If that time has passed, check whether collection has already taken place.",
          "朝7時までに出してください。時間を過ぎている場合は、収集が済んでいないかご確認ください。",
        )}
      </p>
      <button className="primary-button" onClick={() => setReminder(null)}>
        {t("Got it", "確認しました")}
      </button>
    </dialog>
  );
}
