import { useEffect, useState } from "react";

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaControls({ ja }: { ja: boolean }) {
  const [install, setInstall] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [message, setMessage] = useState("");
  const t = (en: string, jp: string) => (ja ? jp : en);

  useEffect(() => {
    const media = window.matchMedia?.("(display-mode: standalone)");
    const detectInstalled = () =>
      setInstalled(
        Boolean(
          media?.matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone,
        ),
      );
    detectInstalled();
    media?.addEventListener("change", detectInstalled);
    const offer = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallPrompt);
    };
    const complete = () => {
      setInstalled(true);
      setInstall(null);
    };
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", complete);
    return () => {
      media?.removeEventListener("change", detectInstalled);
      window.removeEventListener("beforeinstallprompt", offer);
      window.removeEventListener("appinstalled", complete);
    };
  }, []);

  useEffect(() => {
    // Local HTML and development remain usable without a service worker.
    if (
      !import.meta.env.PROD ||
      location.protocol === "file:" ||
      !window.isSecureContext ||
      !("serviceWorker" in navigator)
    )
      return;
    let disposed = false;
    let cleanup = () => {};
    void navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then((registration) => {
        if (disposed) return;
        const inspect = () => {
          if (disposed) return;
          setWaiting(registration.waiting);
          if (registration.active) setOfflineReady(true);
        };
        let worker: ServiceWorker | null = null;
        const track = () => {
          worker?.removeEventListener("statechange", inspect);
          worker = registration.installing;
          worker?.addEventListener("statechange", inspect);
          inspect();
        };
        const check = () => {
          if (navigator.onLine) void registration.update().catch(() => {});
        };
        registration.addEventListener("updatefound", track);
        window.addEventListener("focus", check);
        track();
        cleanup = () => {
          worker?.removeEventListener("statechange", inspect);
          registration.removeEventListener("updatefound", track);
          window.removeEventListener("focus", check);
        };
      })
      .catch(() => {
        if (!disposed) setMessage("offline-unavailable");
      });
    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  async function installApp() {
    if (!install) return;
    try {
      await install.prompt();
      await install.userChoice;
    } catch {
      setMessage("install-help");
    } finally {
      setInstall(null);
    }
  }

  function updateApp() {
    if (!waiting) return;
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      () => location.reload(),
      { once: true },
    );
    waiting.postMessage({ type: "SKIP_WAITING" });
  }

  return (
    <aside
      className="pwa-controls"
      aria-label={t("App installation", "アプリのインストール")}
    >
      {!installed && (
        <details>
          <summary>{t("Install GomiCal", "GomiCalをインストール")}</summary>
          <div className="pwa-help">
            <p>
              {t(
                "iPhone / iPad: open this website in Safari, tap Share → Add to Home Screen → Add. Keep “Open as Web App” enabled if shown.",
                "iPhone・iPad：Safariでこのサイトを開き、共有 → ホーム画面に追加 → 追加。「Webアプリとして開く」が表示されたらオンにします。",
              )}
            </p>
            <p>
              {t(
                "Android: open this website in Chrome, then use the menu → Install app / Add to Home screen.",
                "Android：Chromeでこのサイトを開き、メニュー → アプリをインストール／ホーム画面に追加。",
              )}
            </p>
            <p>
              {t(
                "Installation needs the hosted HTTPS website. Open it online once and wait for “Ready offline” before using it without a connection. Settings are saved separately on each device.",
                "インストールにはHTTPSで公開されたサイトが必要です。一度オンラインで開き、「オフラインで利用可能」と表示されてからご利用ください。設定は端末ごとに保存されます。",
              )}
            </p>
            {install && (
              <button
                className="primary-button"
                onClick={() => void installApp()}
              >
                {t("Install app", "インストール")}
              </button>
            )}
          </div>
        </details>
      )}
      <span role="status">
        {offlineReady && t("Ready offline", "オフラインで利用可能")}
        {message === "offline-unavailable" &&
          t(
            "Offline setup failed. Reopen online to retry.",
            "オフライン設定に失敗しました。オンラインで開き直してください。",
          )}
        {message === "install-help" &&
          t(
            "Use your browser menu to install.",
            "ブラウザのメニューからインストールしてください。",
          )}
      </span>
      {waiting && (
        <div className="pwa-update" role="status">
          <span>
            {t("A new version is ready.", "新しいバージョンを利用できます。")}
          </span>
          <button className="primary-button" onClick={updateApp}>
            {t("Update & reload", "更新して再読み込み")}
          </button>
        </div>
      )}
    </aside>
  );
}
