import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { publicKey } from "./push-key.json";

const setupUrl =
  "https://github.com/Viriscorpius/gomical/settings/secrets/actions/new";
const testUrl =
  "https://github.com/Viriscorpius/gomical/actions/workflows/collection-alerts.yml";

const alertsApi = import.meta.env.VITE_ALERTS_API_URL;
const tokenKey = "gomical:alert-device-token";

async function syncPhone(details?: object) {
  let token = localStorage.getItem(tokenKey);
  if (!token && !details) return;
  if (!token) {
    token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    localStorage.setItem(tokenKey, token);
  }
  const result = await fetch(new URL("/v1/phone", alertsApi), {
    method: details ? "PUT" : "DELETE",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: details ? JSON.stringify(details) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  if (!result.ok) throw new Error("Could not sync collection alerts");
}

export function CollectionAlerts({
  areaId,
  ja,
  covered,
  ready,
}: {
  areaId: string;
  ja: boolean;
  covered: boolean;
  ready: boolean;
}) {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const [subscription, setSubscription] = useState<PushSubscription | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [syncAttempt, setSyncAttempt] = useState(0);
  const pendingSync = useRef(Promise.resolve());
  const disabling = useRef(false);
  const t = (en: string, jp: string) => (ja ? jp : en);
  const phone = navigator as Navigator & {
    standalone?: boolean;
    clearAppBadge?: () => Promise<void>;
  };
  const available = Boolean(
    publicKey &&
    phone.standalone &&
    "serviceWorker" in navigator &&
    "PushManager" in window,
  );

  useEffect(() => {
    if (!available) return;
    let disposed = false;
    const clearBadge = () => {
      if (document.visibilityState === "visible")
        void phone.clearAppBadge?.().catch(() => {});
    };
    clearBadge();
    document.addEventListener("visibilitychange", clearBadge);
    window.addEventListener("pageshow", clearBadge);
    window.addEventListener("focus", clearBadge);
    void navigator.serviceWorker.ready
      .then(async (worker) => {
        const existing = await worker.pushManager.getSubscription();
        if (!disposed) {
          setRegistration(worker);
          setSubscription(existing);
        }
      })
      .catch(() => {
        if (!disposed) setStatus("failed");
      });
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", clearBadge);
      window.removeEventListener("pageshow", clearBadge);
      window.removeEventListener("focus", clearBadge);
    };
  }, [available, phone]);

  useEffect(() => {
    if (!alertsApi || !subscription || !ready || disabling.current) return;
    let disposed = false;
    const sync = () => {
      if (!navigator.onLine || disabling.current) return;
      pendingSync.current = pendingSync.current.then(async () => {
        if (disposed || disabling.current) return;
        try {
          await syncPhone(
            covered
              ? {
                  areaId,
                  language: ja ? "ja" : "en",
                  subscription: subscription.toJSON(),
                }
              : undefined,
          );
          if (!disposed && !disabling.current)
            setStatus(covered ? "paired" : "");
        } catch {
          if (!disposed && !disabling.current) setStatus("sync-failed");
        }
      });
    };
    if (navigator.onLine) sync();
    else setStatus("sync-failed");
    window.addEventListener("online", sync);
    return () => {
      disposed = true;
      window.removeEventListener("online", sync);
    };
  }, [subscription, covered, ready, areaId, ja, syncAttempt]);

  async function enable() {
    if (!registration || busy) return;
    setBusy(true);
    setStatus("");
    try {
      // Subscribe directly from the tap so iOS can show its permission prompt.
      const key = atob(publicKey.replace(/-/g, "+").replace(/_/g, "/"));
      const next = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(key, (c) => c.charCodeAt(0)),
      });
      setSubscription(next);
    } catch {
      setStatus(Notification.permission === "denied" ? "denied" : "failed");
    } finally {
      setBusy(false);
    }
  }

  async function copySetup() {
    if (!subscription) return;
    try {
      await navigator.clipboard.writeText(
        JSON.stringify({
          areaId,
          language: ja ? "ja" : "en",
          subscription: subscription.toJSON(),
        }),
      );
      setStatus("copied");
    } catch {
      setStatus("copy-failed");
    }
  }

  async function disable() {
    if (!subscription || busy) return;
    disabling.current = true;
    setBusy(true);
    setStatus("");
    try {
      await subscription.unsubscribe();
      setSubscription(null);
      if (alertsApi) {
        await pendingSync.current;
        // Apple invalidates the subscription even if the registry is offline.
        await syncPhone().catch(() => {});
      }
      await phone.clearAppBadge?.().catch(() => {});
      setStatus("disabled");
    } catch {
      setStatus("failed");
    } finally {
      disabling.current = false;
      setBusy(false);
    }
  }

  if (!available) return null;
  return (
    <details className="collection-alerts">
      <summary>
        <Bell size={16} aria-hidden="true" />
        {t("iPhone collection alerts", "iPhoneの収集通知")}
      </summary>
      <div className="collection-alerts-content">
        <p>
          {t(
            "Around 6:05 am Japan time, get a notification and a red badge when collection is due. The badge clears when you open GomiCal.",
            "収集日の朝6時5分ごろに通知と赤いバッジが届きます。GomiCalを開くとバッジが消えます。",
          )}
        </p>
        {!covered && (
          <p>
            {t(
              "Choose an area with a reviewed schedule to set up alerts.",
              "通知を設定するには、確認済みの収集エリアを選んでください。",
            )}
          </p>
        )}
        {!subscription && (
          <button
            className="primary-button"
            disabled={!registration || !ready || !covered || busy}
            onClick={() => void enable()}
          >
            {t("Enable notifications", "通知を許可")}
          </button>
        )}
        {subscription && (
          <>
            {!alertsApi && (
              <p>
                {t(
                  "Pair this iPhone once. Copy the setup code, then save it as the value of the GitHub repository secret named GOMICAL_PHONE. Repeat if you change your collection area or app language.",
                  "このiPhoneを登録します。設定コードをコピーし、GitHubリポジトリのシークレット GOMICAL_PHONE の値として保存してください。収集エリアや表示言語を変更した場合は再登録してください。",
                )}
              </p>
            )}
            <div className="collection-alerts-actions">
              {!alertsApi && (
                <>
                  <button
                    className="primary-button"
                    disabled={!covered || busy}
                    onClick={() => void copySetup()}
                  >
                    {t("Copy setup code", "設定コードをコピー")}
                  </button>
                  <a href={setupUrl} target="_blank" rel="noreferrer">
                    {t("Open GitHub secret setup", "GitHubの設定を開く")}
                  </a>
                  <a href={testUrl} target="_blank" rel="noreferrer">
                    {t("Send a test from GitHub", "GitHubからテスト通知を送信")}
                  </a>
                </>
              )}
              {alertsApi && status === "sync-failed" && (
                <button
                  className="primary-button"
                  disabled={busy}
                  onClick={() => setSyncAttempt((attempt) => attempt + 1)}
                >
                  {t("Retry pairing", "登録を再試行")}
                </button>
              )}
              <button
                className="source-link"
                disabled={busy}
                onClick={() => void disable()}
              >
                {t("Turn off alerts", "通知を停止")}
              </button>
            </div>
          </>
        )}
        <p role="status">
          {status === "paired" &&
            t(
              "Alerts are on for this iPhone.",
              "このiPhoneの通知を有効にしました。",
            )}
          {status === "sync-failed" &&
            t(
              "Pairing could not sync. Open GomiCal online and try again.",
              "登録を同期できませんでした。オンラインでGomiCalを開き、もう一度お試しください。",
            )}
          {status === "copied" &&
            t("Setup code copied.", "設定コードをコピーしました。")}
          {status === "denied" &&
            t(
              "Allow GomiCal notifications in iPhone Settings.",
              "iPhoneの設定でGomiCalの通知を許可してください。",
            )}
          {status === "copy-failed" &&
            t(
              "Could not copy the code. Try again.",
              "コピーできませんでした。もう一度お試しください。",
            )}
          {status === "failed" &&
            t(
              "Could not change notifications. Open GomiCal online and try again.",
              "通知を変更できませんでした。オンラインでGomiCalを開き、もう一度お試しください。",
            )}
          {status === "disabled" &&
            t(
              "Alerts are off for this iPhone.",
              "このiPhoneの通知を停止しました。",
            )}
        </p>
      </div>
    </details>
  );
}
