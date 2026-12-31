import type { Part } from "./model";
import { feedDistance, feedSpeeds } from "./feed";
import { boreDiameter, boreDepth, followsStations } from "./parameters";

const display = (n: number) => +n.toFixed(3) || +n.toPrecision(3);

export function ParameterHints({
  k,
  d,
  feed,
  tr,
  resetAngle,
}: {
  k: number;
  d: Part["d"];
  feed?: Part["feed"];
  tr: (s: string) => string;
  resetAngle: (angle: number) => void;
}) {
  if (k === 1)
    return (
      <div className="parameterHint">
        {tr("เริ่มที่|Starts at")} {d.travel}% · {display(d.stroke * d.travel / 100)} mm / {d.stroke} mm
      </div>
    );
  if (k === 4 && d.stations > 0 && Number.isFinite(d.angle)) {
    const angle = 360 / d.stations;
    return (
      <div className="parameterHint">
        {followsStations(d) ? (
          tr(
            "อัตโนมัติ · 360° ÷ จำนวนสถานี แก้มุมเพื่อกำหนดเอง|Auto · 360° ÷ stations. Edit angle to override.",
          )
        ) : (
          <>
            {tr(
              "กำหนดเอง · เปลี่ยนจำนวนสถานีแล้วมุมจะคงเดิม|Custom · changing stations keeps this angle.",
            )}
            <button type="button" onClick={() => resetAngle(angle)}>
              {tr("ใช้มุมอัตโนมัติ|Use auto angle")} ({display(angle)}°)
            </button>
          </>
        )}
      </div>
    );
  }
  if (k === 6 && d.shape === 2 && d.length > 0 && d.height > 0)
    return (
      <div className="parameterHint">
        {tr("รูด้านล่างตามสัดส่วน|Proportional bottom bore")}
        <br />Ø {display(boreDiameter(d.length))} mm · {tr("ลึก|Depth")}{" "}
        {display(boreDepth(d.height))} mm
      </div>
    );
  if (k !== 8 && k !== 9) return null;
  const { throughput, vibration, effective } = feedSpeeds(d, feed);
  const distance = feedDistance(k, d);
  if (!(effective > 0 && distance > 0)) return null;
  const reasons = [];
  if (effective === throughput)
    reasons.push(tr("อัตราป้อนและระยะคิว|feed rate and pitch"));
  if (effective === vibration)
    reasons.push(tr("ความถี่และระยะสั่น|frequency and amplitude"));
  return (
    <div className="parameterHint">
      <strong>
        {tr("ความเร็วจำลอง|Simulated speed")} {display(effective)} mm/s
      </strong>
      {effective < d.speed && (
        <div>
          {tr("จำกัดโดย|Limited by")} {reasons.join(" + ")}
        </div>
      )}
      <div>
        {tr(k === 8 ? "ต่อรอบ|One lap" : "เต็มราง|Full rail")} ·{" "}
        {display(distance)} mm ≈ {display(distance / effective)} s
      </div>
      <details>
        <summary>{tr("วิธีประมาณความเร็ว|Speed estimate")}</summary>
        {tr(
          "ใช้ค่าต่ำสุดจากความเร็วที่ตั้งและสองค่านี้|Minimum of set speed and these two limits",
        )}
        <br />
        {tr("ชิ้น/นาที × ระยะคิว ÷ 60|Parts/min × pitch ÷ 60")} ={" "}
        {display(throughput)} mm/s
        <br />
        {tr("ความถี่ × ระยะสั่น × 2|Frequency × amplitude × 2")} ={" "}
        {display(vibration)} mm/s
      </details>
    </div>
  );
}
