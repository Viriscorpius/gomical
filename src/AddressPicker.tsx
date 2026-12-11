import { useState } from "react";
import { MapPin, X } from "lucide-react";
import {
  addresses,
  getAddress,
  searchAddresses,
  sourceRowCount,
  type Address,
} from "./data";

export function AddressPicker({
  current,
  ja,
  onSave,
  onClose,
}: {
  current: Address;
  ja: boolean;
  onSave: (address: Address) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(current),
    [query, setQuery] = useState("");
  const t = (en: string, jp: string) => (ja ? jp : en);
  const neighbourhoods = [
    ...new Map(addresses.map((a) => [a.neighbourhood_ja, a])).values(),
  ];
  const candidates = addresses.filter(
    (a) => a.neighbourhood_ja === draft.neighbourhood_ja,
  );
  const matches = searchAddresses(query);
  const choose = (address: Address) => {
    setDraft(address);
    setQuery("");
  };
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="address-title"
        className="modal address-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="modal-close icon-button"
          aria-label={t("Close", "閉じる")}
          onClick={onClose}
        >
          <X size={20} />
        </button>
        <MapPin className="modal-symbol" />
        <h2 id="address-title">
          {t("Your collection area", "収集エリアを選択")}
        </h2>
        <p>
          {t(
            "Choose your neighbourhood and chome. For Shimmachi, select the shopping-street side.",
            "町名・丁目を選択してください。新町は商店街の東西の選択が必要です。",
          )}
        </p>
        <label className="field">
          {t("Search or paste a Daito address", "大東市の住所で検索")}
          <input
            className="address-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(
              "e.g. 大東市諸福3丁目 or Morofuku",
              "例：大東市諸福3丁目",
            )}
            autoComplete="off"
          />
        </label>
        {query && (
          <div className="address-results" aria-live="polite">
            {matches.length ? (
              matches.map((a) => (
                <button key={a.id} onClick={() => choose(a)}>
                  <strong>{a.label_ja}</strong>
                  <span>
                    {a.label_en}
                    {a.status === "unverified"
                      ? " · " + t("Not verified", "未確認")
                      : ""}
                  </span>
                </button>
              ))
            ) : (
              <p>
                {t(
                  "No matching Daito address. Use the selectors below; other municipalities are not supported.",
                  "一致する大東市の住所がありません。下の選択欄をご利用ください。他の市町村は未対応です。",
                )}
              </p>
            )}
          </div>
        )}
        <label className="field">
          {t("Prefecture", "都道府県")}
          <select value="osaka" onChange={() => {}}>
            <option value="osaka">Osaka / 大阪府</option>
          </select>
        </label>
        <label className="field">
          {t("Municipality", "市区町村")}
          <select value="daito" onChange={() => {}}>
            <option value="daito">Daito City / 大東市</option>
          </select>
        </label>
        <label className="field">
          {t("Neighbourhood", "町名")}
          <select
            value={draft.neighbourhood_ja}
            onChange={(e) =>
              setDraft(
                addresses.find((a) => a.neighbourhood_ja === e.target.value)!,
              )
            }
          >
            {neighbourhoods.map((a) => (
              <option key={a.neighbourhood_ja} value={a.neighbourhood_ja}>
                {a.neighbourhood_ja} / {a.neighbourhood_en}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {draft.sector
            ? t("Shopping-street side (required)", "商店街の東西（必須）")
            : t("Chome / locality", "丁目・地区")}
          <select
            value={draft.id}
            onChange={(e) => setDraft(getAddress(e.target.value))}
          >
            {candidates.map((a) => (
              <option value={a.id} key={a.id}>
                {a.sector
                  ? a.sector === "west"
                    ? t("West side", "西側")
                    : t("East side", "東側")
                  : a.chome
                    ? `${a.chome}丁目 / ${a.chome}-chome`
                    : t("Whole neighbourhood · no chome", "町内全域・丁目なし")}
              </option>
            ))}
          </select>
        </label>
        <div className="notice">
          {draft.status === "unverified"
            ? t(
                "No explicit household-calendar row for this address. All dates will be marked unverified. Contact Daito City: 072-870-9265.",
                "この住所に対応する家庭ごみカレンダーの行は未確認です。全日未確認として表示します。大東市環境室：072-870-9265。",
              )
            : draft.sector
              ? t(
                  "Select the correct side of the shopping street. Your house number alone is not used to guess the boundary.",
                  "商店街のどちら側かをご確認ください。番地から境界を推測しません。",
                )
              : t(
                  `${sourceRowCount} official collection rows covered. No house number needed.`,
                  "公式カレンダーの57収集区域に対応。番地の入力は不要です。",
                )}
        </div>
        <button className="primary-button" onClick={() => onSave(draft)}>
          {t("Use this address", "この住所で表示")}
        </button>
      </section>
    </div>
  );
}
