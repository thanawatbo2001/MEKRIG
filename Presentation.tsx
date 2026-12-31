import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize, Minimize, ListFilter } from "lucide-react";

const metrics = {
  cycle: "เวลาต่อรอบ|Cycle time",
  rate: "รอบและชิ้นงานต่อชั่วโมง|Cycles and parts per hour",
  shift: "ประมาณการต่อกะ 8 ชั่วโมง|8 h shift estimates",
  constraint: "คอขวด|Bottleneck",
  utilities: "สาธารณูปโภค|Utilities",
  vision: "ยอดสะสม|Cumulative totals",
};
export type Metric = keyof typeof metrics;

export function usePresentation(
  tr: (s: string) => string,
  fail: (s: string) => void,
) {
  const [hidden, setHidden] = useState<Metric[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [full, setFull] = useState(false);
  const root = document.documentElement;
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === root);
    document.addEventListener("fullscreenchange", sync);
    sync();
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [root]);
  async function toggle() {
    try {
      if (document.fullscreenElement === root) await document.exitFullscreen();
      else await root.requestFullscreen();
    } catch {
      fail(
        tr(
          "เปลี่ยนโหมดเต็มจอไม่ได้ โปรดตรวจสิทธิ์เบราว์เซอร์|Could not toggle fullscreen. Check browser permissions.",
        ),
      );
    }
  }
  const label = tr(full ? "ออกจากเต็มจอ|Exit fullscreen" : "เต็มจอ|Fullscreen");
  const choose = tr("เลือก KPI|Choose KPIs");
  return {
    hidden,
    leave: () => {
      if (document.fullscreenElement === root) void toggle();
    },
    toolbar: (
      <div className="presentationTools">
        <button
          aria-haspopup="dialog"
          onClick={() => dialog.current?.showModal()}
        >
          <ListFilter />
          {choose}
        </button>
        <button
          disabled={!document.fullscreenEnabled}
          title={
            document.fullscreenEnabled
              ? label
              : tr(
                  "เบราว์เซอร์นี้ไม่อนุญาตให้แสดงเต็มจอ|Fullscreen unavailable in this browser",
                )
          }
          onClick={toggle}
        >
          {full ? <Minimize /> : <Maximize />}
          {label}
        </button>
        {createPortal(
          <dialog ref={dialog} className="metricPicker" aria-label={choose}>
            <strong>{tr("KPI ที่แสดงเมื่อนำเสนอ|Presentation KPIs")}</strong>
            {(Object.keys(metrics) as Metric[]).map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={!hidden.includes(key)}
                  onChange={() =>
                    setHidden((old) =>
                      old.includes(key)
                        ? old.filter((k) => k !== key)
                        : [...old, key],
                    )
                  }
                />
                {tr(metrics[key])}
              </label>
            ))}
            <form method="dialog">
              <button type="button" onClick={() => setHidden([])}>
                {tr("แสดงทั้งหมด|Show all")}
              </button>
              <button className="active">{tr("เสร็จสิ้น|Done")}</button>
            </form>
          </dialog>,
          document.body,
        )}
      </div>
    ),
  };
}
