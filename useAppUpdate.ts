import { useEffect, useState } from "react";
import { formatRelease } from "./brand";

const hour = 60 * 60 * 1000;
type Check = "idle" | "checking" | "current" | "failed";

export function useAppUpdate(registration?: ServiceWorkerRegistration) {
  const [check, setCheck] = useState<Check>("idle");
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [release, setRelease] = useState("");
  const [dismissed, dismiss] = useState<ServiceWorker | null>(null);

  async function checkNow() {
    if (!registration || registration.installing) return;
    setCheck("checking");
    try {
      await registration.update();
      if (!registration.installing && !registration.waiting)
        setCheck("current");
    } catch {
      setCheck("failed");
    }
  }

  useEffect(() => {
    if (!registration) return;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    const showWaiting = () => {
      const next = registration.waiting;
      setWaiting(next);
      setRelease("");
      if (next) next.postMessage("mekrig-version");
    };
    navigator.serviceWorker.addEventListener(
      "message",
      (event) => {
        if (
          event.source === registration.waiting &&
          event.data?.type === "mekrig-version" &&
          typeof event.data.version === "string"
        ) {
          setRelease(formatRelease(event.data.version));
        }
      },
      options,
    );

    function watchInstall() {
      const worker = registration?.installing;
      if (!worker) return;
      setCheck("checking");
      worker.addEventListener(
        "statechange",
        () => {
          if (worker.state === "installed") {
            showWaiting();
            setCheck("idle");
          } else if (worker.state === "redundant") {
            setCheck("failed");
          }
        },
        options,
      );
    }
    registration.addEventListener("updatefound", watchInstall, options);
    showWaiting();
    watchInstall();

    // Keep long-running sessions up to date without polling background tabs.
    let lastCheck = Date.now();
    function refresh() {
      if (
        !registration ||
        document.hidden ||
        !navigator.onLine ||
        registration.installing ||
        registration.waiting
      )
        return;
      lastCheck = Date.now();
      void registration.update().catch(() => setCheck("failed"));
    }
    function checkIfDue() {
      if (Date.now() - lastCheck >= hour) refresh();
    }
    const timer = window.setInterval(checkIfDue, hour);
    document.addEventListener("visibilitychange", checkIfDue, options);
    window.addEventListener("online", refresh, options);
    return () => {
      listeners.abort();
      window.clearInterval(timer);
    };
  }, [registration]);

  return {
    check,
    checkNow,
    waiting,
    release,
    visible: waiting && waiting !== dismissed,
    later: () => dismiss(waiting),
  };
}
