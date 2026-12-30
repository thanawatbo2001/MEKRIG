import { useRef, type ReactNode } from "react";
import { Box, FileInput, RotateCcw } from "lucide-react";
import type { Part, Vec } from "./model";
import { housingPose, type Housing } from "./housing";
import { VISION } from "./visionLogic";
import "./visionAssembly.css";

type Props = {
  part: Part;
  tr: (s: string) => string;
  num: (value: number, change: (n: number) => void) => ReactNode;
  change: (h?: Housing) => void;
  load: (input: HTMLInputElement) => void;
};

export function HousingEditor({ part, tr, num, change, load }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const h = part.housing;
  return (
    <details className="housingEditor">
      <summary>
        <Box size={16} />
        {tr("ตัวเรือน CAD|CAD housing")}
        <b>{h ? h.asset.kind.toUpperCase() : tr("มาตรฐาน|Standard")}</b>
      </summary>
      <input
        hidden
        type="file"
        ref={file}
        accept=".stl,.step,.stp"
        aria-label={tr("ไฟล์ตัวเรือน|Housing file")}
        onChange={(e) => load(e.target)}
      />
      <button onClick={() => file.current?.click()}>
        <FileInput size={15} />
        {tr(h ? "เปลี่ยนไฟล์|Replace file" : "เลือกไฟล์|Choose file")} · STL / STEP
      </button>
      <small>
        {tr(
          part.k === VISION
            ? "จัดกึ่งกลางฐานที่หน้าเลนส์ แกน −Y มองไปทางชิ้นงาน|Base centred on the lens face. −Y points towards the part."
            : "จัดฐานที่ช่องออกไฟ ทิศ −Y ใช้ช่องแสงตามสเปกและตรวจว่ารู CAD เปิดทะลุ|Base centred on the −Y exit. Set the aperture separately and check the CAD opening.",
        )}
      </small>
      {h && (
        <>
          <strong>{h.name}</strong>
          <div className="housingUnits">
            <select
              value={h.unit}
              aria-label={tr("หน่วย CAD|CAD unit")}
              onChange={(e) =>
                change({ ...h, unit: e.target.value as Housing["unit"] })
              }
            >
              <option value="mm">mm</option>
              <option value="m">m</option>
            </select>
            <input
              aria-label={tr("สีตัวเรือน|Housing color")}
              type="color"
              value={h.color}
              onChange={(e) => change({ ...h, color: e.target.value })}
            />
            <button
              title={tr("คืนตำแหน่ง|Reset alignment")}
              aria-label={tr("คืนตำแหน่ง|Reset alignment")}
              onClick={() =>
                change({ ...h, rotation: [0, 0, 0], offset: [0, 0, 0] })
              }
            >
              <RotateCcw size={14} />
            </button>
          </div>
          <small>
            {housingPose(h)
              .size.toArray()
              .map((n) => +n.toFixed(2))
              .join(" × ")}{" "}
            mm
          </small>
          {(["rotation", "offset"] as const).map((key) => (
            <div key={key}>
              <small>
                {tr(
                  key === "rotation"
                    ? "หมุนตัวเรือน (°)|Housing rotation (°)"
                    : "เลื่อนตัวเรือน (mm)|Housing offset (mm)",
                )}
              </small>
              <div className="housingAxes">
                {h[key].map((value, i) => (
                  <label key={i}>
                    {"XYZ"[i]}
                    {num(value, (n) => {
                      const v: Vec = [...h[key]];
                      v[i] = n;
                      change({ ...h, [key]: v });
                    })}
                  </label>
                ))}
              </div>
            </div>
          ))}
          <button onClick={() => change()}>
            {tr("ใช้ตัวเรือนมาตรฐาน|Restore standard housing")}
          </button>
        </>
      )}
    </details>
  );
}
