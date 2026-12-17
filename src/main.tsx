import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Globe,
  LayoutList,
  Leaf,
  MapPin,
  Moon,
  Package,
  Plug,
  Recycle,
  ShieldCheck,
  Sun,
  Trash2,
  Wine,
  X,
  Info,
  ExternalLink,
  Milk,
} from "lucide-react";
import {
  areaId,
  categories,
  filteredDates,
  japanToday,
  monthDays,
  csv,
  type CategoryId,
  type Schedule,
} from "./model";
import { loadSchedule, readPreference, savePreference } from "./storage";
import { AddressPicker } from "./AddressPicker";
import { LargeGarbageGuide } from "./LargeGarbageGuide";
import { PwaControls } from "./PwaControls";
import { DailyPickupReminder } from "./DailyPickupReminder";
import { CollectionAlerts } from "./CollectionAlerts";
import {
  bundledSchedule,
  defaultAddress,
  getAddress,
  type Address,
} from "./data";
import "./styles.css";
const icons = [Trash2, Package, Milk, Wine, Plug];
export function App() {
  const [ja, setJa] = useState(false),
    [dark, setDark] = useState(false),
    [view, setView] = useState<"table" | "calendar">("calendar"),
    [month, setMonth] = useState(japanToday().slice(0, 7)),
    [selected, setSelected] = useState<CategoryId[]>(
      categories.map((c) => c.id),
    ),
    [empty, setEmpty] = useState(true),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [addressOpen, setAddressOpen] = useState(false),
    [sourceOpen, setSourceOpen] = useState(false),
    [dateFiltersOpen, setDateFiltersOpen] = useState(false),
    [chosenAddress, setChosenAddress] = useState(defaultAddress),
    [loadedSchedule, setSchedule] = useState(bundledSchedule(areaId)),
    [scheduleReadyId, setScheduleReadyId] = useState(""),
    [offline, setOffline] = useState(false),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const schedule =
    loadedSchedule.area_id === chosenAddress.id
      ? loadedSchedule
      : bundledSchedule(chosenAddress.id);
  const t = (en: string, jp: string) => (ja ? jp : en),
    today = japanToday();
  useEffect(() => {
    Promise.all([
      readPreference("ja", false),
      readPreference("dark", false),
      readPreference<CategoryId[]>(
        "selected",
        categories.map((c) => c.id),
      ),
      readPreference("address", areaId),
    ])
      .then(([j, d, c, a]) => {
        setChosenAddress(getAddress(a));
        setJa(j);
        setDark(d);
        setSelected(c);
        setReady(true);
      })
      .catch(() => {
        setReady(true);
        setError("Local preferences are unavailable.");
      });
    const online = () => setOffline(!navigator.onLine);
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
    };
  }, []);
  useEffect(() => {
    let cancelled = false;
    setScheduleReadyId("");
    setSchedule(bundledSchedule(chosenAddress.id));
    loadSchedule(chosenAddress.id)
      .then((result) => {
        if (!cancelled) {
          setSchedule(result.schedule);
          setOffline(result.offline);
          setScheduleReadyId(chosenAddress.id);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setScheduleReadyId(chosenAddress.id);
          setError(
            t(
              "Storage unavailable; showing the bundled schedule.",
              "保存機能を利用できないため、同梱の予定を表示しています。",
            ),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [chosenAddress.id]);
  const chooseAddress = (address: Address) => {
    setChosenAddress(address);
    setAddressOpen(false);
    setError("");
    void savePreference("address", address.id).catch(() =>
      setError(t("Could not save address.", "住所を保存できませんでした。")),
    );
  };
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.lang = ja ? "ja" : "en";
    if (ready) {
      void Promise.all([
        savePreference("ja", ja),
        savePreference("dark", dark),
        savePreference("selected", selected),
      ]).catch(() =>
        setError(
          t("Could not save preferences.", "設定を保存できませんでした。"),
        ),
      );
    }
  }, [ja, dark, selected, ready]);
  useEffect(() => {
    if (!addressOpen && !sourceOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button,a[href],select,input,[tabindex="0"]',
        ) || [],
      );
    focusable()[0]?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAddressOpen(false);
        setSourceOpen(false);
      }
      if (event.key === "Tab") {
        const items = focusable(),
          first = items[0],
          last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = scroll;
      previous?.focus();
    };
  }, [addressOpen, sourceOpen]);
  const dates = filteredDates(schedule, month, start, end, selected, empty),
    locale = ja ? "ja-JP" : "en-GB";
  const dateLabel = (d: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, options).format(
      new Date(d + "T12:00:00+09:00"),
    );
  const upcoming = schedule.records
    .filter((r) => r.date >= today && selected.includes(r.category_id))
    .sort((a, b) => a.date.localeCompare(b.date));
  const next = upcoming[0],
    nextCats = categories.filter((c) =>
      upcoming.some((r) => r.date === next?.date && r.category_id === c.id),
    );
  const covered = (d: string) =>
    schedule.coverage &&
    d >= schedule.coverage.start &&
    d <= schedule.coverage.end;
  const toggle = (id: CategoryId) =>
    setSelected((v) =>
      v.includes(id) ? v.filter((c) => c !== id) : [...v, id],
    );
  const shift = (offset: number) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + offset, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };
  const exportCsv = () => {
    const url = URL.createObjectURL(
      new Blob([csv(schedule, dates, selected)], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `gomical-${chosenAddress.id}-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const monthLabel = dateLabel(month + "-01", {
    month: "long",
    year: "numeric",
  });
  return (
    <div className="app-shell">
      <DailyPickupReminder
        schedule={schedule}
        ja={ja}
        enabled={
          ready &&
          scheduleReadyId === chosenAddress.id &&
          !addressOpen &&
          !sourceOpen
        }
      />
      <header className="topbar">
        <a
          className="brand"
          href={
            window.location.protocol === "file:"
              ? window.location.href
              : import.meta.env.BASE_URL
          }
          aria-label="GomiCal home"
        >
          <span className="brand-mark">
            <Recycle size={23} />
          </span>
          Gomi<span>Cal</span>
          <small>暮らしを、すっきり。</small>
        </a>
        <div className="top-actions">
          <span className="local-badge">
            <span />{" "}
            {t("Made for your neighbourhood", "あなたの街のカレンダー")}
          </span>
          <button className="language" onClick={() => setJa(!ja)}>
            <Globe size={16} />
            {ja ? "English" : "日本語"}
          </button>
          <button
            className="icon-button"
            aria-label={t("Toggle dark mode", "ダークモード切り替え")}
            onClick={() => setDark(!dark)}
          >
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
        </div>
      </header>
      <main>
        <PwaControls ja={ja} />
        <div className="page-heading">
          <div>
            <div className="eyebrow">YOUR NEIGHBOURHOOD, A LITTLE GREENER</div>
            <h1>
              {t("A good day to take it out.", "ごみ出しを、もっと気軽に。")}
            </h1>
            <p>
              {t(
                "Your local collection schedule. One less thing to remember.",
                "地域のごみ収集予定を、ひと目で。毎日を少し、すっきりと。",
              )}
            </p>
          </div>
          <button
            className="address-button"
            onClick={() => setAddressOpen(true)}
          >
            <span className="address-icon">
              <MapPin size={20} />
            </span>
            <span>
              <small>{t("YOUR COLLECTION AREA", "収集エリア")}</small>
              <strong>
                {t(chosenAddress.label_en, chosenAddress.label_ja)}
              </strong>
              <em>{t("Daito City, Osaka", "大阪府 大東市")}</em>
            </span>
            <ChevronDown size={17} />
          </button>
        </div>
        {(offline || error) && (
          <div className="notice">
            {error ||
              t(
                "Offline or server unavailable · showing the locally saved schedule.",
                "オフライン・接続不可：保存済みの予定を表示しています。",
              )}
          </div>
        )}
        <section className="overview">
          <div className="next-card">
            <div className="next-copy">
              <span className="pill">
                <span />
                {t("UP NEXT", "次回の収集")}
              </span>
              <h2>
                {next
                  ? nextCats.map((c) => (ja ? c.ja : c.en)).join(" + ")
                  : t("A little checking first.", "正確な予定を確認中。")}
              </h2>
              <p>
                {next
                  ? dateLabel(next.date, {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })
                  : t(
                      "Your next pickup will appear once exact dates are verified.",
                      "公式資料で日付を確認でき次第、次回の収集を表示します。",
                    )}
              </p>
              <div className="next-foot">
                <ShieldCheck size={15} />
                {next
                  ? t(
                      "Calculated from reviewed official rules · put out by 7 am",
                      "公式ルールから計算・朝7時までに出してください",
                    )
                  : t(
                      "Only confirmed dates. Always.",
                      "確認済みの日付だけを表示します。",
                    )}
              </div>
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
        </section>
        <section className="categories-section">
          <div className="section-mini">
            <h2>{t("Know what goes out", "種類ごとの収集予定")}</h2>
            <span>
              {t(
                "Select categories to filter your calendar",
                "表示する種類を選択",
              )}
            </span>
          </div>
          <div className="category-grid">
            {categories.map((c, i) => {
              const Icon = icons[i],
                n = schedule.records
                  .filter((r) => r.category_id === c.id && r.date >= today)
                  .sort((a, b) => a.date.localeCompare(b.date))[0];
              return (
                <button
                  key={c.id}
                  aria-pressed={selected.includes(c.id)}
                  aria-label={ja ? c.ja : c.en}
                  title={ja ? c.ja : c.en}
                  className={
                    "category-card " + (!selected.includes(c.id) ? "muted" : "")
                  }
                  style={
                    {
                      "--category": c.color,
                      "--tint": c.tint,
                    } as React.CSSProperties
                  }
                  onClick={() => toggle(c.id)}
                >
                  <div className="category-top">
                    <span className="category-icon">
                      <Icon size={22} />
                    </span>
                    <span className="checkbox">
                      {selected.includes(c.id) && <Check size={12} />}
                    </span>
                  </div>
                  <span className="category-mobile-label" aria-hidden="true">
                    {ja
                      ? ["一般", "プラ", "PET", "缶・びん", "小物"][i]
                      : ["General", "Plastic", "PET", "Cans", "Other"][i]}
                  </span>
                  <strong>{ja ? c.ja : c.en}</strong>
                  <span className="category-ja">{ja ? c.en : c.ja}</span>
                  <span className="category-next">
                    {n
                      ? dateLabel(n.date, {
                          month: "short",
                          day: "numeric",
                          weekday: "short",
                        })
                      : t("Next date awaiting verification", "次回：確認待ち")}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
        <section className="schedule-panel">
          {!schedule.coverage && (
            <div className="notice">
              {t(
                "No verified household schedule for this address. Contact Daito City Environment Office: 072-870-9265.",
                "この住所の家庭ごみ収集予定は未確認です。大東市環境室（072-870-9265）へご確認ください。",
              )}
            </div>
          )}
          {schedule.coverage &&
            (month < schedule.coverage.start.slice(0, 7) ||
              month > schedule.coverage.end.slice(0, 7)) && (
              <div className="notice">
                {t(
                  "This month is outside the reviewed calendar. Dates are unknown; next-year rules have not been assumed.",
                  "この月は確認済みカレンダーの対象外です。日付は未確認で、翌年度のルールは推測しません。",
                )}{" "}
                <button
                  className="source-link"
                  onClick={() => setMonth(schedule.coverage!.start.slice(0, 7))}
                >
                  {t("Go to covered year", "対象年度に戻る")}
                </button>
              </div>
            )}
          <div className="schedule-heading">
            <div>
              <h2>{t("Your collection calendar", "ごみ収集カレンダー")}</h2>
              <p>
                {t(
                  "A clearer week starts here.",
                  "予定がわかると、毎日がちょっと楽に。",
                )}
              </p>
            </div>
            <div className="view-toggle">
              <button
                className={view === "table" ? "active" : ""}
                onClick={() => setView("table")}
              >
                <LayoutList size={16} />
                {t("Table", "一覧")}
              </button>
              <button
                className={view === "calendar" ? "active" : ""}
                onClick={() => setView("calendar")}
              >
                <CalendarDays size={16} />
                {t("Calendar", "月間")}
              </button>
            </div>
          </div>
          <div className="toolbar">
            <div className="month-nav">
              <button
                className="icon-button"
                aria-label={t("Previous month", "前月")}
                onClick={() => shift(-1)}
              >
                <ChevronLeft size={18} />
              </button>
              <label className="month-picker">
                <strong>{monthLabel}</strong>
                <input
                  aria-label={t("Select month", "月を選択")}
                  type="month"
                  value={month}
                  onChange={(e) => e.target.value && setMonth(e.target.value)}
                />
                <ChevronDown size={14} />
              </label>
              <button
                className="icon-button"
                aria-label={t("Next month", "翌月")}
                onClick={() => shift(1)}
              >
                <ChevronRight size={18} />
              </button>
              <button
                className="today-button"
                onClick={() => {
                  setMonth(today.slice(0, 7));
                  setStart("");
                  setEnd("");
                }}
              >
                {t("Today", "今日")}
              </button>
            </div>
            <button
              className="date-filter-toggle"
              aria-expanded={dateFiltersOpen || Boolean(start || end)}
              aria-controls="date-range"
              onClick={() => setDateFiltersOpen(!dateFiltersOpen)}
            >
              {t("Dates", "期間")}
            </button>
            <div
              id="date-range"
              className={
                "date-range " +
                (dateFiltersOpen || start || end ? "is-open" : "")
              }
            >
              <CalendarDays size={15} />
              <input
                aria-label={t("Start date", "開始日")}
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
              <span>—</span>
              <input
                aria-label={t("End date", "終了日")}
                type="date"
                value={end}
                min={start}
                onChange={(e) => setEnd(e.target.value)}
              />
              {(start || end) && (
                <button
                  aria-label="Clear date range"
                  onClick={() => {
                    setStart("");
                    setEnd("");
                  }}
                >
                  <X size={13} />
                </button>
              )}
            </div>
            <button className="export-button" onClick={exportCsv}>
              <Download size={15} />
              {t("Export CSV", "CSV出力")}
            </button>
          </div>
          {start && end && start > end && (
            <div className="notice">
              {t(
                "The end date must be on or after the start date.",
                "終了日は開始日以降を選択してください。",
              )}
            </div>
          )}
          {view === "table" ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{t("DATE", "日付")}</th>
                    {categories
                      .filter((c) => selected.includes(c.id))
                      .map((c) => (
                        <th key={c.id}>
                          <span
                            className="dot"
                            style={{ background: c.color }}
                          />
                          {ja ? c.ja : c.short}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody>
                  {dates.map((d) => (
                    <tr key={d} className={d === today ? "today-row" : ""}>
                      <td>
                        <span className="date-day">
                          {dateLabel(d, { day: "2-digit" })}
                        </span>
                        <span className="weekday">
                          {dateLabel(d, { weekday: "short" })}
                        </span>
                        {d === today && (
                          <span className="today-tag">
                            {t("Today", "今日")}
                          </span>
                        )}
                      </td>
                      {categories
                        .filter((c) => selected.includes(c.id))
                        .map((c) => (
                          <td key={c.id}>
                            {schedule.records.some(
                              (r) => r.date === d && r.category_id === c.id,
                            ) ? (
                              <span
                                className="pickup-check"
                                style={{ background: c.tint, color: c.color }}
                                title={t(
                                  "Source-based date; see verification details for calculation method",
                                  "公式ルールからの計算日。計算方法は確認状況をご覧ください。",
                                )}
                              >
                                <Check size={17} />
                              </span>
                            ) : (
                              <span
                                className="dash"
                                title={
                                  covered(d)
                                    ? t("No collection", "収集なし")
                                    : t("Not verified", "未確認")
                                }
                              >
                                {covered(d) ? "·" : "—"}
                              </span>
                            )}
                          </td>
                        ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {dates.length === 0 && (
                <div className="empty-state">
                  <CalendarDays size={28} />
                  <h3>
                    {t(
                      "No verified pickups in this selection",
                      "条件に一致する確認済みの収集日はありません",
                    )}
                  </h3>
                  <p>
                    {t(
                      "Try another month, adjust the filters, or show all days.",
                      "月や条件を変更するか、すべての日を表示してください。",
                    )}
                  </p>
                  <button
                    onClick={() => {
                      setEmpty(true);
                      setSelected(categories.map((c) => c.id));
                      setStart("");
                      setEnd("");
                    }}
                  >
                    {t("Reset filters", "条件をリセット")}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="calendar-scroll">
              <div className="calendar-grid">
                {(ja
                  ? ["日", "月", "火", "水", "木", "金", "土"]
                  : ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"]
                ).map((d) => (
                  <div className="calendar-weekday" key={d}>
                    {d}
                  </div>
                ))}
                {Array.from(
                  { length: new Date(month + "-01T12:00:00").getDay() },
                  (_, i) => (
                    <div key={"pad" + i} className="calendar-pad" />
                  ),
                )}
                {monthDays(month).map((d) => (
                  <div
                    key={d}
                    className={
                      "calendar-day " +
                      (d === today ? "calendar-today " : "") +
                      (!dates.includes(d) ? "outside" : "")
                    }
                  >
                    <span>{Number(d.slice(-2))}</span>
                    <div className="calendar-pickups">
                      {dates.includes(d) &&
                        categories
                          .filter(
                            (c) =>
                              selected.includes(c.id) &&
                              schedule.records.some(
                                (r) => r.date === d && r.category_id === c.id,
                              ),
                          )
                          .map((c) => {
                            const Icon = icons[categories.indexOf(c)];
                            const label = ja ? c.ja : c.en;
                            return (
                              <div
                                className="calendar-event"
                                key={c.id}
                                role="img"
                                aria-label={label}
                                title={label}
                                style={{ color: c.color, background: c.tint }}
                              >
                                <Icon
                                  className="calendar-pickup-icon"
                                  size={13}
                                  aria-hidden="true"
                                />
                                <span className="calendar-event-label">
                                  {ja ? c.ja : c.short}
                                </span>
                              </div>
                            );
                          })}
                    </div>
                    {dates.includes(d) && !covered(d) && (
                      <small title={t("Unverified", "未確認")}>
                        <span className="calendar-unknown-label">
                          {t("Unverified", "未確認")}
                        </span>
                        <span
                          className="calendar-unknown-icon"
                          aria-hidden="true"
                        >
                          ?
                        </span>
                      </small>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          {
            <div className="schedule-notice">
              <Info size={16} />
              <span>
                {schedule.verified_at
                  ? t(
                      "Dates calculated from official rules, including New Year exceptions. They are not individually confirmed by the city.",
                      "日付は年末年始の例外を含む公式ルールから計算しています。市が各日付を個別に確認したものではありません。",
                    )
                  : t(
                      "Exact dates are not verified yet. A dash means unknown, not “no collection”.",
                      "収集日は未確認です。「—」は収集なしではなく、未確認を表します。",
                    )}
              </span>
            </div>
          }
          <div className="coverage-strip">
            <span>
              {t(
                "Daito City · 57 official collection areas",
                "大東市・公式57収集区域",
              )}
            </span>
            <span>
              {t(
                "Reviewed coverage: 1 Apr 2026 – 31 Mar 2027",
                "確認対象期間：2026年4月1日～2027年3月31日",
              )}
            </span>
          </div>
          <div className="table-footer">
            <label>
              <input
                type="checkbox"
                checked={empty}
                onChange={(e) => setEmpty(e.target.checked)}
              />
              {t("Show days without collections", "収集のない日も表示")}
            </label>
            <span>
              <span className="legend-check">✓</span>
              {t("Source-based pickup", "公式ルールに基づく収集日")}
              <span className="legend-dash">—</span>
              {t("Unverified", "未確認")}
              <span className="legend-dash">·</span>
              {t("No collection", "収集なし")}
            </span>
          </div>
        </section>
        <div className="verification-card verification-compact">
          <ShieldCheck size={16} aria-hidden="true" />
          <span
            className={
              "status " + (schedule.status === "verified" ? "verified" : "")
            }
          >
            {schedule.status === "verified"
              ? t("Official rules reviewed", "公式ルール確認済み")
              : t("Verification pending", "日付を確認中")}
          </span>
          <button className="source-link" onClick={() => setSourceOpen(true)}>
            {t("View source & verification", "出典・確認状況を見る")}
            <ArrowUpRight size={16} />
          </button>
        </div>
        <LargeGarbageGuide ja={ja} />
        <CollectionAlerts
          areaId={chosenAddress.id}
          ja={ja}
          covered={Boolean(schedule.coverage)}
          ready={ready && scheduleReadyId === chosenAddress.id}
        />
        <div className="bottom-note">
          <Leaf size={18} />
          <span>
            {t(
              "Small habits. A cleaner neighbourhood.",
              "小さな習慣から、きれいな街へ。",
            )}
          </span>
          <a href={schedule.source_url} target="_blank" rel="noreferrer">
            {t("Daito City official guidance", "大東市の公式案内")}
            <ExternalLink size={13} />
          </a>
        </div>
      </main>
      <footer>
        <span className="footer-brand">
          GomiCal <span>ごみカレンダー</span>
        </span>
        <span>
          {t(
            "Thoughtfully local. Responsibly sourced.",
            "地域に寄り添い、確かな出典を。",
          )}
        </span>
        <span>大阪府 · 大東市</span>
      </footer>
      {addressOpen && (
        <AddressPicker
          current={chosenAddress}
          ja={ja}
          onSave={chooseAddress}
          onClose={() => setAddressOpen(false)}
        />
      )}
      {sourceOpen && (
        <div className="modal-backdrop" onClick={() => setSourceOpen(false)}>
          <section
            className="modal source-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="source-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close icon-button"
              aria-label="Close"
              onClick={() => setSourceOpen(false)}
            >
              <X size={20} />
            </button>
            <ShieldCheck className="modal-symbol" />
            <h2 id="source-title">
              {t("Source & verification", "出典・確認状況")}
            </h2>
            <p>
              {t(
                "Checkmarks include dates calculated from reviewed official rules. Only dates explicitly printed in the PDF, including January changes, have individually verified status.",
                "チェック印には公式ルールから計算した日付を含みます。PDFに明記された年末年始の境界日・1月の変更日のみ、個別確認済みとして保存しています。",
              )}
            </p>
            <dl>
              <dt>{t("Publisher", "発行元")}</dt>
              <dd>大東市 環境室</dd>
              <dt>{t("Source page updated", "公式ページ更新日")}</dt>
              <dd>{schedule.page_updated_at}</dd>
              <dt>{t("Schedule verification", "日付の照合")}</dt>
              <dd>{schedule.verified_at || t("Pending review", "確認待ち")}</dd>
              <dt>{t("Collection area in source", "公式資料の収集区域")}</dt>
              <dd>
                {schedule.source_row || t("No explicit row", "該当行なし")}
              </dd>
              <dt>{t("Source PDF page", "PDFページ")}</dt>
              <dd>{schedule.source_page || "—"}</dd>
              <dt>{t("Version", "バージョン")}</dt>
              <dd>{schedule.version_id || "—"}</dd>
            </dl>
            <div className="notice">
              {ja
                ? schedule.source_page
                  ? `PDFの${schedule.source_page}ページ目、「${schedule.source_row}」の行に基づいています。通常日は公式ルールから計算し、年末年始の境界日と1月の変更日を適用しています。悪天候による変更は公式ページでご確認ください。`
                  : "この住所の家庭ごみの収集予定は未確認です。大東市環境室（072-870-9265）へご確認ください。"
                : schedule.note}
            </div>
            {schedule.rules && (
              <dl className="rule-details">
                {categories.map((c) => (
                  <React.Fragment key={c.id}>
                    <dt>{ja ? c.ja : c.en}</dt>
                    <dd>
                      {schedule.rules?.[c.id]?.source_rule}
                      {c.id === "small" ? " · 5・7・9・11・2月" : ""}
                    </dd>
                  </React.Fragment>
                ))}
              </dl>
            )}
            <a
              className="primary-button"
              href={
                schedule.pdf_url +
                (schedule.source_page ? "#page=" + schedule.source_page : "")
              }
              target="_blank"
              rel="noreferrer"
            >
              {t("Open official PDF", "公式PDFを開く")}
              <ExternalLink size={15} />
            </a>
            <a
              className="source-link"
              href={schedule.source_url}
              target="_blank"
              rel="noreferrer"
            >
              {t("Official collection page", "公式収集ページ")}
              <ArrowUpRight size={15} />
            </a>
          </section>
        </div>
      )}
    </div>
  );
}
const appRoot = document.getElementById("root");
if (appRoot)
  createRoot(appRoot).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
