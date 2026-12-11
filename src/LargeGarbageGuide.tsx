import { useState } from "react";
import { ArrowUpRight, ChevronDown, Package } from "lucide-react";

const source = "https://www.city.daito.lg.jp/soshiki/17/2164.html";

export function LargeGarbageGuide({ ja }: { ja: boolean }) {
  const [open, setOpen] = useState(false);
  const t = (en: string, jp: string) => (ja ? jp : en);
  return (
    <section className="large-garbage-guide">
      <button
        className="large-garbage-toggle"
        aria-expanded={open}
        aria-controls="large-garbage-content"
        onClick={() => setOpen(!open)}
      >
        <Package size={23} aria-hidden="true" />
        <span>
          <strong>
            {t("Large garbage: steps & costs", "粗大ごみの出し方・料金")}
          </strong>
          <small>
            {t(
              "Book a pickup, pay the fee, then put it out.",
              "予約・支払い・収集日までの準備を確認。",
            )}
          </small>
        </span>
        <ChevronDown
          size={20}
          className={open ? "expanded" : ""}
          aria-hidden="true"
        />
      </button>
      <div id="large-garbage-content" hidden={!open}>
        <div className="large-garbage-content">
          <h2>{t("Cost per item", "1点あたりの手数料")}</h2>
          <p>
            {t(
              "Measure height + width + depth before booking.",
              "申込み前に高さ・幅・奥行を測り、3辺の合計を確認してください。",
            )}
          </p>
          <dl className="large-garbage-fees">
            <div>
              <dt>
                {t(
                  "Longest side / diameter ≤ 30 cm",
                  "最大の辺（直径）が30cm以下",
                )}
              </dt>
              <dd>{t("Free", "無料")}</dd>
            </div>
            <div>
              <dt>
                {t(
                  "Longest side > 30 cm; three sides total < 3 m",
                  "最大の辺が30cm超、3辺の合計が3m未満",
                )}
              </dt>
              <dd>¥300</dd>
            </div>
            <div>
              <dt>{t("Three sides total ≥ 3 m", "3辺の合計が3m以上")}</dt>
              <dd>¥600</dd>
            </div>
          </dl>
          <ol className="large-garbage-steps">
            <li>
              <h3>{t("Book a collection", "収集を申し込む")}</h3>
              <p>
                {t(
                  "Up to 10 items per booking. Reserve online anytime, or call ",
                  "1回10点まで。24時間受付のネット予約、または電話 ",
                )}
                <a href="tel:0728705381">072-870-5381</a>
                {t(
                  " (Mon–Fri, 9 am–5 pm, including public holidays). Have your item sizes, quantities, address and pickup location ready.",
                  "（月～金曜9時～17時、祝日も受付）。品目・数量・大きさ・住所・ごみを出す場所をお伝えください。",
                )}
              </p>
              <a
                href="https://s-kantan.com/kankyo-daito-u/"
                target="_blank"
                rel="noreferrer"
              >
                {t("Book online", "ネットで予約する")}{" "}
                <ArrowUpRight size={14} />
              </a>
            </li>
            <li>
              <h3>{t("Pay the confirmed fee", "確定した手数料を支払う")}</h3>
              <p>
                {t(
                  "Buy ¥300 disposal stickers after booking: one for ¥300, two for ¥600. Keep the backing until collection. Online bookings also offer cashless payment.",
                  "予約で料金が確定してから300円の処理券を購入（600円なら2枚）。台紙は収集終了まで保管してください。ネット予約はキャッシュレス決済も選べます。",
                )}
              </p>
              <a
                href="https://www.city.daito.lg.jp/soshiki/17/43078.html"
                target="_blank"
                rel="noreferrer"
              >
                {t("Find sticker retailers", "処理券の販売店を見る")}{" "}
                <ArrowUpRight size={14} />
              </a>
            </li>
            <li>
              <h3>
                {t(
                  "Label each item and put it out by 7 am",
                  "各品目に表示し、当日朝7時までに出す",
                )}
              </h3>
              <p>
                {t(
                  "Write the collection date, booking number and name on each sticker. For cashless payments or free items, attach a paper label with the same details. Place items at the designated location on collection day.",
                  "処理券に収集日・受付番号・氏名を書き、品目ごとに貼ります。キャッシュレス決済・無料品目は同じ内容を書いた紙を貼ってください。収集日当日の朝7時までに指定場所へ出してください。",
                )}
              </p>
            </li>
          </ol>
          <p className="large-garbage-source">
            {t(
              "11 or more items? See the city’s bulk-disposal options. Guidance updated 25 June 2026; checked 9 December 2026.",
              "11点以上は市の大量ごみの案内をご確認ください。公式更新日：2026年6月25日／確認日：2026年12月9日。",
            )}{" "}
            <a href={source} target="_blank" rel="noreferrer">
              {t("Daito City official guide", "大東市の公式案内")}{" "}
              <ArrowUpRight size={14} />
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
