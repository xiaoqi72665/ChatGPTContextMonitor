(function (root) {
  const RETRY_MS = 30_000;

  root.__watchServiceStatus = function (render, enabled = () => true) {
    let snapshot;
    let rendered;
    let pending = false;
    let timer;

    function publish(value) {
      if (rendered !== value) {
        rendered = value;
        render(value);
      }
    }

    function wake() {
      clearTimeout(timer);
      if (document.hidden || !enabled()) return;
      if (navigator.onLine === false) {
        snapshot = null;
        publish(null);
        return;
      }

      const now = Date.now();
      if (snapshot && (now < snapshot.checkedAt || now >= snapshot.expiresAt)) {
        snapshot = null;
        publish(null);
      }
      if (snapshot && now < snapshot.refreshAt) {
        publish(snapshot);
        timer = setTimeout(wake, snapshot.refreshAt - now);
        return;
      }
      if (snapshot) timer = setTimeout(wake, snapshot.expiresAt - now);
      if (pending) return;

      pending = true;
      void chrome.runtime.sendMessage({ type: "getServiceStatus" })
        .catch(() => null)
        .then((result) => {
          pending = false;
          clearTimeout(timer);
          const receivedAt = Date.now();
          snapshot = navigator.onLine !== false && result?.checkedAt <= receivedAt && result.expiresAt > receivedAt
            ? result : null;
          if (document.hidden || !enabled()) return;
          publish(snapshot);
          if (navigator.onLine !== false) {
            timer = setTimeout(wake, Math.max(1_000, snapshot ? snapshot.refreshAt - receivedAt : RETRY_MS));
          }
        });
    }

    document.addEventListener("visibilitychange", wake);
    window.addEventListener("offline", wake);
    window.addEventListener("online", wake);
    wake();
    return wake;
  };
})(globalThis);
