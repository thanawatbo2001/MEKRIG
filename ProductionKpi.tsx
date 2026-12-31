import type { production } from "./production";

const fmt = (n: number | null) =>
  n === null ? "—" : n.toLocaleString("en-US");

export function ProductionKpi({
  data,
  rate,
  shift,
  tr,
}: {
  data: ReturnType<typeof production>;
  rate: boolean;
  shift: boolean;
  tr: (s: string) => string;
}) {
  if (!rate && !shift) return null;
  const {
    vision,
    perCycle,
    hourly,
    shift: day,
    pending,
    missed,
    unidentified,
    forced,
  } = data;
  const label = tr("ประมาณการจากรอบจำลอง|Simulated throughput");
  const warning = pending || missed > 0 || unidentified > 0;
  const rows: [string, number, number | null, number | null][] = [
    [tr("รอบเครื่อง|Machine cycles"), 1, hourly.cycles, day.cycles],
  ];
  if (vision)
    rows.push(
      [
        tr("ชิ้นที่ตรวจ|Inspected parts"),
        perCycle.checked,
        hourly.checked,
        day.checked,
      ],
      [tr("ชิ้นดี (OK)|Good parts (OK)"), perCycle.pass, hourly.pass, day.pass],
      [tr("ชิ้นเสีย (NG)|Rejected parts (NG)"), perCycle.ng, hourly.ng, day.ng],
    );
  return (
    <>
      <button
        className="productionKpi"
        popoverTarget="productionDetails"
        title={label}
      >
        {rate && (
          <>
            <div>
              <small>{tr("รอบ/ชม.|Cycles/h")}</small>
              <strong>{fmt(hourly.cycles)}</strong>
            </div>
            {vision && (
              <>
                <div>
                  <small>{tr("ตรวจ (ชิ้น/ชม.)|Inspected/h")}</small>
                  <strong>{fmt(hourly.checked)}</strong>
                </div>
                <div>
                  <small>{tr("ดี (ชิ้น/ชม.)|OK pcs/h")}</small>
                  <strong>{fmt(hourly.pass)}</strong>
                </div>
              </>
            )}
          </>
        )}
        {shift && (
          <div>
            <small>
              {vision ? tr("ชิ้นดี/8 ชม.|OK pcs/8 h") : tr("รอบ/8 ชม.|Cycles/8 h")}
            </small>
            <strong>{fmt(vision ? day.pass : day.cycles)}</strong>
          </div>
        )}
        <span>{warning ? "⚠" : forced ? tr("บังคับผล|Forced") : "ⓘ"}</span>
      </button>
      <div popover="auto" id="productionDetails" aria-label={label}>
        <div className="sequenceHead">
          <b>{label}</b>
          <button popoverTarget="productionDetails" popoverTargetAction="hide">
            {tr("ปิด|Close")}
          </button>
        </div>
        {pending && (
          <p>
            {tr(
              "ยังมีคำสั่งรออยู่ เปิดรายการคำสั่งเพื่อตรวจสอบก่อนประเมินกำลังผลิต|Pending actions. Check the action list before estimating output.",
            )}
          </p>
        )}
        {missed > 0 && (
          <p>
            {tr("พลาดการถ่าย|Missed captures")} {missed}
          </p>
        )}
        {unidentified > 0 && (
          <p>
            {tr("ภาพที่ระบุชิ้นงานไม่ได้|Unidentified captures")} {unidentified}
          </p>
        )}
        {forced && (
          <p>
            {tr("ใช้ผลตรวจที่บังคับในการจำลอง|Includes forced inspection results")}
          </p>
        )}
        <table>
          <thead>
            <tr>
              <th>{tr("รายการ|Metric")}</th>
              <th>{tr("ต่อรอบ|Per cycle")}</th>
              {rate && <th>{tr("ต่อชั่วโมง|Per hour")}</th>}
              {shift && <th>{tr("ต่อกะ 8 ชม.|8 h shift")}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map(([key, per, hour, total]) => (
              <tr key={key}>
                <th>{key}</th>
                <td>{fmt(per)}</td>
                {rate && <td>{fmt(hour)}</td>}
                {shift && <td>{fmt(total)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          {vision
            ? tr(
                "นับรหัสชิ้นงานครั้งเดียวต่อรอบ แม้ตรวจซ้ำหลายกล้อง หากมีผล NG อย่างน้อยหนึ่งครั้งให้นับเป็น NG|Each part ID counts once per cycle across all cameras. Any NG result rejects that part.",
              )
            : tr(
                "ไม่มีคำสั่งตรวจภาพ จึงแสดงเฉพาะรอบเครื่อง|No inspection actions. Only machine cycles are shown.",
              )}
        </p>
        <p>
          {tr(
            "ประมาณจากการเดินซ้ำต่อเนื่องโดยไม่หยุดพัก สมมติว่าแต่ละรอบใช้ชิ้นงานชุดใหม่ ปัดเศษลงแยกแต่ละค่า|Assumes uninterrupted operation with new parts each cycle. Each estimate is rounded down independently.",
          )}
        </p>
      </div>
    </>
  );
}
