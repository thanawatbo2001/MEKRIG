import { useEffect, useState } from "react";
import type { Tr } from "./catalog";
import { brand, release } from "./brand";
import { useAppUpdate } from "./useAppUpdate";
import "./offline.css";

type InstallPrompt = Event & {
  prompt(): Promise<unknown>;
};

const statusText = {
  loading: "กำลังเตรียมไฟล์สำหรับใช้ออฟไลน์…|Preparing offline files…",
  ready:
    "พร้อมใช้ออฟไลน์บนอุปกรณ์นี้ รวมถึงการเปิด STEP|Ready offline on this device, including STEP import",
  unavailable:
    "เบราว์เซอร์นี้ใช้โหมดออฟไลน์ไม่ได้ ลองเปิดผ่าน HTTPS ในเบราว์เซอร์หลัก|Offline mode unavailable. Open the HTTPS link in your main browser.",
  failed:
    "ดาวน์โหลดไม่ครบ ตรวจอินเทอร์เน็ตและพื้นที่ว่าง แล้วลองอีกครั้ง|Download incomplete. Check your connection and free space, then retry.",
};

async function prepareOffline() {
  const registration = await navigator.serviceWorker.register("/sw.js");
  if (!registration.active && registration.installing) {
    const worker = registration.installing;
    await new Promise<void>((resolve, reject) => {
      worker.onstatechange = () => {
        if (worker.state === "activated") resolve();
        if (worker.state === "redundant")
          reject(Error("Offline install failed"));
      };
    });
  }
  const ready = await navigator.serviceWorker.ready;
  if (ready.active?.scriptURL !== new URL("/sw.js", location.href).href)
    throw Error("Unexpected offline worker");
  return ready;
}

export function useOfflineApp() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const update = useAppUpdate(registration);
  const [status, setStatus] = useState<keyof typeof statusText>("loading");
  const [install, setInstall] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(
    () => window.matchMedia("(display-mode: standalone)").matches,
  );
  function prepare() {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) {
      setStatus("unavailable");
      return;
    }
    setStatus("loading");
    prepareOffline().then(
      (ready) => {
        setRegistration(ready);
        setStatus("ready");
      },
      () => setStatus("failed"),
    );
  }
  useEffect(() => {
    if (!import.meta.env.PROD || import.meta.env.MODE === "local-demo") return;
    const capture = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallPrompt);
    };
    const installed = () => {
      setInstalled(true);
      setInstall(null);
    };
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", installed);
    prepare();
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  return { status, prepare, installed, install, setInstall, update };
}

type AppUpdate = ReturnType<typeof useAppUpdate>;

function UpdateInfo({ update, tr }: { update: AppUpdate; tr: Tr }) {
  return (
    <>
      <strong>
        {tr("รุ่นใหม่พร้อมแล้ว|Update ready")} {update.release}
      </strong>
      <p>
        {tr(
          "บันทึกงานในแต่ละหน้าต่าง ปิด MEKRIG ทุกแท็บและหน้าต่าง แล้วเปิดอีกครั้งเพื่อใช้รุ่นใหม่|Save each project, close all MEKRIG tabs and windows, then reopen to use the new version.",
        )}
      </p>
    </>
  );
}

export function UpdateNotice({
  update,
  tr,
  dirty,
  save,
}: {
  update: AppUpdate;
  tr: Tr;
  dirty: boolean;
  save: () => void;
}) {
  if (!update.visible) return null;
  return (
    <aside className="updateNotice" aria-label={tr("อัปเดตแอป|App update")}>
      <div role="status">
        <UpdateInfo update={update} tr={tr} />
        {dirty && (
          <p>
            {tr(
              "งานนี้ยังไม่ได้ยืนยันการบันทึกไฟล์ล่าสุด|Saving the latest changes to a file is unconfirmed.",
            )}
          </p>
        )}
      </div>
      <div className="updateActions">
        <button onClick={update.later}>{tr("ไว้ภายหลัง|Later")}</button>
        {dirty && (
          <button className="active" onClick={save}>
            {tr("บันทึกงาน|Save project")} · JSON
          </button>
        )}
      </div>
    </aside>
  );
}

export function InstallDialog({
  app,
  tr,
  close,
}: {
  app: ReturnType<typeof useOfflineApp>;
  tr: Tr;
  close: () => void;
}) {
  const { update } = app;
  const [manual, setManual] = useState(false);
  return (
    <dialog
      className="offlineDialog"
      aria-labelledby="offlineTitle"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <h2 id="offlineTitle">
        {brand} · {release}
      </h2>
      <p role="status">{tr(statusText[app.status])}</p>
      {app.status === "ready" && (
        <section className="updateCheck" aria-live="polite">
          {update.waiting ? (
            <UpdateInfo update={update} tr={tr} />
          ) : (
            <>
              <button
                disabled={update.check === "checking"}
                onClick={update.checkNow}
              >
                {update.check === "checking"
                  ? tr("กำลังตรวจสอบ…|Checking…")
                  : tr("ตรวจสอบการอัปเดต|Check for updates")}
              </button>
              {update.check === "current" && (
                <p>{tr("ใช้รุ่นล่าสุดแล้ว|Up to date")}</p>
              )}
              {update.check === "failed" && (
                <p>
                  {tr(
                    "ตรวจสอบหรือดาวน์โหลดไม่สำเร็จ ใช้รุ่นเดิมต่อได้ ลองใหม่เมื่อออนไลน์|Could not check or download. Keep working and retry when online.",
                  )}
                </p>
              )}
            </>
          )}
        </section>
      )}
      {app.installed ? (
        <p>{tr("ติดตั้งแล้ว|Installed")}</p>
      ) : (
        <>
          <p>
            <b>iPad / iPhone</b> ·{" "}
            {tr(
              "เปิดใน Safari เลือก แชร์ → เพิ่มไปยังหน้าจอโฮม|Open in Safari and choose Share → Add to Home Screen.",
            )}
          </p>
          <p>
            <b>Chrome / Edge</b> ·{" "}
            {tr(
              "เลือกติดตั้งแอปจากแถบที่อยู่หรือเมนูเบราว์เซอร์|Use Install app in the address bar or browser menu.",
            )}
          </p>
          <p>
            {tr(
              "หลังติดตั้ง เปิดจากไอคอนขณะออนไลน์ครั้งแรก แล้วรอให้พร้อมใช้ออฟไลน์|After installing, open the app from its icon online once and wait for offline readiness.",
            )}
          </p>
        </>
      )}
      <p>
        {tr(
          "บันทึกงานเป็นไฟล์ JSON เพื่อเก็บสำเนางานและ CAD|Save a JSON file to keep a copy of your project and CAD.",
        )}
      </p>
      <div>
        {app.status === "failed" && (
          <button onClick={app.prepare}>{tr("ลองอีกครั้ง|Retry")}</button>
        )}
        {app.install && !app.installed && !manual && app.status === "ready" && (
          <button
            className="active"
            onClick={() => {
              void app.install?.prompt().catch(() => setManual(true));
              app.setInstall(null);
            }}
          >
            {tr("ติดตั้ง|Install")} {brand}
          </button>
        )}
        <button onClick={close}>{tr("ปิด|Close")}</button>
      </div>
    </dialog>
  );
}
