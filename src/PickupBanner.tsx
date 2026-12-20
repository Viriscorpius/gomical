import { useRef, useState, type TouchEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Leaf,
  Recycle,
  ShieldCheck,
} from "lucide-react";
import { categories, type CategoryId, type Schedule } from "./model";

export function PickupBanner({
  schedule,
  today,
  selected,
  ja,
}: {
  schedule: Schedule;
  today: string;
  selected: CategoryId[];
  ja: boolean;
}) {
  const [slide, setSlide] = useState<0 | 1>(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const t = (en: string, jp: string) => (ja ? jp : en);
  const labelDate = (date: string) =>
    new Intl.DateTimeFormat(ja ? "ja-JP" : "en-GB", {
      timeZone: "Asia/Tokyo",
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(new Date(date + "T12:00:00+09:00"));
  const pickups = (date: string, enabled: CategoryId[]) =>
    categories
      .filter(
        (category) =>
          enabled.includes(category.id) &&
          schedule.records.some(
            (record) =>
              record.date === date && record.category_id === category.id,
          ),
      )
      .map((category) => (ja ? category.ja : category.en))
      .join(" + ");
  const todayPickups = pickups(
    today,
    categories.map((category) => category.id),
  );
  const todayCovered =
    schedule.coverage &&
    today >= schedule.coverage.start &&
    today <= schedule.coverage.end;
  const nextDate = schedule.records
    .filter(
      (record) => record.date > today && selected.includes(record.category_id),
    )
    .map((record) => record.date)
    .sort()[0];
  const slides = [
    {
      label: t("TODAY", "今日"),
      title:
        todayPickups ||
        (todayCovered
          ? t("No collection today", "今日は収集なし")
          : t("Today’s schedule is unverified", "今日の予定は未確認")),
      detail: labelDate(today),
      hasPickup: Boolean(todayPickups),
    },
    {
      label: t("UP NEXT", "次回の収集"),
      title: nextDate
        ? pickups(nextDate, selected)
        : t("No upcoming pickup to show", "表示できる次回の収集はありません"),
      detail: nextDate
        ? labelDate(nextDate)
        : t(
            "Check your category filters and reviewed dates.",
            "表示する種類と確認済みの期間をご確認ください。",
          ),
      hasPickup: Boolean(nextDate),
    },
  ];

  function finishSwipe(event: TouchEvent) {
    const start = touch.current;
    touch.current = null;
    const end = event.changedTouches[0];
    if (!start || !end) return;
    const dx = end.clientX - start.x;
    const dy = end.clientY - start.y;
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.3)
      setSlide(dx < 0 ? 1 : 0);
  }

  return (
    <section
      className="overview"
      aria-label={t("Collection banner", "収集案内")}
    >
      <div
        className="pickup-banner"
        onTouchStart={(event) => {
          const point = event.touches[0];
          touch.current =
            event.touches.length === 1
              ? { x: point.clientX, y: point.clientY }
              : null;
        }}
        onTouchEnd={finishSwipe}
        onTouchCancel={() => {
          touch.current = null;
        }}
      >
        <div
          className="pickup-banner-track"
          style={{ transform: `translateX(-${slide * 100}%)` }}
        >
          {slides.map(({ label, title, detail, hasPickup }, index) => (
            <div
              className="next-card"
              key={index}
              aria-hidden={slide !== index}
            >
              <div className="next-copy">
                <span className="pill">
                  <span />
                  {label}
                </span>
                <h2>{title}</h2>
                <p>{detail}</p>
                {hasPickup && (
                  <div className="next-foot">
                    <ShieldCheck size={15} />
                    {t(
                      "Calculated from reviewed official rules · put out by 7 am",
                      "公式ルールから計算・朝7時までに出してください",
                    )}
                  </div>
                )}
              </div>
              <div className="hero-art" aria-hidden="true">
                <div className="art-orbit orbit-one" />
                <div className="art-orbit orbit-two" />
                <Leaf className="leaf-one" />
                <Leaf className="leaf-two" />
                <div className="bin-handle" />
                <div className="bin-lid" />
                <div className="bin">
                  <Recycle size={54} />
                  <div className="bin-lines" />
                </div>
                <div className="bin-wheel w1" />
                <div className="bin-wheel w2" />
                <span className="spark s1">✦</span>
                <span className="spark s2">✧</span>
              </div>
            </div>
          ))}
        </div>
        <div className="pickup-banner-controls">
          <button
            type="button"
            aria-label={t("Show Today", "今日を表示")}
            aria-disabled={slide === 0}
            onClick={() => setSlide(0)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={t("Show Up next", "次回の収集を表示")}
            aria-disabled={slide === 1}
            onClick={() => setSlide(1)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
        <span className="sr-only" aria-live="polite">
          {slides[slide].label}: {slides[slide].title}
        </span>
      </div>
    </section>
  );
}
